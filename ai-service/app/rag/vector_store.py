import os
import json
import threading
import tempfile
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
        self.store_meta_path = os.path.join(default_vec_dir, f"{os.path.basename(self.index_path)}.meta.json")
        self.vector_space_mode: Optional[str] = None
        self._lock = threading.RLock()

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

        # 4. Load persisted vector-space mode metadata when present
        if os.path.exists(self.store_meta_path):
            try:
                with open(self.store_meta_path, "r", encoding="utf-8") as f:
                    meta_obj = json.load(f)
                    if isinstance(meta_obj, dict):
                        self.vector_space_mode = meta_obj.get("vector_space_mode")
            except Exception:
                self.vector_space_mode = None

        # 5. Load or rebuild FAISS index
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

    @staticmethod
    def _atomic_write_json(target_path: str, payload: Any) -> None:
        parent = os.path.dirname(target_path) or "."
        fd, tmp_path = tempfile.mkstemp(prefix=".tmp_", suffix=".json", dir=parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2)
            os.replace(tmp_path, target_path)
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def save(self):
        """Thread-safe atomic persistence for FAISS index, dense vectors, chunk metadata, and registry."""
        with self._lock:
            target_dir = os.path.dirname(self.index_path) or os.path.dirname(self.vectors_path)
            if target_dir:
                os.makedirs(target_dir, exist_ok=True)

            try:
                self._atomic_write_json(self.documents_path, self.documents_registry)
            except Exception as e:
                print(f"[VECTOR STORE] Error saving documents registry: {e}")

            try:
                self._atomic_write_json(self.metadata_path, self.chunks_metadata)
            except Exception as e:
                print(f"[VECTOR STORE] Error saving chunk metadata: {e}")

            try:
                vec_dir = os.path.dirname(self.vectors_path) or "."
                fd, tmp_npy = tempfile.mkstemp(prefix=".tmp_", suffix=".npy", dir=vec_dir)
                try:
                    with os.fdopen(fd, "wb") as f:
                        np.save(f, self.vectors.astype(np.float32))
                    os.replace(tmp_npy, self.vectors_path)
                finally:
                    if os.path.exists(tmp_npy):
                        try:
                            os.remove(tmp_npy)
                        except OSError:
                            pass
            except Exception as e:
                print(f"[VECTOR STORE] Error saving dense vectors: {e}")

            if FAISS_AVAILABLE and self.faiss_index is not None:
                try:
                    idx_dir = os.path.dirname(self.index_path) or "."
                    fd, tmp_idx = tempfile.mkstemp(prefix=".tmp_", suffix=".bin", dir=idx_dir)
                    os.close(fd)
                    try:
                        faiss.write_index(self.faiss_index, tmp_idx)
                        os.replace(tmp_idx, self.index_path)
                    finally:
                        if os.path.exists(tmp_idx):
                            try:
                                os.remove(tmp_idx)
                            except OSError:
                                pass
                except Exception as e:
                    print(f"[VECTOR STORE] Error saving FAISS index: {e}")

            if self.vector_space_mode:
                try:
                    self._atomic_write_json(self.store_meta_path, {"vector_space_mode": self.vector_space_mode})
                except Exception as e:
                    print(f"[VECTOR STORE] Error saving vector space metadata: {e}")

    def add_chunks(
        self,
        document_id: str,
        document_title: str,
        chunks: List[DocumentChunk],
        embeddings: np.ndarray,
        doc_metadata: Dict[str, Any] = None
    ) -> int:
        """
        Thread-safe atomic append of new document chunks and corresponding embeddings into the index.
        """
        if len(chunks) == 0 or embeddings.shape[0] == 0:
            return 0

        with self._lock:
            total_chars = sum(len(c.text) for c in chunks)
            self.documents_registry[document_id] = {
                "document_id": document_id,
                "title": document_title,
                "created_at": doc_metadata.get("created_at") if doc_metadata else None,
                "character_count": total_chars,
                "chunk_count": len(chunks),
                "metadata": doc_metadata or {}
            }

            norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
            norms[norms == 0] = 1.0
            normalized_embeddings = (embeddings / norms).astype(np.float32)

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
        tech_filter: Optional[str],
        owner_id: Optional[str] = None
    ) -> bool:
        doc_scope = meta.get("scope", "global")
        doc_owner = meta.get("owner_id")
        if doc_scope == "private" and (not owner_id or doc_owner != owner_id):
            return False
        if role_filter:
            role_val = str(meta.get("role") or "").lower()
            if role_filter.lower() not in role_val:
                return False
        if tech_filter:
            tech_val = str(meta.get("technology") or "").lower()
            if tech_filter.lower() not in tech_val:
                return False
        return True

    @staticmethod
    def _lexical_overlap_score(query_text: Optional[str], chunk_text: str, title: str) -> float:
        if not query_text:
            return 0.0
        import re
        q_tokens = {tok for tok in re.findall(r"[a-z0-9_+.-]{2,}", query_text.lower()) if len(tok) >= 2}
        if not q_tokens:
            return 0.0
        haystack = f"{title} {chunk_text}".lower()
        hits = sum(1 for tok in q_tokens if tok in haystack)
        return min(1.0, hits / max(1, len(q_tokens)))

    def search(
        self,
        query_vector: np.ndarray,
        top_k: int = 4,
        similarity_threshold: float = 0.0,
        role_filter: Optional[str] = None,
        tech_filter: Optional[str] = None,
        owner_id: Optional[str] = None,
        query_text: Optional[str] = None
    ) -> List[SearchResultItem]:
        """
        Thread-safe hybrid dense + lexical re-ranked cosine similarity search against indexed vector chunks.
        """
        with self._lock:
            total_items = len(self.chunks_metadata)
            if total_items == 0:
                return []

            q_norm = np.linalg.norm(query_vector)
            if q_norm > 0:
                q_vec = (query_vector / q_norm).astype(np.float32).reshape(1, -1)
            else:
                q_vec = query_vector.astype(np.float32).reshape(1, -1)

            candidates: List[Tuple[float, Dict[str, Any]]] = []

            if FAISS_AVAILABLE and self.faiss_index is not None and self.faiss_index.ntotal > 0:
                filtered_cap = (
                    self.faiss_index.ntotal
                    if self.faiss_index.ntotal <= 5000
                    else min(max(top_k * 50, 2000), self.faiss_index.ntotal)
                )
                search_k = filtered_cap if (role_filter or tech_filter or owner_id or query_text) else min(top_k, self.faiss_index.ntotal)
                distances, indices = self.faiss_index.search(q_vec, search_k)

                for dist, idx in zip(distances[0], indices[0]):
                    if idx < 0 or idx >= len(self.chunks_metadata):
                        continue
                    dense_score = float(dist)
                    chunk_meta = self.chunks_metadata[idx]
                    meta = chunk_meta.get("metadata", {})
                    if not self._matches_filters(meta, role_filter, tech_filter, owner_id):
                        continue

                    lexical = self._lexical_overlap_score(query_text, chunk_meta["text"], chunk_meta["document_title"])
                    combined = (dense_score * 0.82 + lexical * 0.18) if lexical > 0 else dense_score
                    if max(dense_score, combined) < similarity_threshold:
                        continue
                    candidates.append((combined, chunk_meta))
            else:
                if self.vectors.shape[0] == len(self.chunks_metadata):
                    scores = np.dot(self.vectors, q_vec.T).flatten()
                    top_indices = np.argsort(-scores)
                    for idx in top_indices:
                        dense_score = float(scores[idx])
                        chunk_meta = self.chunks_metadata[idx]
                        meta = chunk_meta.get("metadata", {})
                        if not self._matches_filters(meta, role_filter, tech_filter, owner_id):
                            continue

                        lexical = self._lexical_overlap_score(query_text, chunk_meta["text"], chunk_meta["document_title"])
                        combined = (dense_score * 0.82 + lexical * 0.18) if lexical > 0 else dense_score
                        if max(dense_score, combined) < similarity_threshold:
                            continue
                        candidates.append((combined, chunk_meta))

            candidates.sort(key=lambda item: item[0], reverse=True)
            return [
                SearchResultItem(
                    chunk_id=cm["chunk_id"],
                    document_id=cm["document_id"],
                    document_title=cm["document_title"],
                    chunk_index=cm["chunk_index"],
                    text=cm["text"],
                    score=round(float(sc), 4),
                    metadata=cm.get("metadata", {})
                )
                for sc, cm in candidates[:top_k]
            ]

    def delete_document(self, document_id: str, owner_id: Optional[str] = None, admin_override: bool = False) -> bool:
        """
        Thread-safe removal of a document and its chunks, cleanly rebuilding vectors and FAISS index.
        """
        with self._lock:
            doc_entry = self.documents_registry.get(document_id)
            if not doc_entry:
                return False

            meta = doc_entry.get("metadata", {})
            doc_scope = meta.get("scope", "global")
            if not admin_override:
                if doc_scope == "private" and (not owner_id or meta.get("owner_id") != owner_id):
                    raise PermissionError("Cannot delete another user's private document without matching owner credentials.")
                if owner_id:
                    if doc_scope == "global" or meta.get("owner_id") != owner_id:
                        raise PermissionError("Cannot delete a shared curriculum guide or another user's private document.")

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

    def list_documents(self, owner_id: Optional[str] = None, include_private: bool = False) -> List[Dict[str, Any]]:
        """Returns indexed documents filtered for visibility (global curriculum + caller private docs, or all when include_private=True for internal admin)."""
        with self._lock:
            docs = list(self.documents_registry.values())
            if include_private:
                return docs
            return [
                d for d in docs
                if d.get("metadata", {}).get("scope", "global") != "private"
                or (owner_id is not None and d.get("metadata", {}).get("owner_id") == owner_id)
            ]

    def rebuild_vectors(self, embeddings: np.ndarray, vector_space_mode: Optional[str] = None) -> None:
        """Replaces stored vectors and rebuilds FAISS index after re-embedding."""
        with self._lock:
            if embeddings.shape[0] != len(self.chunks_metadata):
                raise ValueError("Embeddings count must match chunks_metadata count.")
            norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
            norms[norms == 0] = 1.0
            self.vectors = (embeddings / norms).astype(np.float32)
            if vector_space_mode:
                self.vector_space_mode = vector_space_mode
            if FAISS_AVAILABLE:
                import faiss
                self.faiss_index = faiss.IndexFlatIP(self.dimension)
                if self.vectors.shape[0] > 0:
                    self.faiss_index.add(self.vectors)
            self.save()

    def get_stats(self) -> Dict[str, Any]:
        """Returns vector database status and statistics."""
        with self._lock:
            return {
                "total_documents": len(self.documents_registry),
                "total_chunks": len(self.chunks_metadata),
                "dimension": self.dimension,
                "faiss_available": FAISS_AVAILABLE,
                "faiss_vectors": self.faiss_index.ntotal if (FAISS_AVAILABLE and self.faiss_index) else int(self.vectors.shape[0])
            }
