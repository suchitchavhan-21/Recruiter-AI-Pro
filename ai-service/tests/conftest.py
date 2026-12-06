import atexit
import os
import shutil
import sys
import tempfile

_AI_SERVICE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _AI_SERVICE_ROOT not in sys.path:
    sys.path.insert(0, _AI_SERVICE_ROOT)

# Force offline deterministic test isolation unless live Gemini evaluation is explicitly requested
if os.getenv("RUN_LIVE_GEMINI_TESTS") != "1":
    os.environ["GEMINI_API_KEY"] = ""
os.environ["AI_SERVICE_SECRET"] = ""

_PYTEST_VECTOR_STORE_DIR = tempfile.mkdtemp(prefix="recruiter_pytest_store_")
os.environ["VECTOR_STORE_PATH"] = _PYTEST_VECTOR_STORE_DIR
atexit.register(lambda: shutil.rmtree(_PYTEST_VECTOR_STORE_DIR, ignore_errors=True))

from app.config import settings  # noqa: E402

if os.getenv("RUN_LIVE_GEMINI_TESTS") != "1":
    settings.GEMINI_API_KEY = ""
settings.AI_SERVICE_SECRET = ""

settings.STORAGE_DIR = _PYTEST_VECTOR_STORE_DIR
settings.VECTOR_INDEX_FILE = os.path.join(_PYTEST_VECTOR_STORE_DIR, "faiss_index.bin")
settings.VECTORS_STORE_FILE = os.path.join(_PYTEST_VECTOR_STORE_DIR, "vectors.npy")
settings.METADATA_STORE_FILE = os.path.join(_PYTEST_VECTOR_STORE_DIR, "chunks_metadata.json")
settings.DOCUMENTS_STORE_FILE = os.path.join(_PYTEST_VECTOR_STORE_DIR, "documents.json")
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
