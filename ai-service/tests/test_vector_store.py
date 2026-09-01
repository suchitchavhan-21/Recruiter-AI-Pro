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
    chunks = [
        DocumentChunk(
            chunk_id="docA_c0",
            document_id="docA",
            document_title="To Be Deleted",
            chunk_index=0,
            total_chunks=1,
            text="Sample temporary document content.",
            metadata={}
        )
    ]
    vec = np.ones((1, 768), dtype=np.float32)
    temp_store.add_chunks("docA", "To Be Deleted", chunks, vec)
    
    assert len(temp_store.list_documents()) == 1
    deleted = temp_store.delete_document("docA")
    assert deleted is True
    assert len(temp_store.list_documents()) == 0
