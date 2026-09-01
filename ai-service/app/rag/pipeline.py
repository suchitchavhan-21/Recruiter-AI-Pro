import os
import time
import json
import uuid
from typing import List, Dict, Any, Optional
from app.config import settings
from app.rag.chunking import TextChunker
from app.embeddings.generator import EmbeddingGenerator
from app.rag.vector_store import VectorStore
from app.prompts.rag import build_rag_interview_prompt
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

DEFAULT_SEEDED_DOCS = [
    {
        "title": "System Design & Distributed Scalability Guidelines",
        "content": """Distributed Systems & High-Throughput System Design:
Key topics include rate limiting with Redis token bucket algorithms, distributed cache invalidation strategies, database sharding versus read replicas, CAP theorem tradeoffs, p99 latency optimization, idempotent message queues (Kafka, RabbitMQ), and microservice fault tolerance with circuit breakers. When evaluating staff and senior candidates, probe on single points of failure (SPOF), backpressure handling, and graceful degradation during network partitions.""",
        "metadata": {"role": "Backend / Staff Engineer", "technology": "System Design, Redis, Kafka", "source_type": "official_curriculum"}
    },
    {
        "title": "Modern Frontend & React Performance Benchmarks",
        "content": """Frontend Architecture & Web Vitals:
Key evaluation areas include React Server Components (RSC), Next.js App Router hydration, Core Web Vitals (LCP, FID/INP, CLS), client-side memoization pitfalls (useMemo/useCallback abuse), state management (Zustand, Redux Toolkit), virtualized lists for high-density rendering, and accessible ARIA keyboard navigation. Candidates should articulate browser rendering pipeline stages (Recalculate Style, Layout, Paint, Composite).""",
        "metadata": {"role": "Frontend / Full Stack Engineer", "technology": "React, TypeScript, Next.js", "source_type": "official_curriculum"}
    },
    {
        "title": "AI/ML & RAG Architecture Interview Guide",
        "content": """AI Engineering, RAG & LLM Application Patterns:
Critical interview topics include semantic chunking strategies (fixed-size vs sentence-boundary), vector database selection (FAISS, Chroma, Pinecone), embedding model dimensionality, cosine similarity vs inner product, hybrid search (BM25 lexical + vector dense), reranking (Cross-Encoders), hallucination mitigation, structured JSON schema enforcement, prompt engineering, and LLM evaluation metrics (faithfulness, answer relevance).""",
        "metadata": {"role": "AI / ML / RAG Engineer", "technology": "Python, RAG, FAISS, Gemini, LLMs", "source_type": "official_curriculum"}
    }
]

class RAGPipeline:
    """
    Core RAG Pipeline coordinating ingestion, chunking, embedding generation,
    FAISS vector retrieval, and retrieval-grounded interview generation.
    """
    def __init__(self):
        self.chunker = TextChunker(
            default_chunk_size=settings.CHUNK_SIZE,
            default_chunk_overlap=settings.CHUNK_OVERLAP
        )
        self.embedder = EmbeddingGenerator()
        self.vector_store = VectorStore(
            dimension=EmbeddingGenerator.DIMENSION,
            index_path=settings.VECTOR_INDEX_FILE,
            metadata_path=settings.METADATA_STORE_FILE,
            documents_path=settings.DOCUMENTS_STORE_FILE
        )
        self._gemini_client = None
        self._init_gemini()
        self.seed_default_knowledge()

    def _init_gemini(self):
        if settings.GEMINI_API_KEY and len(settings.GEMINI_API_KEY.strip()) > 10 and not settings.GEMINI_API_KEY.startswith("mock_"):
            try:
                from google import genai
                self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
            except Exception as e:
                print(f"[RAG PIPELINE] Gemini client initialization note: {e}")

    def seed_default_knowledge(self):
        """Seeds default knowledge guides if store has no chunks and no documents."""
        if len(self.vector_store.chunks_metadata) == 0 and len(self.vector_store.list_documents()) == 0:
            for doc in DEFAULT_SEEDED_DOCS:
                self.ingest_text(
                    title=doc["title"],
                    content=doc["content"],
                    metadata=doc["metadata"]
                )

    def ingest_text(
        self,
        title: str,
        content: str,
        metadata: Dict[str, Any] = None,
        chunk_size: int = None,
        chunk_overlap: int = None
    ) -> IngestResponse:
        """
        Ingests a raw text document into the RAG knowledge base.
        """
        document_id = str(uuid.uuid4())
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

    def search(
        self,
        query: str,
        top_k: int = 4,
        role_filter: Optional[str] = None,
        tech_filter: Optional[str] = None,
        similarity_threshold: Optional[float] = None
    ) -> SearchResponse:
        """
        Retrieves top-K knowledge chunks for a query string.
        """
        if len(self.vector_store.chunks_metadata) == 0:
            self.seed_default_knowledge()

        thresh = similarity_threshold if similarity_threshold is not None else 0.0
        k = top_k or settings.TOP_K

        # 1. Embed query
        query_vector = self.embedder.embed_text(query)

        # 2. Vector search
        results = self.vector_store.search(
            query_vector=query_vector,
            top_k=k,
            similarity_threshold=thresh,
            role_filter=role_filter,
            tech_filter=tech_filter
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
            top_k=request.top_k or settings.TOP_K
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

        # 3. Call Gemini
        generated_data = None
        
        if self._gemini_client:
            try:
                response = self._gemini_client.models.generate_content(
                    model=settings.GEMINI_MODEL,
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
            except Exception as e:
                print(f"[RAG GENERATION] Primary model note ({e}).")

        # 4. Fallback or structure validation
        if not generated_data or not isinstance(generated_data, dict):
            sources_summary = [r.document_title for r in search_res.results]
            primary_source = sources_summary[0] if sources_summary else "Knowledge Base"
            generated_data = {
                "difficulty": "Senior",
                "skills": ["Distributed Systems", "High Availability", "Database Optimization", "Incident Response", "Leadership"],
                "companyTrends": f"Heavy emphasis on production resilience, low-latency architecture, and high team autonomy at {request.company_name or 'the organization'}.",
                "questions": [
                    {
                        "id": 1,
                        "text": f"For a {request.role or 'Software Engineer'} role, how do you architect a high-throughput API with distributed caching and failover mechanisms?",
                        "type": "technical",
                        "expectedFocus": "Cache invalidation strategies, Redis clustering, connection pools, and circuit breakers",
                        "topic": "System Architecture",
                        "grounded_source": primary_source
                    },
                    {
                        "id": 2,
                        "text": "Tell me about a complex project where you had to lead alignment across conflicting engineering requirements.",
                        "type": "behavioral",
                        "expectedFocus": "Conflict resolution, data-driven compromise, stakeholder buy-in",
                        "topic": "Engineering Leadership",
                        "grounded_source": None
                    },
                    {
                        "id": 3,
                        "text": "How do you evaluate and optimize p99 latency regressions in high-traffic microservices?",
                        "type": "technical",
                        "expectedFocus": "APM tracing, query plan optimization, thread pool saturation, network bottlenecks",
                        "topic": "Performance & Observability",
                        "grounded_source": sources_summary[1] if len(sources_summary) > 1 else primary_source
                    },
                    {
                        "id": 4,
                        "text": "Can you walk through a production outage you managed? What went wrong and what preventative measures did you implement?",
                        "type": "behavioral",
                        "expectedFocus": "Blameless post-mortems, rapid mitigation, automated canary rollouts",
                        "topic": "Incident Management",
                        "grounded_source": None
                    },
                    {
                        "id": 5,
                        "text": "How would you design a distributed rate limiter to handle multi-region tenant traffic without introducing single points of failure?",
                        "type": "technical",
                        "expectedFocus": "Token bucket / sliding log algorithms, Redis hash keys, eventual consistency, local caches",
                        "topic": "Distributed Scalability",
                        "grounded_source": primary_source
                    }
                ]
            }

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
