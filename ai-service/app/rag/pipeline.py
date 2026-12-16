import os
import time
import json
import uuid
from typing import List, Dict, Any, Optional
from app.config import settings
from app.rag.chunking import TextChunker
from app.embeddings.generator import EmbeddingGenerator, EmbeddingServiceError
from app.rag.vector_store import VectorStore
from app.prompts.rag import build_rag_interview_prompt
from app.rag.knowledge_seed import DEFAULT_SEEDED_DOCS
from app.models.schemas import (
    DocumentChunk,
    DocumentIngestRequest,
    IngestResponse,
    SearchQueryRequest,
    SearchResponse,
    SearchResultItem,
    RAGInterviewRequest,
    RAGInterviewResponse,
    QuestionItem
)


class RAGServiceUnavailableError(RuntimeError):
    """Raised when the upstream Gemini generation service is unavailable or unconfigured."""


class RAGPipeline:
    """
    Core RAG Pipeline coordinating ingestion, chunking, embedding generation,
    vector retrieval, and retrieval-grounded interview generation.
    """
    def __init__(
        self,
        vector_store: Optional[VectorStore] = None,
        embedder: Optional[EmbeddingGenerator] = None,
        seed_defaults: bool = True
    ):
        self.chunker = TextChunker(
            default_chunk_size=settings.CHUNK_SIZE,
            default_chunk_overlap=settings.CHUNK_OVERLAP
        )
        self.embedder = embedder or EmbeddingGenerator()
        self.vector_store = vector_store or VectorStore(
            dimension=EmbeddingGenerator.DIMENSION,
            index_path=settings.VECTOR_INDEX_FILE,
            metadata_path=settings.METADATA_STORE_FILE,
            documents_path=settings.DOCUMENTS_STORE_FILE,
            vectors_path=settings.VECTORS_STORE_FILE
        )
        self._gemini_client = None
        self._init_gemini()
        if seed_defaults:
            self.seed_default_knowledge()
        self._ensure_vector_space_alignment()

    def _init_gemini(self):
        if settings.GEMINI_API_KEY and len(settings.GEMINI_API_KEY.strip()) > 10 and not settings.GEMINI_API_KEY.startswith("mock_"):
            try:
                from google import genai
                self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
            except Exception as e:
                print(f"[RAG PIPELINE] Gemini client initialization note: {e}")

    def _ensure_vector_space_alignment(self):
        """Re-embeds existing chunks if active Gemini embeddings differ from persisted offline vectors."""
        if (
            self.embedder.is_gemini_active
            and len(self.vector_store.chunks_metadata) > 0
            and self.vector_store.vector_space_mode != self.embedder.vector_space_mode
        ):
            try:
                texts = [c["text"] for c in self.vector_store.chunks_metadata]
                embeddings = self.embedder.embed_batch(texts)
                self.vector_store.rebuild_vectors(embeddings, vector_space_mode=self.embedder.vector_space_mode)
            except Exception as e:
                print(f"[RAG PIPELINE] Deferred vector space alignment note: {e}")

    def seed_default_knowledge(self):
        """Seeds default knowledge guides if store has no chunks and no documents."""
        if len(self.vector_store.chunks_metadata) == 0 and len(self.vector_store.list_documents()) == 0:
            for doc in DEFAULT_SEEDED_DOCS:
                seed_meta = {**doc.get("metadata", {}), "scope": "global", "owner_id": None}
                self.ingest_text(
                    title=doc["title"],
                    content=doc["content"],
                    metadata=seed_meta
                )

    def ingest_text(
        self,
        title: str,
        content: str,
        metadata: Dict[str, Any] = None,
        chunk_size: int = None,
        chunk_overlap: int = None,
        document_id: Optional[str] = None
    ) -> IngestResponse:
        """
        Ingests a raw text document into the RAG knowledge base.
        """
        document_id = (document_id or "").strip() or str(uuid.uuid4())
        doc_metadata = metadata or {}
        doc_metadata["created_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

        # 1. Chunking
        chunks = self.chunker.chunk_document(
            document_id=document_id,
            document_title=title,
            content=content,
            metadata=doc_metadata,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap
        )

        if not chunks:
            return IngestResponse(
                success=False,
                document_id=document_id,
                title=title,
                chunks_created=0,
                message="Document was empty or could not be parsed."
            )

        # 2. Embedding Generation
        chunk_texts = [c.text for c in chunks]
        embeddings = self.embedder.embed_batch(chunk_texts)

        # 3. Vector Store indexing
        self.vector_store.vector_space_mode = self.embedder.vector_space_mode
        self.vector_store.add_chunks(
            document_id=document_id,
            document_title=title,
            chunks=chunks,
            embeddings=embeddings,
            doc_metadata=doc_metadata
        )

        return IngestResponse(
            success=True,
            document_id=document_id,
            title=title,
            chunks_created=len(chunks),
            message=f"Successfully indexed document with {len(chunks)} knowledge chunks into FAISS vector store."
        )

    def reindex_all(self) -> Dict[str, Any]:
        """Re-embeds all persisted chunks with the active embedding generator and rebuilds the FAISS index."""
        total_chunks = len(self.vector_store.chunks_metadata)
        if total_chunks == 0:
            return {"success": True, "reindexed_chunks": 0, "vector_space_mode": self.embedder.vector_space_mode}
        texts = [c["text"] for c in self.vector_store.chunks_metadata]
        embeddings = self.embedder.embed_batch(texts)
        self.vector_store.rebuild_vectors(embeddings, vector_space_mode=self.embedder.vector_space_mode)
        return {
            "success": True,
            "reindexed_chunks": total_chunks,
            "vector_space_mode": self.embedder.vector_space_mode
        }

    def search(
        self,
        query: str,
        top_k: int = 4,
        role_filter: Optional[str] = None,
        tech_filter: Optional[str] = None,
        similarity_threshold: Optional[float] = None,
        owner_id: Optional[str] = None
    ) -> SearchResponse:
        """
        Retrieves top-K knowledge chunks for a query string using hybrid dense + lexical re-ranking.
        """
        if len(self.vector_store.chunks_metadata) == 0:
            self.seed_default_knowledge()

        default_thresh = settings.SIMILARITY_THRESHOLD if self.embedder.is_gemini_active else 0.0
        thresh = similarity_threshold if similarity_threshold is not None else default_thresh
        k = top_k or settings.TOP_K

        try:
            query_vector = self.embedder.embed_text(query)
        except EmbeddingServiceError as e:
            raise RAGServiceUnavailableError(str(e)) from e

        results = self.vector_store.search(
            query_vector=query_vector,
            top_k=k,
            similarity_threshold=thresh,
            role_filter=role_filter,
            tech_filter=tech_filter,
            owner_id=owner_id,
            query_text=query
        )

        return SearchResponse(
            query=query,
            results_count=len(results),
            results=results
        )

    def generate_rag_interview(
        self,
        request: RAGInterviewRequest
    ) -> RAGInterviewResponse:
        """
        Retrieval-grounded interview generation pipeline.
        """
        start_time = time.time()
        
        # 1. Search vector store
        query = f"{request.role or ''} {request.job_description[:400]}"
        search_res = self.search(
            query=query,
            top_k=request.top_k or settings.TOP_K,
            owner_id=request.owner_id
        )
        
        retrieved_chunks_dict = [
            {
                "document_title": r.document_title,
                "text": r.text,
                "score": r.score,
                "metadata": r.metadata
            }
            for r in search_res.results
        ]

        # 2. Build Prompt
        prompt = build_rag_interview_prompt(
            job_description=request.job_description,
            role=request.role or "Software Engineer",
            company_name=request.company_name or "Technology Company",
            persona=request.persona or "mentor",
            interviewer_count=request.interviewer_count or 1,
            retrieved_chunks=retrieved_chunks_dict if request.include_retrieved_context else []
        )

        # 3. Call Gemini (with fallback model rotation)
        generated_data = None

        if self._gemini_client:
            candidate_models = [settings.GEMINI_MODEL]
            if settings.GEMINI_FALLBACK_MODEL and settings.GEMINI_FALLBACK_MODEL not in candidate_models:
                candidate_models.append(settings.GEMINI_FALLBACK_MODEL)

            for model_name in candidate_models:
                try:
                    response = self._gemini_client.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config={
                            "response_mime_type": "application/json",
                            "temperature": 0.25
                        }
                    )
                    if response and response.text:
                        raw_text = response.text.strip()
                        if raw_text.startswith("```json"):
                            raw_text = raw_text[7:]
                        if raw_text.startswith("```"):
                            raw_text = raw_text[3:]
                        if raw_text.endswith("```"):
                            raw_text = raw_text[:-3]
                        generated_data = json.loads(raw_text.strip())
                        break
                except Exception as e:
                    print(f"[RAG GENERATION] Model '{model_name}' note ({e}).")

        # 4. Require real AI generation — do not fabricate placeholder questions
        if not generated_data or not isinstance(generated_data, dict) or not generated_data.get("questions"):
            raise RAGServiceUnavailableError(
                "RAG interview generation is temporarily unavailable. Verify GEMINI_API_KEY configuration and retry."
            )

        questions_list: List[QuestionItem] = []
        raw_qs = generated_data.get("questions", [])
        for idx, q in enumerate(raw_qs):
            questions_list.append(
                QuestionItem(
                    id=q.get("id", idx + 1),
                    text=q.get("text", f"Question {idx + 1}"),
                    type=q.get("type", "technical"),
                    expectedFocus=q.get("expectedFocus", "Technical depth and concrete metrics"),
                    topic=q.get("topic", "Engineering"),
                    difficulty=generated_data.get("difficulty", "Senior"),
                    grounded_source=q.get("grounded_source")
                )
            )

        latency_ms = round((time.time() - start_time) * 1000, 2)

        return RAGInterviewResponse(
            difficulty=generated_data.get("difficulty", "Senior"),
            skills=generated_data.get("skills", ["System Design", "Problem Solving"]),
            companyTrends=generated_data.get("companyTrends", "Modern engineering focus on reliability."),
            questions=questions_list,
            retrieval_metadata={
                "chunks_retrieved": len(search_res.results),
                "rag_grounded": len(search_res.results) > 0,
                "latency_ms": latency_ms,
                "sources": [
                    {
                        "title": r.document_title,
                        "score": r.score,
                        "chunk_index": r.chunk_index
                    }
                    for r in search_res.results
                ]
            }
        )
