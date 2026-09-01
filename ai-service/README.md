# AI Recruiter Pro - Python AI & RAG Microservice

Production-ready Retrieval-Augmented Generation (RAG) and intelligent recruitment blueprinting microservice built with **FastAPI**, **FAISS**, **Gemini API**, and **Pydantic**.

---

## Architecture Overview

```
[Job Description / Ingested Curriculum]
                 │
                 ▼
     [Semantic Text Chunker]
  (Sliding window with paragraph & sentence preservation)
                 │
                 ▼
     [Embedding Generator]
  (Gemini text-embedding-004 + deterministic 768-dim fallback)
                 │
                 ▼
     [FAISS Vector Store]
  (Cosine similarity IndexFlatIP + JSON metadata mapping)
                 │
                 ▼
     [Semantic Retriever]
  (Top-K chunk retrieval with score thresholding & role filters)
                 │
                 ▼
     [RAG Prompt Orchestrator]
  (Strict system instructions + structured grounding context)
                 │
                 ▼
   [Gemini Structured Inference]
  (Strict JSON output: difficulty, extracted skills, company trends, questions)
```

---

## Directory Structure

```
ai-service/
├── app/
│   ├── main.py                  # FastAPI entry point, routers & middleware
│   ├── config.py                # Pydantic Settings & environment variables
│   ├── models/
│   │   └── schemas.py           # Ingestion, search, RAG & health schemas
│   ├── rag/
│   │   ├── chunking.py          # Sliding-window semantic text chunker
│   │   ├── vector_store.py      # FAISS IndexFlatIP & document metadata persistence
│   │   └── pipeline.py          # End-to-end RAG ingestion, search & inference
│   ├── embeddings/
│   │   └── generator.py         # 768-dim vectorizer (Gemini + resilient fallback)
│   └── prompts/
│       └── rag.py               # Grounded recruitment prompt builder
├── tests/
│   ├── test_chunking.py         # Chunker & overlap boundary tests
│   ├── test_embeddings.py       # Dimensionality & normalization tests
│   ├── test_vector_store.py     # FAISS add, search & delete tests
│   ├── test_retrieval.py        # Semantic search & generation tests
│   ├── test_prompts.py          # Prompt formatting tests
│   └── test_api.py              # FastAPI endpoints integration tests
├── data/                        # Persistent FAISS index and metadata storage
├── requirements.txt             # Python dependencies
├── .env.example                 # Configuration template
└── README.md                    # Service documentation
```

---

## API Endpoints

### Health & Stats
- `GET /health` : Service status, FAISS ready state, total document & chunk counts.
- `GET /api/v1/rag/stats` : RAG pipeline parameters, embedding model, and vector store metrics.

### Document Ingestion
- `POST /api/v1/documents/ingest` : Ingest raw text curriculum, company guidelines, and rubrics.
- `POST /api/v1/documents/upload` : Ingest file formats (`.pdf`, `.docx`, `.txt`, `.md`).
- `GET /api/v1/documents` : List all indexed knowledge documents with character & chunk stats.
- `DELETE /api/v1/documents/{document_id}` : Delete document and automatically re-index FAISS store.

### Semantic Search & RAG Generation
- `POST /api/v1/rag/search` : Top-K cosine similarity search with score filtering.
- `POST /api/v1/rag/generate-interview` : Job-description-aware, retrieval-grounded interview generation.

---

## Running Locally

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Run test suite
PYTHONPATH=. pytest tests/

# 3. Start development server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
