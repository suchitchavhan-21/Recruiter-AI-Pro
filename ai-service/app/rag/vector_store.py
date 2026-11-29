import os
import json
import numpy as np
from typing import List, Dict, Any, Optional, Tuple
from app.config import settings
from app.models.schemas import DocumentChunk, SearchResultItem

try:
    import faiss
    FAISS_AVAILABLE = True
except ImportError:
    FAISS_AVAILABLE = False
    print("[VECTOR STORE] Notice: FAISS not installed; using pure-numpy cosine similarity vector index.")

class VectorStore:
    """
    Production vector database abstraction powered by FAISS (IndexFlatIP for cosine similarity)
    with JSON metadata persistence, top-k search, document deletion, and re-indexing.
    """
    def __init__(
        self,
        dimension: int = 768,
        index_path: str = None,
        metadata_path: str = None,
        documents_path: str = None,
        vectors_path: str = None
    ):
        self.dimension = dimension
        self.index_path = index_path or settings.VECTOR_INDEX_FILE
        self.metadata_path = metadata_path or settings.METADATA_STORE_FILE
        self.documents_path = documents_path or settings.DOCUMENTS_STORE_FILE
        default_vec_dir = os.path.dirname(self.index_path) or settings.STORAGE_DIR
        self.vectors_path = vectors_path or os.path.join(default_vec_dir, "vectors.npy")

        self.chunks_metadata: List[Dict[str, Any]] = []
        self.documents_registry: Dict[str, Dict[str, Any]] = {}
        self.vectors: np.ndarray = np.empty((0, self.dimension), dtype=np.float32)
        self.faiss_index = None

        self._init_store()

    def _init_store(self):
        """Initializes or loads FAISS index, dense vectors, and metadata stores from disk."""
        # 1. Load document registry
        if os.path.exists(self.documents_path):
            try:
                with open(self.documents_path, "r", encoding="utf-8") as f:
                    self.documents_registry = json.load(f)
            except Exception as e:
                print(f"[VECTOR STORE] Error reading documents registry: {e}")
                self.documents_registry = {}

        # 2. Load chunk metadata
        if os.path.exists(self.metadata_path):
            try:
                with open(self.metadata_path, "r", encoding="utf-8") as f:
                    self.chunks_metadata = json.load(f)
            except Exception as e:
                print(f"[VECTOR STORE] Error reading chunk metadata: {e}")
                self.chunks_metadata = []

        # 3. Load persisted numpy vectors when present
        if os.path.exists(self.vectors_path) and len(self.chunks_metadata) > 0:
            try:
                loaded_vecs = np.load(self.vectors_path)
                if loaded_vecs.ndim == 2 and loaded_vecs.shape[1] == self.dimension:
                    self.vectors = loaded_vecs.astype(np.float32)
            except Exception as e:
                print(f"[VECTOR STORE] Error reading vector array: {e}")
                self.vectors = np.empty((0, self.dimension), dtype=np.float32)

        # 4. Load or rebuild FAISS index
        if FAISS_AVAILABLE:
            if os.path.exists(self.index_path) and len(self.chunks_metadata) > 0:
                try:
                    self.faiss_index = faiss.read_index(self.index_path)
                    print(f"[VECTOR STORE] Loaded FAISS index with {self.faiss_index.ntotal} vectors.")
                    # Keep self.vectors synced from FAISS if vectors.npy was not yet saved
                    if self.vectors.shape[0] != self.faiss_index.ntotal and self.faiss_index.ntotal > 0:
                        self.vectors = np.vstack([
                            self.faiss_index.reconstruct(i) for i in range(self.faiss_index.ntotal)
                        ]).astype(np.float32)
                except Exception as e:
                    print(f"[VECTOR STORE] Could not read FAISS index ({e}), rebuilding fresh index.")
                    self.faiss_index = faiss.IndexFlatIP(self.dimension)
                    if self.vectors.shape[0] == len(self.chunks_metadata) and self.vectors.shape[0] > 0:
                        self.faiss_index.add(self.vectors)
            else:
                self.faiss_index = faiss.IndexFlatIP(self.dimension)
                if self.vectors.shape[0] == len(self.chunks_metadata) and self.vectors.shape[0] > 0:
                    self.faiss_index.add(self.vectors)
        else:
            self.faiss_index = None

    def save(self):
        """Persists FAISS index, dense vectors, chunk metadata, and document registry to disk."""
        target_dir = os.path.dirname(self.index_path) or os.path.dirname(self.vectors_path)
        if target_dir:
            os.makedirs(target_dir, exist_ok=True)

        # Save document registry
        try:
            with open(self.documents_path, "w", encoding="utf-8") as f:
                json.dump(self.documents_registry, f, indent=2)
        except Exception as e:
            print(f"[VECTOR STORE] Error saving documents registry: {e}")

        # Save chunk metadata
        try:
            with open(self.metadata_path, "w", encoding="utf-8") as f:
                json.dump(self.chunks_metadata, f, indent=2)
        except Exception as e:
            print(f"[VECTOR STORE] Error saving chunk metadata: {e}")

        # Save dense numpy vector backup so pure-numpy mode & delete rebuilds survive restarts
        try:
            np.save(self.vectors_path, self.vectors.astype(np.float32))
        except Exception as e:
            print(f"[VECTOR STORE] Error saving dense vectors: {e}")

        # Save FAISS index
        if FAISS_AVAILABLE and self.faiss_index is not None:
            try:
                faiss.write_index(self.faiss_index, self.index_path)
            except Exception as e:
                print(f"[VECTOR STORE] Error saving FAISS index: {e}")

    def add_chunks(
        self,
        document_id: str,
        document_title: str,
        chunks: List[DocumentChunk],
        embeddings: np.ndarray,
        doc_metadata: Dict[str, Any] = None
    ) -> int:
        """
        Adds new document chunks and corresponding embeddings into the index.
        """
        if len(chunks) == 0 or embeddings.shape[0] == 0:
            return 0

        # Update document registry
        total_chars = sum(len(c.text) for c in chunks)
        self.documents_registry[document_id] = {
            "document_id": document_id,
            "title": document_title,
            "created_at": doc_metadata.get("created_at") if doc_metadata else None,
            "character_count": total_chars,
            "chunk_count": len(chunks),
            "metadata": doc_metadata or {}
        }

        # Normalize embeddings for cosine similarity
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        normalized_embeddings = (embeddings / norms).astype(np.float32)

        # Append to metadata and vector array
        for chunk in chunks:
            self.chunks_metadata.append({
                "chunk_id": chunk.chunk_id,
                "document_id": chunk.document_id,
                "document_title": chunk.document_title,
                "chunk_index": chunk.chunk_index,
                "total_chunks": chunk.total_chunks,
                "text": chunk.text,
                "metadata": chunk.metadata
            })

        if self.vectors.shape[0] == 0:
            self.vectors = normalized_embeddings
        else:
            self.vectors = np.vstack([self.vectors, normalized_embeddings])

        if FAISS_AVAILABLE and self.faiss_index is not None:
            self.faiss_index.add(normalized_embeddings)

        self.save()
        return len(chunks)

    @staticmethod
    def _matches_filters(
        meta: Dict[str, Any],
        role_filter: Optional[str],
        tech_filter: Optional[str]
    ) -> bool:
        if role_filter:
            role_val = str(meta.get("role") or "").lower()
            if role_filter.lower() not in role_val:
                return False
        if tech_filter:
            tech_val = str(meta.get("technology") or "").lower()
            if tech_filter.lower() not in tech_val:
                return False
        return True

    def search(
        self,
        query_vector: np.ndarray,
        top_k: int = 4,
        similarity_threshold: float = 0.0,
        role_filter: Optional[str] = None,
        tech_filter: Optional[str] = None
    ) -> List[SearchResultItem]:
        """
        Performs cosine similarity search against indexed vector chunks.
        """
        total_items = len(self.chunks_metadata)
        if total_items == 0:
            return []

        # Normalize query vector
        q_norm = np.linalg.norm(query_vector)
        if q_norm > 0:
            q_vec = (query_vector / q_norm).astype(np.float32).reshape(1, -1)
        else:
            q_vec = query_vector.astype(np.float32).reshape(1, -1)

        results: List[SearchResultItem] = []

        if FAISS_AVAILABLE and self.faiss_index is not None and self.faiss_index.ntotal > 0:
            search_k = min(max(top_k * 3, total_items if (role_filter or tech_filter) else top_k), self.faiss_index.ntotal)
            distances, indices = self.faiss_index.search(q_vec, search_k)

            for dist, idx in zip(distances[0], indices[0]):
                if idx < 0 or idx >= len(self.chunks_metadata):
                    continue
                score = float(dist)
                if score < similarity_threshold:
                    continue

                chunk_meta = self.chunks_metadata[idx]
                meta = chunk_meta.get("metadata", {})
                if not self._matches_filters(meta, role_filter, tech_filter):
                    continue

                results.append(
                    SearchResultItem(
                        chunk_id=chunk_meta["chunk_id"],
                        document_id=chunk_meta["document_id"],
                        document_title=chunk_meta["document_title"],
                        chunk_index=chunk_meta["chunk_index"],
                        text=chunk_meta["text"],
                        score=round(score, 4),
                        metadata=meta
                    )
                )
                if len(results) >= top_k:
                    break
        else:
            # Numpy cosine similarity search with identical metadata filtering
            if self.vectors.shape[0] == len(self.chunks_metadata):
                scores = np.dot(self.vectors, q_vec.T).flatten()
                top_indices = np.argsort(-scores)
                for idx in top_indices:
                    score = float(scores[idx])
                    if score < similarity_threshold:
                        continue
                    chunk_meta = self.chunks_metadata[idx]
                    meta = chunk_meta.get("metadata", {})
                    if not self._matches_filters(meta, role_filter, tech_filter):
                        continue

                    results.append(
                        SearchResultItem(
                            chunk_id=chunk_meta["chunk_id"],
                            document_id=chunk_meta["document_id"],
                            document_title=chunk_meta["document_title"],
                            chunk_index=chunk_meta["chunk_index"],
                            text=chunk_meta["text"],
                            score=round(score, 4),
                            metadata=meta
                        )
                    )
                    if len(results) >= top_k:
                        break

        return results

    def delete_document(self, document_id: str) -> bool:
        """
        Removes a document and all its chunks from registry and vector stores,
        cleanly rebuilding the surviving vectors and FAISS index.
        """
        if document_id not in self.documents_registry:
            return False

        del self.documents_registry[document_id]

        keep_indices = [
            idx for idx, c in enumerate(self.chunks_metadata)
            if c.get("document_id") != document_id
        ]

        if not keep_indices:
            self.chunks_metadata = []
            self.vectors = np.empty((0, self.dimension), dtype=np.float32)
        else:
            if self.vectors.shape[0] >= max(keep_indices) + 1:
                surviving_vectors = self.vectors[keep_indices].astype(np.float32)
            elif FAISS_AVAILABLE and self.faiss_index is not None and self.faiss_index.ntotal >= max(keep_indices) + 1:
                surviving_vectors = np.vstack([
                    self.faiss_index.reconstruct(i) for i in keep_indices
                ]).astype(np.float32)
            else:
                surviving_vectors = np.empty((0, self.dimension), dtype=np.float32)

            self.chunks_metadata = [self.chunks_metadata[i] for i in keep_indices]
            self.vectors = surviving_vectors

        if FAISS_AVAILABLE:
            self.faiss_index = faiss.IndexFlatIP(self.dimension)
            if self.vectors.shape[0] > 0:
                self.faiss_index.add(self.vectors)

        self.save()
        return True

    def list_documents(self) -> List[Dict[str, Any]]:
        """Returns the list of all ingested documents."""
        return list(self.documents_registry.values())

    def get_stats(self) -> Dict[str, Any]:
        """Returns vector database status and statistics."""
        return {
            "total_documents": len(self.documents_registry),
            "total_chunks": len(self.chunks_metadata),
            "dimension": self.dimension,
            "faiss_available": FAISS_AVAILABLE,
            "faiss_vectors": self.faiss_index.ntotal if (FAISS_AVAILABLE and self.faiss_index) else int(self.vectors.shape[0])
        }
