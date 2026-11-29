import json
import os
import shutil
import tempfile
import pytest
from app.rag.pipeline import RAGPipeline, RAGServiceUnavailableError
from app.rag.vector_store import VectorStore
from app.models.schemas import RAGInterviewRequest


@pytest.fixture
def pipeline():
    temp_dir = tempfile.mkdtemp()
    store = VectorStore(
        dimension=768,
        index_path=os.path.join(temp_dir, "idx.bin"),
        metadata_path=os.path.join(temp_dir, "meta.json"),
        documents_path=os.path.join(temp_dir, "docs.json"),
        vectors_path=os.path.join(temp_dir, "vecs.npy")
    )
    p = RAGPipeline(vector_store=store)
    p._gemini_client = None
    yield p
    shutil.rmtree(temp_dir, ignore_errors=True)


def test_pipeline_default_knowledge_seeded(pipeline):
    docs = pipeline.vector_store.list_documents()
    assert len(docs) >= 3


def test_pipeline_semantic_search(pipeline):
    res = pipeline.search(query="Redis distributed cache and token bucket rate limiter", top_k=2)
    assert res.results_count > 0
    assert len(res.results) > 0
    assert res.results[0].score >= 0.0


def test_pipeline_generate_rag_interview_requires_ai_or_succeeds_with_model(pipeline):
    req = RAGInterviewRequest(
        job_description="We are seeking a Senior Backend Engineer proficient with distributed systems, Redis caching, and Kafka.",
        role="Senior Backend Engineer",
        company_name="Stripe",
        interviewer_count=1
    )

    # Without Gemini configured, must raise 503-mapped error rather than fabricating questions
    with pytest.raises(RAGServiceUnavailableError):
        pipeline.generate_rag_interview(req)

    # With a mock Gemini response, returns retrieval-grounded blueprint
    class FakeResponse:
        text = json.dumps({
            "difficulty": "Senior",
            "skills": ["Redis", "Kafka", "Distributed Systems"],
            "companyTrends": "Focus on fault-tolerant payment reliability.",
            "questions": [
                {
                    "id": i + 1,
                    "text": f"Architecture question {i + 1}",
                    "type": "technical" if i % 2 == 0 else "behavioral",
                    "expectedFocus": "Concrete scalability tradeoffs",
                    "topic": "Distributed Systems",
                    "grounded_source": "System Design & Distributed Scalability Guidelines"
                }
                for i in range(5)
            ]
        })

    class FakeModels:
        @staticmethod
        def generate_content(**kwargs):
            return FakeResponse()

    class FakeClient:
        models = FakeModels()

    pipeline._gemini_client = FakeClient()
    res = pipeline.generate_rag_interview(req)
    assert res.difficulty == "Senior"
    assert len(res.questions) == 5
    assert res.retrieval_metadata["rag_grounded"] is True
