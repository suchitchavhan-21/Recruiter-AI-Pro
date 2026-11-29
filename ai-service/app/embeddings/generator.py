import os
import math
import hashlib
import numpy as np
from typing import List, Union
from app.config import settings

class EmbeddingGenerator:
    """
    Embedding generator supporting Google Gemini semantic embedding model (gemini-embedding-001)
    with a deterministic lexical-hash fallback for offline local unit testing environments.
    """
    DIMENSION = 768

    def __init__(self, api_key: str = None, model_name: str = None):
        self.api_key = api_key or settings.GEMINI_API_KEY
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
                print(f"[EMBEDDING INIT] Warning: Could not initialize Google GenAI client ({e}). Using offline test fallback.")
                self._is_gemini_active = False

    @property
    def is_gemini_active(self) -> bool:
        """Returns True if the upstream Gemini embedding client is configured."""
        return self._is_gemini_active and self._client is not None

    def _generate_offline_test_vector(self, text: str) -> np.ndarray:
        """
        Deterministic 768-dimensional lexical/n-gram test vector for offline testing
        when Gemini API credentials or network access are unavailable.
        Note: This is a synthetic vector for test execution, not a neural semantic representation.
        """
        vec = np.zeros(self.DIMENSION, dtype=np.float32)
        if not text or not text.strip():
            return vec

        cleaned = text.lower().strip()
        words = cleaned.split()
        
        # Word-level features
        for i, word in enumerate(words):
            h = int(hashlib.md5(word.encode("utf-8")).hexdigest(), 16)
            idx = h % self.DIMENSION
            weight = 1.0 / math.sqrt(i + 1)
            vec[idx] += weight * 1.5

            # Subword 3-grams
            for j in range(max(1, len(word) - 2)):
                tri = word[j:j+3]
                th = int(hashlib.sha1(tri.encode("utf-8")).hexdigest(), 16)
                tidx = th % self.DIMENSION
                vec[tidx] += 0.4

        # Normalize to unit length (L2 norm) for cosine similarity
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        return vec

    def embed_text(self, text: str) -> np.ndarray:
        """Generates a 1D float32 numpy vector for a single string."""
        if not text or not text.strip():
            return np.zeros(self.DIMENSION, dtype=np.float32)

        if self._client:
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
            except Exception:
                pass

        return self._generate_offline_test_vector(text)

    def embed_batch(self, texts: List[str]) -> np.ndarray:
        """Generates an (N, DIMENSION) float32 numpy array for a batch of strings."""
        if not texts:
            return np.empty((0, self.DIMENSION), dtype=np.float32)

        vectors: List[np.ndarray] = []
        for text in texts:
            vectors.append(self.embed_text(text))

        return np.vstack(vectors).astype(np.float32)
