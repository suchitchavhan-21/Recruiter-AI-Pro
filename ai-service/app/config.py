import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseModel):
    PROJECT_NAME: str = "AI Recruiter Pro - Python AI Service"
    VERSION: str = "2.0.0"
    API_V1_STR: str = "/api/v1"
    
    # Server config
    HOST: str = os.getenv("AI_SERVICE_HOST", "0.0.0.0")
    PORT: int = int(os.getenv("AI_SERVICE_PORT", "8000"))
    NODE_ENV: str = os.getenv("NODE_ENV", "development")
    
    # Gemini config
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    GEMINI_FALLBACK_MODEL: str = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-2.5-flash")
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "text-embedding-004")
    
    # RAG & Vector Store config
    CHUNK_SIZE: int = int(os.getenv("RAG_CHUNK_SIZE", "500"))
    CHUNK_OVERLAP: int = int(os.getenv("RAG_CHUNK_OVERLAP", "100"))
    TOP_K: int = int(os.getenv("RAG_TOP_K", "4"))
    SIMILARITY_THRESHOLD: float = float(os.getenv("RAG_SIMILARITY_THRESHOLD", "0.25"))
    
    # Storage Paths
    BASE_DIR: str = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    STORAGE_DIR: str = os.getenv("VECTOR_STORE_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data"))
    VECTOR_INDEX_FILE: str = os.path.join(STORAGE_DIR, "faiss_index.bin")
    METADATA_STORE_FILE: str = os.path.join(STORAGE_DIR, "chunks_metadata.json")
    DOCUMENTS_STORE_FILE: str = os.path.join(STORAGE_DIR, "documents.json")

settings = Settings()

# Ensure data directories exist
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
