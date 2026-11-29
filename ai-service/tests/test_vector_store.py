import pytest
import os
import shutil
import tempfile
import numpy as np
from app.rag.vector_store import VectorStore
from app.models.schemas import DocumentChunk

@pytest.fixture
def temp_store():
    temp_dir = tempfile.mkdtemp()
    idx_path = os.path.join(temp_dir, "test_index.bin")
    meta_path = os.path.join(temp_dir, "test_meta.json")
    docs_path = os.path.join(temp_dir, "test_docs.json")
    
    store = VectorStore(
        dimension=768,
        index_path=idx_path,
        metadata_path=meta_path,
        documents_path=docs_path
    )
    yield store
    shutil.rmtree(temp_dir, ignore_errors=True)

def test_vector_store_add_and_search(temp_store):
    chunks = [
        DocumentChunk(
            chunk_id="doc1_c0",
            document_id="doc1",
            document_title="Redis Guidelines",
            chunk_index=0,
            total_chunks=1,
            text="Redis uses in-memory data structures and LRU cache eviction policies.",
            metadata={"technology": "Redis"}
        ),
        DocumentChunk(
            chunk_id="doc2_c0",
            document_id="doc2",
            document_title="React Components",
            chunk_index=0,
            total_chunks=1,
            text="React components use hooks like useState and useEffect for UI state.",
            metadata={"technology": "React"}
        )
    ]
    # Create normalized dummy vectors
    v1 = np.ones(768, dtype=np.float32)
    v1 = v1 / np.linalg.norm(v1)
    
    v2 = np.zeros(768, dtype=np.float32)
    v2[0:100] = 1.0
    v2 = v2 / np.linalg.norm(v2)
    
    embeddings = np.vstack([v1, v2])

    count = temp_store.add_chunks("doc1", "Redis Guidelines", chunks, embeddings)
    assert count == 2

    # Query matching v1 closely
    results = temp_store.search(query_vector=v1, top_k=2)
    assert len(results) >= 1
    assert results[0].document_title == "Redis Guidelines"
    assert results[0].score > 0.9

def test_vector_store_deletion(temp_store):
    chunks_a = [
        DocumentChunk(
            chunk_id="docA_c0",
            document_id="docA",
            document_title="To Be Deleted",
            chunk_index=0,
            total_chunks=1,
            text="Sample temporary document content for deletion.",
            metadata={"role": "Junior"}
        )
    ]
    chunks_b = [
        DocumentChunk(
            chunk_id="docB_c0",
            document_id="docB",
            document_title="Surviving Document",
            chunk_index=0,
            total_chunks=1,
            text="Distributed systems Raft consensus and failover notes.",
            metadata={"role": "Staff", "technology": "Distributed Systems"}
        )
    ]
    vec_a = np.ones((1, 768), dtype=np.float32)
    vec_b = np.zeros((1, 768), dtype=np.float32)
    vec_b[0, :64] = 1.0

    temp_store.add_chunks("docA", "To Be Deleted", chunks_a, vec_a)
    temp_store.add_chunks("docB", "Surviving Document", chunks_b, vec_b)

    assert len(temp_store.list_documents()) == 2
    deleted = temp_store.delete_document("docA")
    assert deleted is True
    assert len(temp_store.list_documents()) == 1

    # Surviving document must still be searchable after deleting another document
    results = temp_store.search(query_vector=vec_b[0], top_k=2, role_filter="Staff")
    assert len(results) == 1
    assert results[0].document_id == "docB"
    assert results[0].document_title == "Surviving Document"

    # Persistence across fresh VectorStore reload
    reloaded = VectorStore(
        dimension=768,
        index_path=temp_store.index_path,
        metadata_path=temp_store.metadata_path,
        documents_path=temp_store.documents_path,
        vectors_path=temp_store.vectors_path
    )
    reloaded_results = reloaded.search(query_vector=vec_b[0], top_k=2, tech_filter="Distributed")
    assert len(reloaded_results) == 1
    assert reloaded_results[0].document_id == "docB"
