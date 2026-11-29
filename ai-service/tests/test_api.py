import os
import shutil
import tempfile
import pytest
from fastapi.testclient import TestClient
from app.main import app, get_rag_pipeline
from app.rag.pipeline import RAGPipeline
from app.rag.vector_store import VectorStore


@pytest.fixture
def client():
    temp_dir = tempfile.mkdtemp()
    store = VectorStore(
        dimension=768,
        index_path=os.path.join(temp_dir, "idx.bin"),
        metadata_path=os.path.join(temp_dir, "meta.json"),
        documents_path=os.path.join(temp_dir, "docs.json"),
        vectors_path=os.path.join(temp_dir, "vecs.npy")
    )
    isolated_pipeline = RAGPipeline(vector_store=store)
    isolated_pipeline._gemini_client = None
    app.dependency_overrides[get_rag_pipeline] = lambda: isolated_pipeline
    yield TestClient(app)
    app.dependency_overrides.clear()
    shutil.rmtree(temp_dir, ignore_errors=True)


def test_api_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["vector_store_ready"] is True
    assert "document_count" in data


def test_api_document_ingest_list_and_delete(client):
    payload = {
        "title": "API Engineering Standard",
        "content": "RESTful API endpoints must use HTTP status codes, structured error payloads, and idempotent PUT/DELETE operations.",
        "metadata": {
            "role": "Backend Engineer",
            "technology": "REST, OpenAPI"
        }
    }
    res = client.post("/api/v1/documents/ingest", json=payload)
    assert res.status_code == 201
    ingest_data = res.json()
    assert ingest_data["success"] is True
    assert ingest_data["chunks_created"] >= 1
    doc_id = ingest_data["document_id"]

    # List documents
    list_res = client.get("/api/v1/documents")
    assert list_res.status_code == 200
    docs = list_res.json()["documents"]
    assert any(d["document_id"] == doc_id for d in docs)

    # Delete uploaded doc and ensure seeded knowledge remains searchable
    del_res = client.delete(f"/api/v1/documents/{doc_id}")
    assert del_res.status_code == 200
    search_res = client.post("/api/v1/rag/search", json={"query": "System Design distributed cache invalidation", "top_k": 2})
    assert search_res.status_code == 200
    assert search_res.json()["results_count"] >= 1


def test_api_rag_generate_interview_returns_503_when_ai_unavailable(client):
    payload = {
        "job_description": "Staff Engineer role requiring distributed transaction management and multi-region failover.",
        "role": "Staff Distributed Systems Engineer",
        "company_name": "Google Cloud",
        "interviewer_count": 1
    }
    res = client.post("/api/v1/rag/generate-interview", json=payload)
    assert res.status_code == 503
