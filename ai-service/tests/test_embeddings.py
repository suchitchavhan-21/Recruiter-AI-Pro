import pytest
import numpy as np
from app.embeddings.generator import EmbeddingGenerator

def test_embedding_dimensions():
    embedder = EmbeddingGenerator()
    vec = embedder.embed_text("Senior Software Engineer React TypeScript")
    assert isinstance(vec, np.ndarray)
    assert vec.shape == (768,)
    # Norm should be approximately 1.0 (unit vector)
    norm = np.linalg.norm(vec)
    assert abs(norm - 1.0) < 1e-4

def test_embedding_batch():
    embedder = EmbeddingGenerator()
    texts = [
        "Distributed systems and Kafka",
        "React frontend development and CSS styling",
        "PostgreSQL database query tuning"
    ]
    batch_vecs = embedder.embed_batch(texts)
    assert batch_vecs.shape == (3, 768)

def test_empty_string_embedding():
    embedder = EmbeddingGenerator()
    vec = embedder.embed_text("")
    assert vec.shape == (768,)
    assert np.all(vec == 0)
