import pytest
from app.prompts.rag import build_rag_interview_prompt

def test_rag_prompt_construction():
    prompt = build_rag_interview_prompt(
        job_description="Looking for a Staff React Engineer with Next.js and SSR expertise.",
        role="Staff React Engineer",
        company_name="Vercel",
        interviewer_count=2,
        retrieved_chunks=[
            {"document_title": "React Performance Benchmarks", "text": "Focus on Core Web Vitals and SSR hydration."}
        ]
    )
    assert "[SYSTEM INSTRUCTIONS]" in prompt
    assert "[JOB REQUIREMENTS]" in prompt
    assert "[RETRIEVED CONTEXT (FROM RECRUITER AI KNOWLEDGE BASE)]" in prompt
    assert "React Performance Benchmarks" in prompt
    assert "Sarah Jenkins" in prompt
    assert "David Chen" in prompt
