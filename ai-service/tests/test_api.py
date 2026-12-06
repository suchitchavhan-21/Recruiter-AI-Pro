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


def test_api_internal_service_key_enforced_when_configured(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "AI_SERVICE_SECRET", "super-secret-internal-key")

    # Missing or invalid key blocked with 401
    assert client.get("/api/v1/rag/stats").status_code == 401
    assert client.get(
        "/api/v1/documents",
        headers={"X-Internal-Service-Key": "wrong-key"}
    ).status_code == 401
    assert client.post(
        "/api/v1/rag/search",
        json={"query": "Redis", "top_k": 1}
    ).status_code == 401

    # Matching key succeeds cleanly (and health endpoint remains readable)
    assert client.get("/health").status_code == 200
    stats_res = client.get(
        "/api/v1/rag/stats",
        headers={"X-Internal-Service-Key": "super-secret-internal-key"}
    )
    assert stats_res.status_code == 200
    assert stats_res.json()["settings"]["gemini_model"] == settings.GEMINI_MODEL


def test_api_private_owner_isolation_and_delete_permissions(client):
    ingest_res = client.post(
        "/api/v1/documents/ingest",
        json={
            "title": "Alpha Private Architecture Note",
            "content": "Private service-specific sharding playbook for Alpha user only.",
            "metadata": {
                "role": "Backend Engineer",
                "technology": "PostgreSQL",
                "owner_id": "user-alpha",
                "scope": "private"
            }
        }
    )
    assert ingest_res.status_code == 201
    doc_id = ingest_res.json()["document_id"]

    # Owner Alpha sees private doc; user Beta must not see Alpha's private doc
    alpha_docs = client.get("/api/v1/documents", params={"owner_id": "user-alpha"}).json()["documents"]
    beta_docs = client.get("/api/v1/documents", params={"owner_id": "user-beta"}).json()["documents"]
    assert any(d["document_id"] == doc_id for d in alpha_docs)
    assert all(d["document_id"] != doc_id for d in beta_docs)

    # Search isolates private docs per owner
    beta_search = client.post(
        "/api/v1/rag/search",
        json={"query": "Alpha user sharding playbook", "top_k": 5, "owner_id": "user-beta"}
    ).json()
    assert all(r["metadata"].get("owner_id") != "user-alpha" for r in beta_search["results"])

    # Unauthorized delete (different owner or seeded global doc) rejected with 403
    assert client.delete(f"/api/v1/documents/{doc_id}", params={"owner_id": "user-beta"}).status_code == 403
    global_docs = [d for d in alpha_docs if d.get("metadata", {}).get("scope") == "global"]
    if global_docs:
        assert client.delete(
            f"/api/v1/documents/{global_docs[0]['document_id']}",
            params={"owner_id": "user-alpha"}
        ).status_code == 403

    # Owner Alpha can delete own private doc cleanly
    assert client.delete(f"/api/v1/documents/{doc_id}", params={"owner_id": "user-alpha"}).status_code == 200


def test_api_upload_accepts_uppercase_text_extension(client):
    res = client.post(
        "/api/v1/documents/upload",
        data={"title": "Uppercase File", "role": "SRE", "technology": "Linux"},
        files={"file": ("RUNBOOK.TXT", b"Zero-downtime rolling deployment checklist and readiness probes for Kubernetes services.", "text/plain")},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["chunks_created"] >= 1


def test_explicit_empty_api_key_forces_offline_embedder_even_when_settings_key_set(monkeypatch):
    from app.config import settings
    from app.embeddings.generator import EmbeddingGenerator

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "AIzaFakeConfiguredKeyLongerThan10")
    embedder = EmbeddingGenerator(api_key="")
    assert embedder.is_gemini_active is False
    assert embedder.vector_space_mode == "offline-lexical-hash"


def test_pipeline_search_applies_configured_similarity_threshold_when_gemini_active(monkeypatch, tmp_path):
    import numpy as np
    from app.config import settings
    from app.models.schemas import DocumentChunk
    from app.rag.pipeline import RAGPipeline
    from app.rag.vector_store import VectorStore

    store = VectorStore(
        dimension=768,
        index_path=str(tmp_path / "idx.bin"),
        metadata_path=str(tmp_path / "meta.json"),
        documents_path=str(tmp_path / "docs.json"),
        vectors_path=str(tmp_path / "vecs.npy"),
    )
    doc_vec = np.zeros((1, 768), dtype=np.float32)
    doc_vec[0, 0] = 1.0
    store.add_chunks(
        document_id="doc-thresh",
        document_title="Relevant Architecture Guide",
        chunks=[
            DocumentChunk(
                chunk_id="c0",
                document_id="doc-thresh",
                document_title="Relevant Architecture Guide",
                chunk_index=0,
                total_chunks=1,
                text="Service mesh mTLS and distributed tracing guide.",
                metadata={"scope": "global"},
            )
        ],
        embeddings=doc_vec,
    )

    pipeline = RAGPipeline(vector_store=store, seed_defaults=False)
    monkeypatch.setattr(pipeline.embedder, "_is_gemini_active", True)
    monkeypatch.setattr(pipeline.embedder, "_client", object())
    monkeypatch.setattr(settings, "SIMILARITY_THRESHOLD", 0.52)

    low_vec = np.zeros(768, dtype=np.float32)
    low_vec[0] = 0.40
    low_vec[1] = 0.9165  # cosine similarity = 0.40 < 0.52
    monkeypatch.setattr(pipeline.embedder, "embed_text", lambda _q: low_vec)

    low_res = pipeline.search("unrelated baking recipe")
    assert low_res.results_count == 0

    high_vec = np.zeros(768, dtype=np.float32)
    high_vec[0] = 0.95
    high_vec[1] = 0.3122  # cosine similarity = 0.95 >= 0.52
    monkeypatch.setattr(pipeline.embedder, "embed_text", lambda _q: high_vec)

    high_res = pipeline.search("service mesh")
    assert high_res.results_count == 1


def test_private_docs_never_leak_or_delete_when_owner_id_omitted_and_top_k_bounded(client):
    ingest_res = client.post(
        "/api/v1/documents/ingest",
        json={
            "title": "Secret Owner Playbook",
            "content": "Confidential disaster recovery credentials and internal runbook steps.",
            "metadata": {
                "role": "SRE",
                "technology": "Kubernetes",
                "owner_id": "owner-secret-1",
                "scope": "private"
            }
        }
    )
    assert ingest_res.status_code == 201
    doc_id = ingest_res.json()["document_id"]

    # Listing without owner_id must NOT return private documents
    public_docs = client.get("/api/v1/documents").json()["documents"]
    assert all(d["document_id"] != doc_id for d in public_docs)

    # Search without owner_id must NOT return private chunks
    public_search = client.post(
        "/api/v1/rag/search",
        json={"query": "Confidential disaster recovery", "top_k": 5}
    ).json()
    assert all(r["document_id"] != doc_id for r in public_search["results"])

    # Deleting a private document without owner_id must fail with 403
    assert client.delete(f"/api/v1/documents/{doc_id}").status_code == 403

    # Excessive top_k > 20 must fail schema validation with 422
    assert client.post("/api/v1/rag/search", json={"query": "Kubernetes", "top_k": 25}).status_code == 422


