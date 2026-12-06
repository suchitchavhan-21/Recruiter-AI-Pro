from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

# Health & Status
class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    vector_store_ready: bool
    document_count: int
    total_chunks: int
    embedding_model: str

# Document Ingestion
class DocumentMetadata(BaseModel):
    role: Optional[str] = None
    technology: Optional[str] = None
    source_type: Optional[str] = "interview_guide"
    difficulty: Optional[str] = "all"
    owner_id: Optional[str] = None
    scope: Optional[str] = "global"
    tags: Optional[List[str]] = []

class DocumentIngestRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200, description="Name or title of the knowledge document")
    content: str = Field(..., min_length=10, max_length=100000, description="Raw text content of the document")
    metadata: Optional[DocumentMetadata] = Field(default_factory=DocumentMetadata)
    chunk_size: Optional[int] = Field(default=None, ge=100, le=4000)
    chunk_overlap: Optional[int] = Field(default=None, ge=0, le=1000)

class DocumentChunk(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str
    chunk_index: int
    total_chunks: int
    text: str
    metadata: Dict[str, Any] = {}

class DocumentRecord(BaseModel):
    document_id: str
    title: str
    created_at: str
    character_count: int
    chunk_count: int
    metadata: Dict[str, Any] = {}

class IngestResponse(BaseModel):
    success: bool
    document_id: str
    title: str
    chunks_created: int
    message: str

# Retrieval & Search
class SearchQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=1000, description="Query string or job description fragment")
    top_k: Optional[int] = Field(default=4, ge=1, le=20)
    role_filter: Optional[str] = None
    tech_filter: Optional[str] = None
    owner_id: Optional[str] = None
    similarity_threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)

class SearchResultItem(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str
    chunk_index: int
    text: str
    score: float
    metadata: Dict[str, Any] = {}

class SearchResponse(BaseModel):
    query: str
    results_count: int
    results: List[SearchResultItem]

# RAG Interview Generation
class RAGInterviewRequest(BaseModel):
    job_description: str = Field(..., min_length=10, description="Full job description text")
    role: Optional[str] = "Software Engineer"
    company_name: Optional[str] = "Technology Firm"
    persona: Optional[str] = "mentor"
    interviewer_count: Optional[int] = 1
    owner_id: Optional[str] = None
    top_k: Optional[int] = 4
    include_retrieved_context: Optional[bool] = True

class QuestionItem(BaseModel):
    id: int
    text: str
    type: str = "technical" # "technical" | "behavioral"
    expectedFocus: str
    topic: Optional[str] = "General"
    difficulty: Optional[str] = "Senior"
    grounded_source: Optional[str] = None

class RAGInterviewResponse(BaseModel):
    difficulty: str
    skills: List[str]
    companyTrends: str
    questions: List[QuestionItem]
    retrieval_metadata: Dict[str, Any] = {
        "chunks_retrieved": 0,
        "rag_grounded": False,
        "sources": []
    }

# RAG Evaluation
class RAGEvaluationMetrics(BaseModel):
    total_retrieval_requests: int
    successful_retrievals: int
    avg_similarity_score: float
    avg_generation_latency_ms: float
    total_documents_indexed: int
    total_chunks_indexed: int
