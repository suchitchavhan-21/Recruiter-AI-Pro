import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_api_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["vector_store_ready"] is True
    assert "document_count" in data

def test_api_document_ingest_and_list():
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

def test_api_rag_search():
    payload = {
        "query": "System Design distributed cache invalidation",
        "top_k": 2
    }
    res = client.post("/api/v1/rag/search", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "results" in data
    assert data["results_count"] >= 1

def test_api_rag_generate_interview():
    payload = {
        "job_description": "Staff Engineer role requiring distributed transaction management, Raft consensus algorithms, and multi-region failover.",
        "role": "Staff Distributed Systems Engineer",
        "company_name": "Google Cloud",
        "interviewer_count": 1
    }
    res = client.post("/api/v1/rag/generate-interview", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "questions" in data
    assert len(data["questions"]) == 5
    assert "retrieval_metadata" in data
