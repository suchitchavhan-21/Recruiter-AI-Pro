import math
import hashlib
import numpy as np
from typing import List
from app.config import settings


class EmbeddingServiceError(RuntimeError):
    """Raised when live Gemini embedding generation fails instead of corrupting the index with mixed hash vectors."""


class EmbeddingGenerator:
    """
    Embedding generator supporting Google Gemini semantic embedding model (gemini-embedding-001)
    with a deterministic lexical-hash fallback strictly for unconfigured offline local/unit-test environments.
    Never mixes hash vectors with neural embeddings inside an active Gemini-backed store.
    """
    DIMENSION = 768

    def __init__(self, api_key: str = None, model_name: str = None):
        self.api_key = api_key if api_key is not None else settings.GEMINI_API_KEY
        self.model_name = model_name or settings.EMBEDDING_MODEL
        self._client = None
        self._is_gemini_active = False
        self._init_client()

    def _init_client(self):
        if self.api_key and len(self.api_key.strip()) > 10 and not self.api_key.startswith("mock_"):
            try:
                from google import genai
                self._client = genai.Client(api_key=self.api_key)
                self._is_gemini_active = True
            except Exception as e:
                if settings.NODE_ENV == "production":
                    raise EmbeddingServiceError(f"Failed to initialize Gemini embedding client in production: {e}") from e
                print(f"[EMBEDDING INIT] Warning: Could not initialize Google GenAI client ({e}). Using offline test fallback.")
                self._is_gemini_active = False

    @property
    def is_gemini_active(self) -> bool:
        """Returns True if the upstream Gemini embedding client is configured."""
        return self._is_gemini_active and self._client is not None

    @property
    def vector_space_mode(self) -> str:
        return self.model_name if self.is_gemini_active else "offline-lexical-hash"

    def _generate_offline_test_vector(self, text: str) -> np.ndarray:
        """
        Deterministic 768-dimensional lexical/n-gram test vector for offline unit testing ONLY
        when GEMINI_API_KEY is absent.
        """
        vec = np.zeros(self.DIMENSION, dtype=np.float32)
        if not text or not text.strip():
            return vec

        cleaned = text.lower().strip()
        words = cleaned.split()

        for i, word in enumerate(words):
            h = int(hashlib.md5(word.encode("utf-8")).hexdigest(), 16)
            idx = h % self.DIMENSION
            weight = 1.0 / math.sqrt(i + 1)
            vec[idx] += weight * 1.5

            for j in range(max(1, len(word) - 2)):
                tri = word[j:j + 3]
                th = int(hashlib.sha1(tri.encode("utf-8")).hexdigest(), 16)
                tidx = th % self.DIMENSION
                vec[tidx] += 0.4

        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        return vec

    def embed_text(self, text: str) -> np.ndarray:
        """Generates a 1D float32 numpy vector for a single string."""
        if not text or not text.strip():
            return np.zeros(self.DIMENSION, dtype=np.float32)

        if self.is_gemini_active:
            try:
                from google.genai import types
                response = self._client.models.embed_content(
                    model=self.model_name,
                    contents=text,
                    config=types.EmbedContentConfig(output_dimensionality=self.DIMENSION)
                )
                if response and hasattr(response, "embeddings") and response.embeddings:
                    values = response.embeddings[0].values
                    vec = np.array(values, dtype=np.float32)
                    norm = np.linalg.norm(vec)
                    if norm > 0:
                        vec = vec / norm
                    return vec
                raise EmbeddingServiceError("Gemini embedding API returned no vector values.")
            except EmbeddingServiceError:
                raise
            except Exception as exc:
                raise EmbeddingServiceError(
                    f"Gemini embedding request failed ({exc}); refusing to mix incompatible offline vectors."
                ) from exc

        return self._generate_offline_test_vector(text)

    def embed_batch(self, texts: List[str]) -> np.ndarray:
        """Generates an (N, DIMENSION) float32 numpy array for a batch of strings."""
        if not texts:
            return np.empty((0, self.DIMENSION), dtype=np.float32)

        vectors: List[np.ndarray] = [self.embed_text(text) for text in texts]
        return np.vstack(vectors).astype(np.float32)
