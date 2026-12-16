import os
import io
import hmac
import zipfile
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Depends, Header, Query, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.embeddings.generator import EmbeddingServiceError
from app.rag.pipeline import RAGPipeline, RAGServiceUnavailableError
from app.models.schemas import (
    HealthResponse,
    DocumentIngestRequest,
    IngestResponse,
    SearchQueryRequest,
    SearchResponse,
    RAGInterviewRequest,
    RAGInterviewResponse
)


def verify_internal_service_key(
    x_internal_service_key: Optional[str] = Header(default=None, alias="X-Internal-Service-Key")
) -> None:
    """
    Requires shared X-Internal-Service-Key authentication whenever AI_SERVICE_SECRET is configured
    or running in production (minimum 16 chars in production).
    """
    expected = (settings.AI_SERVICE_SECRET or "").strip()
    if settings.NODE_ENV == "production" and len(expected) < 16:
        raise HTTPException(
            status_code=503,
            detail="AI_SERVICE_SECRET (>=16 chars) must be configured in production for internal service auth."
        )
    if expected:
        provided = (x_internal_service_key or "").strip()
        if not provided or not hmac.compare_digest(provided, expected):
            raise HTTPException(status_code=401, detail="Invalid or missing internal service credentials.")

# Lazy singleton RAG pipeline
_pipeline_instance: Optional[RAGPipeline] = None

def get_rag_pipeline() -> RAGPipeline:
    """Returns the singleton RAGPipeline instance, initializing it lazily on first access."""
    global _pipeline_instance
    if _pipeline_instance is None:
        _pipeline_instance = RAGPipeline()
    return _pipeline_instance

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Warm up RAG pipeline safely on application startup."""
    try:
        get_rag_pipeline()
    except Exception as e:
        print(f"[RAG STARTUP WARNING] Pipeline deferred initialization note: {e}")
    yield

# Initialize FastAPI application (disable interactive OpenAPI schema exposure in production)
_is_prod = settings.NODE_ENV == "production"
app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Production RAG and AI Service for AI Recruiter Pro with FAISS vector search, document ingestion, and retrieval-grounded LLM interview generation.",
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
    lifespan=lifespan
)

# CORS middleware - restrict to explicit non-wildcard origins when credentials enabled
_safe_origins = [origin for origin in settings.ALLOWED_ORIGINS if origin != "*"] or ["http://127.0.0.1:3000"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_safe_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Internal-Service-Key"],
)

# ----------------------------------------------------
# 1. HEALTH & METRICS ENDPOINTS
# ----------------------------------------------------

@app.get("/health", response_model=HealthResponse, tags=["Health"])
@app.get("/api/v1/health", response_model=HealthResponse, tags=["Health"])
def get_health(pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """Returns operational status, vector store ready flag, and knowledge index stats."""
    stats = pipeline.vector_store.get_stats()
    return HealthResponse(
        status="ok",
        service="AI Recruiter Pro Python AI Service",
        version=settings.VERSION,
        vector_store_ready=True,
        document_count=stats.get("total_documents", 0),
        total_chunks=stats.get("total_chunks", 0),
        embedding_model=settings.EMBEDDING_MODEL
    )

@app.get("/api/v1/rag/stats", tags=["RAG"], dependencies=[Depends(verify_internal_service_key)])
def get_rag_stats(pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """Returns vector database status, chunk counts, and model configurations."""
    return {
        "status": "active",
        "vector_store": pipeline.vector_store.get_stats(),
        "settings": {
            "chunk_size": settings.CHUNK_SIZE,
            "chunk_overlap": settings.CHUNK_OVERLAP,
            "top_k": settings.TOP_K,
            "similarity_threshold": settings.SIMILARITY_THRESHOLD,
            "embedding_model": settings.EMBEDDING_MODEL,
            "vector_space_mode": pipeline.embedder.vector_space_mode,
            "gemini_model": settings.GEMINI_MODEL
        }
    }

# ----------------------------------------------------
# 2. DOCUMENT INGESTION & MANAGEMENT
# ----------------------------------------------------

@app.post("/api/v1/documents/ingest", response_model=IngestResponse, status_code=status.HTTP_201_CREATED, tags=["Documents"], dependencies=[Depends(verify_internal_service_key)])
def ingest_document(req: DocumentIngestRequest, pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """
    Ingests text content into the RAG pipeline.
    Splits into chunks, generates vector embeddings, and stores in FAISS index.
    """
    try:
        metadata_dict = req.metadata.model_dump() if req.metadata else {}
        if metadata_dict.get("owner_id") and metadata_dict.get("scope") != "global":
            metadata_dict["scope"] = "private"
        res = pipeline.ingest_text(
            title=req.title,
            content=req.content,
            metadata=metadata_dict,
            chunk_size=req.chunk_size,
            chunk_overlap=req.chunk_overlap,
            document_id=req.document_id
        )
        if not res.success:
            raise HTTPException(status_code=400, detail=res.message)
        return res
    except EmbeddingServiceError as e:
        raise HTTPException(status_code=503, detail="Embedding service unavailable." if _is_prod else str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail="Failed to ingest document." if _is_prod else f"Failed to ingest document: {str(e)}")

@app.post("/api/v1/documents/upload", response_model=IngestResponse, status_code=status.HTTP_201_CREATED, tags=["Documents"], dependencies=[Depends(verify_internal_service_key)])
def upload_document_file(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None, max_length=200),
    role: Optional[str] = Form("General", max_length=100),
    technology: Optional[str] = Form("General", max_length=100),
    source_type: Optional[str] = Form("upload", max_length=60),
    owner_id: Optional[str] = Form(None, max_length=128),
    pipeline: RAGPipeline = Depends(get_rag_pipeline)
):
    """
    Uploads and ingests a document file (.txt, .pdf, .docx, .md).
    Validates magic signatures, extracts text with bounds checks, and indexes into FAISS.
    """
    filename = os.path.basename((file.filename or "uploaded_document.txt").replace("\x00", "")) or "uploaded_document.txt"
    doc_title = (title or os.path.splitext(filename)[0]).strip()[:200] or "Uploaded Document"
    content = ""

    max_upload_bytes = 15 * 1024 * 1024
    chunks = []
    total_read = 0
    while True:
        chunk = file.file.read(1024 * 1024)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > max_upload_bytes:
            raise HTTPException(status_code=413, detail="Uploaded document exceeds maximum 15MB limit.")
        chunks.append(chunk)
    file_bytes = b"".join(chunks)
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    lower_filename = filename.lower()

    # 1. Text / Markdown (UTF-8 clean text only, no binary NUL bytes)
    if lower_filename.endswith((".txt", ".md")):
        if b"\x00" in file_bytes[:4096]:
            raise HTTPException(status_code=400, detail="Invalid binary content in text file.")
        try:
            content = file_bytes.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="Text files must be UTF-8 encoded.")

    # 2. PDF Extraction using pypdf (verify %PDF- signature & bound page count)
    elif lower_filename.endswith(".pdf"):
        if not file_bytes.lstrip()[:8].startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="Uploaded file does not match PDF file signature.")
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(file_bytes))
            if len(reader.pages) > 100:
                raise ValueError("PDF exceeds maximum 100 page limit.")
            pages_text = []
            for page in reader.pages:
                extracted = page.extract_text()
                if extracted:
                    pages_text.append(extracted)
            content = "\n\n".join(pages_text)
            if not content.strip():
                raise ValueError("No extractable text found in PDF.")
        except Exception as e:
            raise HTTPException(status_code=400, detail="Failed to extract text from PDF." if _is_prod else f"Failed to extract text from PDF: {str(e)}")

    # 3. DOCX Extraction using python-docx (verify ZIP PK signature & uncompressed size limit to prevent ZIP bombs)
    elif lower_filename.endswith(".docx"):
        if file_bytes[:4] not in (b"PK\x03\x04", b"PK\x05\x06"):
            raise HTTPException(status_code=400, detail="Uploaded file does not match DOCX ZIP archive signature.")
        try:
            with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
                infos = zf.infolist()
                if len(infos) > 500 or sum(info.file_size for info in infos) > 25 * 1024 * 1024:
                    raise ValueError("DOCX archive exceeds safe decompression limits.")
            import docx
            doc = docx.Document(io.BytesIO(file_bytes))
            paras = [p.text for p in doc.paragraphs if p.text.strip()]
            content = "\n\n".join(paras)
            if not content.strip():
                raise ValueError("No extractable text found in DOCX file.")
        except Exception as e:
            raise HTTPException(status_code=400, detail="Failed to extract text from DOCX." if _is_prod else f"Failed to extract text from DOCX: {str(e)}")
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format. Supported formats: .txt, .md, .pdf, .docx")

    if len(content.strip()) < 10:
        raise HTTPException(status_code=400, detail="Extracted text content is too short.")
    if len(content) > 100_000:
        raise HTTPException(status_code=413, detail="Extracted document text exceeds maximum 100,000 character limit.")

    # Ingest extracted text
    metadata = {
        "filename": filename,
        "role": role,
        "technology": technology,
        "source_type": source_type,
        "file_size": len(file_bytes),
        "scope": "private" if owner_id else "global",
        "owner_id": owner_id
    }

    try:
        res = pipeline.ingest_text(
            title=doc_title,
            content=content,
            metadata=metadata
        )
        return res
    except EmbeddingServiceError as e:
        raise HTTPException(status_code=503, detail="Embedding service unavailable." if _is_prod else str(e))

@app.get("/api/v1/documents", tags=["Documents"], dependencies=[Depends(verify_internal_service_key)])
def list_documents(
    owner_id: Optional[str] = Query(default=None),
    include_private: bool = Query(default=False),
    pipeline: RAGPipeline = Depends(get_rag_pipeline)
):
    """Lists knowledge base documents visible to the caller."""
    return {
        "success": True,
        "documents": pipeline.vector_store.list_documents(owner_id=owner_id, include_private=include_private)
    }

@app.delete("/api/v1/documents/{document_id}", tags=["Documents"], dependencies=[Depends(verify_internal_service_key)])
def delete_document(
    document_id: str,
    owner_id: Optional[str] = Query(default=None),
    admin_override: bool = Query(default=False),
    pipeline: RAGPipeline = Depends(get_rag_pipeline)
):
    """Deletes an owned document and its chunks from the vector database."""
    try:
        deleted = pipeline.vector_store.delete_document(document_id, owner_id=owner_id, admin_override=admin_override)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {
        "success": True,
        "message": f"Document '{document_id}' successfully removed from vector index."
    }

@app.post("/api/v1/rag/reindex", tags=["RAG"], dependencies=[Depends(verify_internal_service_key)])
def reindex_rag_corpus(pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """Rebuilds vector embeddings and FAISS index across all stored chunks."""
    try:
        return pipeline.reindex_all()
    except EmbeddingServiceError as e:
        raise HTTPException(status_code=503, detail="Embedding service unavailable." if _is_prod else str(e))

# ----------------------------------------------------
# 3. RETRIEVAL & SEARCH ENDPOINT
# ----------------------------------------------------

@app.post("/api/v1/rag/search", response_model=SearchResponse, tags=["RAG"], dependencies=[Depends(verify_internal_service_key)])
def search_knowledge_base(req: SearchQueryRequest, pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """
    Performs top-K hybrid vector + lexical search over indexed knowledge chunks.
    """
    try:
        return pipeline.search(
            query=req.query,
            top_k=req.top_k or settings.TOP_K,
            role_filter=req.role_filter,
            tech_filter=req.tech_filter,
            similarity_threshold=req.similarity_threshold,
            owner_id=req.owner_id
        )
    except RAGServiceUnavailableError as e:
        raise HTTPException(status_code=503, detail="Vector search service unavailable." if _is_prod else str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail="Vector search failed." if _is_prod else f"Vector search failed: {str(e)}")

# ----------------------------------------------------
# 4. RAG-GROUNDED INTERVIEW GENERATION
# ----------------------------------------------------

@app.post("/api/v1/rag/generate-interview", response_model=RAGInterviewResponse, tags=["RAG"], dependencies=[Depends(verify_internal_service_key)])
def generate_rag_interview(req: RAGInterviewRequest, pipeline: RAGPipeline = Depends(get_rag_pipeline)):
    """
    Main RAG recruitment endpoint:
    1. Extracts technical keywords and role requirements from the job description.
    2. Retrieves top-K relevant knowledge base passages via FAISS vector similarity.
    3. Builds a structured, context-grounded prompt.
    4. Invokes Gemini with strict schema enforcement.
    5. Returns structured role difficulty, extracted skills, company trends, and questions.
    """
    try:
        return pipeline.generate_rag_interview(req)
    except RAGServiceUnavailableError as e:
        raise HTTPException(status_code=503, detail="RAG generation service unavailable." if _is_prod else str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail="RAG interview generation failed." if _is_prod else f"RAG interview generation failed: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=False)
