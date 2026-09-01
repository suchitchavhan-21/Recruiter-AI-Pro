import pytest
from app.rag.pipeline import RAGPipeline
from app.models.schemas import SearchQueryRequest, RAGInterviewRequest

@pytest.fixture
def pipeline():
    return RAGPipeline()

def test_pipeline_default_knowledge_seeded(pipeline):
    docs = pipeline.vector_store.list_documents()
    assert len(docs) >= 1

def test_pipeline_semantic_search(pipeline):
    res = pipeline.search(query="Redis distributed cache and token bucket rate limiter", top_k=2)
    assert res.results_count > 0
    assert len(res.results) > 0
    assert res.results[0].score >= 0.0

def test_pipeline_generate_rag_interview(pipeline):
    req = RAGInterviewRequest(
        job_description="We are seeking a Senior Backend Engineer proficient with distributed systems, high-concurrency databases, Redis caching, and Kafka streaming pipelines.",
        role="Senior Backend Engineer",
        company_name="Stripe",
        interviewer_count=1
    )
    res = pipeline.generate_rag_interview(req)
    assert res.difficulty in ["Entry", "Mid", "Senior", "Expert"]
    assert len(res.questions) == 5
    assert len(res.skills) > 0
    assert res.retrieval_metadata["rag_grounded"] is True
