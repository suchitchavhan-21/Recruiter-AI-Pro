import os
from pydantic import BaseModel

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


class Settings(BaseModel):
    PROJECT_NAME: str = "AI Recruiter Pro - Python AI Service"
    VERSION: str = "2.1.0"
    API_V1_STR: str = "/api/v1"

    # Server config (bind privately to localhost by default; override explicitly in container)
    HOST: str = os.getenv("AI_SERVICE_HOST", "127.0.0.1")
    PORT: int = int(os.getenv("AI_SERVICE_PORT", "8000"))
    NODE_ENV: str = os.getenv("NODE_ENV", "development")

    # Internal shared secret between Node gateway and FastAPI microservice
    AI_SERVICE_SECRET: str = os.getenv("AI_SERVICE_SECRET", "")

    # CORS config
    ALLOWED_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if o.strip()
    ]

    # Gemini config
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    GEMINI_FALLBACK_MODEL: str = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite")
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")

    # RAG & Vector Store config
    CHUNK_SIZE: int = int(os.getenv("RAG_CHUNK_SIZE", "500"))
    CHUNK_OVERLAP: int = int(os.getenv("RAG_CHUNK_OVERLAP", "100"))
    TOP_K: int = int(os.getenv("RAG_TOP_K", "4"))
    SIMILARITY_THRESHOLD: float = float(os.getenv("RAG_SIMILARITY_THRESHOLD", "0.25"))

    # Storage Paths
    BASE_DIR: str = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    STORAGE_DIR: str = os.getenv("VECTOR_STORE_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data"))
    VECTOR_INDEX_FILE: str = os.path.join(STORAGE_DIR, "faiss_index.bin")
    VECTORS_STORE_FILE: str = os.path.join(STORAGE_DIR, "vectors.npy")
    METADATA_STORE_FILE: str = os.path.join(STORAGE_DIR, "chunks_metadata.json")
    DOCUMENTS_STORE_FILE: str = os.path.join(STORAGE_DIR, "documents.json")


settings = Settings()

# Ensure data directories exist
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
