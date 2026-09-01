import pytest
from app.rag.chunking import TextChunker

def test_chunking_small_document():
    chunker = TextChunker(default_chunk_size=500, default_chunk_overlap=100)
    text = "This is a brief job description. It requires Python and React."
    chunks = chunker.chunk_document(
        document_id="doc_1",
        document_title="Brief Job",
        content=text
    )
    assert len(chunks) == 1
    assert chunks[0].chunk_index == 0
    assert chunks[0].total_chunks == 1
    assert "Python and React" in chunks[0].text

def test_chunking_with_overlap():
    chunker = TextChunker(default_chunk_size=100, default_chunk_overlap=30)
    paragraphs = [
        "First paragraph describes backend distributed architecture with microservices.",
        "Second paragraph details Redis caching strategies, TTL invalidation, and cluster replication.",
        "Third paragraph outlines PostgreSQL connection pooling, indexing, and query optimization."
    ]
    long_text = "\n\n".join(paragraphs)
    chunks = chunker.chunk_document(
        document_id="doc_2",
        document_title="Distributed Systems",
        content=long_text
    )
    assert len(chunks) >= 2
    for c in chunks:
        assert len(c.text) > 0
        assert c.document_id == "doc_2"

def test_chunking_clean_whitespace():
    chunker = TextChunker()
    dirty_text = "   Line 1\r\n\r\n\n\nLine 2     with   extra   spaces.   "
    cleaned = chunker.clean_text(dirty_text)
    assert "\r" not in cleaned
    assert "   " not in cleaned
    assert "Line 1" in cleaned
    assert "Line 2" in cleaned
