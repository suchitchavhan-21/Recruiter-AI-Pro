import re
from typing import List, Dict, Any
import uuid
from app.models.schemas import DocumentChunk

class TextChunker:
    """
    Semantic and recursive sliding-window text chunker.
    Splits long documents into overlapping passages while prioritizing paragraph and sentence boundaries.
    """
    def __init__(self, default_chunk_size: int = 500, default_chunk_overlap: int = 100):
        self.default_chunk_size = default_chunk_size
        self.default_chunk_overlap = default_chunk_overlap

    def clean_text(self, text: str) -> str:
        """Sanitizes whitespace, carriage returns, and control characters."""
        if not text:
            return ""
        # Normalize newlines
        cleaned = text.replace("\r\n", "\n").replace("\r", "\n")
        # Collapse multiple blank lines to double newline
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        # Collapse excessive inline spaces/tabs
        cleaned = re.sub(r"[ \t]+", " ", cleaned)
        return cleaned.strip()

    def split_into_paragraphs(self, text: str) -> List[str]:
        """Splits on double newlines or markdown headings."""
        paras = re.split(r"\n\s*\n+", text)
        return [p.strip() for p in paras if p.strip()]

    def split_into_sentences(self, text: str) -> List[str]:
        """Splits text on sentence boundaries."""
        sentences = re.split(r"(?<=[.!?])\s+", text)
        return [s.strip() for s in sentences if s.strip()]

    def chunk_document(
        self,
        document_id: str,
        document_title: str,
        content: str,
        metadata: Dict[str, Any] = None,
        chunk_size: int = None,
        chunk_overlap: int = None
    ) -> List[DocumentChunk]:
        """
        Takes raw document content and returns clean, structured DocumentChunk objects with overlap.
        """
        size = chunk_size or self.default_chunk_size
        overlap = chunk_overlap or self.default_chunk_overlap
        meta = metadata or {}

        clean_content = self.clean_text(content)
        if not clean_content:
            return []

        # If document is already smaller than or equal to chunk_size
        if len(clean_content) <= size:
            return [
                DocumentChunk(
                    chunk_id=f"{document_id}_c0",
                    document_id=document_id,
                    document_title=document_title,
                    chunk_index=0,
                    total_chunks=1,
                    text=clean_content,
                    metadata=meta
                )
            ]

        paragraphs = self.split_into_paragraphs(clean_content)
        chunks_text: List[str] = []
        current_chunk: List[str] = []
        current_len = 0
        active_heading = ""

        heading_re = re.compile(r"^(#{1,3}\s+.+)$")

        for para in paragraphs:
            first_line = para.splitlines()[0].strip() if para.splitlines() else ""
            if heading_re.match(first_line):
                active_heading = first_line
            para_len = len(para)
            if para_len > size:
                # Paragraph itself is too large, split by sentences
                sentences = self.split_into_sentences(para)
                for sent in sentences:
                    sent_len = len(sent)
                    if current_len + sent_len + 1 > size and current_chunk:
                        chunk_str = " ".join(current_chunk)
                        if active_heading and not chunk_str.startswith("#"):
                            chunk_str = f"{active_heading}\n\n{chunk_str}"
                        chunks_text.append(chunk_str)
                        overlap_budget = overlap
                        retained: List[str] = []
                        for item in reversed(current_chunk):
                            if overlap_budget > 0:
                                retained.insert(0, item)
                                overlap_budget -= len(item)
                            else:
                                break
                        current_chunk = retained + [sent]
                        current_len = sum(len(x) + 1 for x in current_chunk)
                    else:
                        current_chunk.append(sent)
                        current_len += sent_len + 1
            else:
                if current_len + para_len + 2 > size and current_chunk:
                    chunk_str = "\n\n".join(current_chunk)
                    if active_heading and not chunk_str.startswith("#"):
                        chunk_str = f"{active_heading}\n\n{chunk_str}"
                    chunks_text.append(chunk_str)

                    overlap_budget = overlap
                    retained: List[str] = []
                    for item in reversed(current_chunk):
                        if overlap_budget > 0:
                            retained.insert(0, item)
                            overlap_budget -= len(item)
                        else:
                            break
                    current_chunk = retained + [para]
                    current_len = sum(len(x) + 2 for x in current_chunk)
                else:
                    current_chunk.append(para)
                    current_len += para_len + 2

        if current_chunk:
            tail = "\n\n".join(current_chunk).strip()
            if active_heading and not tail.startswith("#") and chunks_text:
                tail = f"{active_heading}\n\n{tail}"
            chunks_text.append(tail)

        # Ensure no empty chunks
        valid_chunks_text = [c.strip() for c in chunks_text if c.strip()]
        total_count = len(valid_chunks_text)

        result: List[DocumentChunk] = []
        for idx, text_block in enumerate(valid_chunks_text):
            result.append(
                DocumentChunk(
                    chunk_id=f"{document_id}_c{idx}",
                    document_id=document_id,
                    document_title=document_title,
                    chunk_index=idx,
                    total_chunks=total_count,
                    text=text_block,
                    metadata=meta
                )
            )

        return result
