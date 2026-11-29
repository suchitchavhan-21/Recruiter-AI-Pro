import json
import os
import shutil
import sys
import tempfile
import unittest
import numpy as np

AI_SERVICE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if AI_SERVICE_ROOT not in sys.path:
    sys.path.insert(0, AI_SERVICE_ROOT)

from app.rag.chunking import TextChunker
from app.rag.vector_store import VectorStore
from app.rag.pipeline import RAGPipeline, RAGServiceUnavailableError
from app.embeddings.generator import EmbeddingGenerator
from app.models.schemas import DocumentChunk, RAGInterviewRequest


class RAGPersistenceAndSearchTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="recruiter_rag_test_")
        self.store = VectorStore(
            dimension=768,
            index_path=os.path.join(self.temp_dir, "faiss_index.bin"),
            metadata_path=os.path.join(self.temp_dir, "chunks_metadata.json"),
            documents_path=os.path.join(self.temp_dir, "documents.json"),
            vectors_path=os.path.join(self.temp_dir, "vectors.npy")
        )

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_vector_store_delete_preserves_other_docs_and_persists_across_reload(self):
        c1 = DocumentChunk(
            chunk_id="d1_c0",
            document_id="doc-1",
            document_title="Legacy Doc",
            chunk_index=0,
            total_chunks=1,
            text="Temporary runbook about legacy deployment.",
            metadata={"role": "Junior", "technology": "Jenkins"}
        )
        c2 = DocumentChunk(
            chunk_id="d2_c0",
            document_id="doc-2",
            document_title="Distributed Consensus Guide",
            chunk_index=0,
            total_chunks=1,
            text="Raft consensus leader election and multi-region quorum design.",
            metadata={"role": "Staff Engineer", "technology": "Raft, Distributed Systems"}
        )

        v1 = np.ones((1, 768), dtype=np.float32)
        v2 = np.zeros((1, 768), dtype=np.float32)
        v2[0, :64] = 1.0

        self.store.add_chunks("doc-1", "Legacy Doc", [c1], v1, {"role": "Junior", "technology": "Jenkins"})
        self.store.add_chunks("doc-2", "Distributed Consensus Guide", [c2], v2, {"role": "Staff Engineer", "technology": "Raft"})

        self.assertEqual(self.store.get_stats()["total_documents"], 2)
        self.assertTrue(self.store.delete_document("doc-1"))
        self.assertEqual(self.store.get_stats()["total_documents"], 1)
        self.assertEqual(self.store.get_stats()["total_chunks"], 1)

        # Surviving doc still returns on search and respects role/tech filters
        matched = self.store.search(query_vector=v2[0], top_k=3, role_filter="Staff", tech_filter="Raft")
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].document_id, "doc-2")

        # Mismatched filter excludes result cleanly
        excluded = self.store.search(query_vector=v2[0], top_k=3, tech_filter="React")
        self.assertEqual(len(excluded), 0)

        # Re-open from disk (verifies vectors.npy persistence in numpy or FAISS mode)
        reloaded = VectorStore(
            dimension=768,
            index_path=self.store.index_path,
            metadata_path=self.store.metadata_path,
            documents_path=self.store.documents_path,
            vectors_path=self.store.vectors_path
        )
        self.assertEqual(reloaded.get_stats()["total_chunks"], 1)
        reloaded_hits = reloaded.search(query_vector=v2[0], top_k=2)
        self.assertEqual(len(reloaded_hits), 1)
        self.assertEqual(reloaded_hits[0].document_id, "doc-2")

    def test_pipeline_no_fabricated_questions_when_gemini_missing(self):
        pipeline = RAGPipeline(vector_store=self.store, embedder=EmbeddingGenerator(api_key=""))
        pipeline._gemini_client = None

        req = RAGInterviewRequest(
            job_description="Staff Engineer distributed systems role with Kafka and Redis",
            role="Staff Engineer",
            company_name="Stripe"
        )
        with self.assertRaises(RAGServiceUnavailableError):
            pipeline.generate_rag_interview(req)

        # Verify retrieval + mock Gemini works end-to-end
        class FakeResp:
            text = json.dumps({
                "difficulty": "Staff",
                "skills": ["Kafka", "Redis"],
                "companyTrends": "Idempotent financial ledger correctness.",
                "questions": [
                    {
                        "id": i + 1,
                        "text": f"Question {i + 1}",
                        "type": "technical",
                        "expectedFocus": "Scalability",
                        "topic": "Systems",
                        "grounded_source": "System Design & Distributed Scalability Guidelines"
                    }
                    for i in range(5)
                ]
            })

        class FakeModels:
            @staticmethod
            def generate_content(**kwargs):
                return FakeResp()

        class FakeClient:
            models = FakeModels()

        pipeline._gemini_client = FakeClient()
        res = pipeline.generate_rag_interview(req)
        self.assertEqual(res.difficulty, "Staff")
        self.assertEqual(len(res.questions), 5)
        self.assertTrue(res.retrieval_metadata["rag_grounded"])

    def test_text_chunker_splits_long_text_with_overlap(self):
        chunker = TextChunker(default_chunk_size=120, default_chunk_overlap=30)
        long_text = "\n\n".join(
            f"Paragraph {i}: Distributed systems require careful idempotency, rate limiting, and monitoring."
            for i in range(6)
        )
        chunks = chunker.chunk_document("doc-x", "Long Doc", long_text)
        self.assertGreater(len(chunks), 1)
        self.assertEqual(chunks[0].total_chunks, len(chunks))

    def test_expanded_curriculum_seed_covers_multiple_domains(self):
        pipeline = RAGPipeline(vector_store=self.store, embedder=EmbeddingGenerator(api_key=""))
        docs = pipeline.vector_store.list_documents()
        self.assertGreaterEqual(len(docs), 20)

        sec_hits = pipeline.search(query="JWT double-submit CSRF OWASP CSP security", top_k=3, role_filter="Security")
        self.assertGreaterEqual(len(sec_hits.results), 1)

        k8s_hits = pipeline.search(query="Kubernetes liveness probes autoscaler canary", top_k=3, tech_filter="Kubernetes")
        self.assertGreaterEqual(len(k8s_hits.results), 1)


if __name__ == "__main__":
    unittest.main()
