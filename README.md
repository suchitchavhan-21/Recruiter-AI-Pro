# Recruiter AI Pro

[![CI Build, Security & Test Suite](https://github.com/suchitchavhan-21/Recruiter-AI-Pro/actions/workflows/node.yml/badge.svg)](https://github.com/suchitchavhan-21/Recruiter-AI-Pro/actions/workflows/node.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node.js 22](https://img.shields.io/badge/Node.js-22%2B-339933)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)
![React 19](https://img.shields.io/badge/React-19-61DAFB)

An AI-powered mock interview simulator, synonym-aware ATS resume scanner, STAR story workbook, personal application tracker, hybrid FAISS/SQLite RAG knowledge hub, and role-gated platform administration console powered by Google Gemini APIs.

Designed with the unified **Neural Obsidian** dark interface (`#040711` canvas, translucent glass panels, `#3B82F6` sapphire and `#DFB95B` champagne accents) across candidate, boardroom, and administrator workflows.

---

## Architecture Overview

```text
React 19 SPA (TypeScript + Tailwind CSS v4 + Vite 6 + Neural Obsidian UI)
   │  HttpOnly JWT Cookies + Double-Submit CSRF + Single-Use Live Voice Tokens
   ▼
Express API Server (Node.js 22 native node:sqlite WAL + @google/genai)
   ├── Auth, Session & 8-Digit Email OTP Recovery (Gmail OAuth2 REST / Gmail TLS / Resend HTTP)
   ├── Two-Way AI Interview Engine (AudioWorklet 16kHz PCM + AnalyserNode telemetry + Panel Rubric)
   ├── Deterministic + LLM ATS Resume Parser (Magic-byte file checks + JD alias matching)
   ├── 13-Section RBAC Admin Console (Audit Log Blob export, MFA step-up, AI routing, health checks)
   ├── Standalone SQLite RAG Fallback (rag_documents & rag_chunks with owner_id + global scope)
   └── Optional Python FastAPI RAG Microservice (X-Internal-Service-Key + FAISS dense/lexical hybrid)
```

### Persistence & Scaling Design

* **Single-Node Default Persistence**: Built-in `node:sqlite` (WAL mode + `PRAGMA foreign_keys = ON`) for zero-setup single-container deployments.
* **Vector Knowledge Base**: Python `ai-service` stores FAISS vectors + metadata (`./ai-service/data` or named Docker volume `/app/data`), isolated by `owner_id` and `scope` (`global` curated corpus vs `private` candidate uploads).
* **Horizontal Scale-Out Path**: See [docs/POSTGRES_MIGRATION.md](docs/POSTGRES_MIGRATION.md) for migrating SQLite tables, sessions, and OTP state to PostgreSQL + Redis across multi-replica deployments.

---

## Core Capabilities

* **Interactive Boardroom & Gemini Live Voice**: Generates 5 tailored technical/behavioral questions (`POST /api/analyze-jd`) with saved-resume tailoring and RAG grounding; supports 1–3 AI panelists (`Aoede` / `Charon` / `Puck`), real `AudioWorkletNode` + `AnalyserNode` mic/voice RMS levels, interactive SVG Whiteboard & Code Pad (`PresentationModal`), live STAR worksheet insertion, and ephemeral Gemini Live tokens (`POST /api/interviews/live-token`) with Web Speech/typed fallback.
* **Calibrated Rubric & Evaluation**: Scores responses deterministically via arithmetic mean across answered rubric prompts (`POST /api/evaluate-interview`), reviews whiteboard/code attachments alongside transcripts, caps blank/skipped answers, and fails closed (`503 AI_SERVICE_UNAVAILABLE`) when Gemini is unconfigured.
* **Magic-Byte Validated ATS Resume Scanner**: Validates `%PDF-`, ZIP DOCX (`PK\x03\x04`), OLE2 `.doc`, and plain text files server-side with sanitized filenames; merges deterministic metrics (`extractDeterministicATSMetrics`) with Gemini bullet rewrites and JD gap fixes (`POST /api/resumes/scan`).
* **Analytics & Application Tracker**: Aggregates real interview scores, domain track averages (`"Not assessed"` when zero samples exist), study streak telemetry, practice role presets, and manual application stage tracking (`Submitted` -> `Screening` -> `Interview Scheduled` -> `Offered` -> `Closed`).
* **Email OTP Password Recovery**: Issues 8-digit CSPRNG codes hashed with keyed HMAC (`OTP_HMAC_SECRET`), enforcing 8-minute TTL, 5 verification attempts, 60-second resend cooldown, automatic invalidation on delivery failure, and single-use reset grants via **Google Gmail OAuth2 HTTP API**, Gmail App Password TLS, or Resend HTTP API.
* **Platform Administration Console**: 13-section role-gated admin console featuring user/admin lifecycle governance, role-escalation guards, CSV/JSON Blob audit export, RAG corpus management, active AI model routing (`default_ai_model`), live SQLite + email provider health telemetry, and toggleable maintenance mode.

---

## Security Controls

* **Cookie-First Auth & Session Integrity**: Zero JWTs stored in `localStorage`. Access & refresh cookies use `HttpOnly` + `SameSite=Lax` + HTTPS-aware `Secure`, preserve `authTime`/`mfaVerified` across refresh rotation, and respect server-side `token_version` revocation.
* **Prompt-Injection & AI Quota Defenses**: Isolates user inputs using `systemInstruction` boundaries and `<untrusted_*>` delimiters, validates structured model outputs with Zod schemas, enforces per-user daily AI quotas (`AI_DAILY_USER_LIMIT`), and applies auth/API rate limits.
* **Third-Party Processing Notice**: Resumes, job descriptions, and interview transcripts sent to AI routes are transmitted to Google Gemini APIs when live AI evaluation is enabled. See [SECURITY.md](SECURITY.md) for disclosure guidelines.

---

## Local Setup & Quickstart

### 1. Configure Environment

```bash
cp .env.example .env
```

Set at minimum:
* `GEMINI_API_KEY` — Enables Gemini JD analysis, live interviews, evaluation, and resume rewrites.
* **Email OTP Delivery** *(pick one)*:
  * **Google Gmail REST API (Recommended for production/Cloud Run)**: `EMAIL_PROVIDER=gmail_api`, `EMAIL_FROM`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`
  * **Google Gmail App Password**: `EMAIL_PROVIDER=gmail`, `EMAIL_FROM`, `GMAIL_APP_PASSWORD`
  * **Resend HTTP API**: `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM`

### 2. Development Mode

```bash
npm install
npm run dev
# Express API + Vite frontend middleware on http://localhost:3000
```

### 3. Production Build & Docker Compose

```bash
# Single Node server + Python FastAPI RAG microservice
docker compose up --build
```

Or build and run Node directly (set strong `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `NODE_ENV=production`):

```bash
npm run build
npm run start
```

---

## Automated Verification Suites

```bash
npm run lint                 # Strict TypeScript check (tsc --noEmit)
npm test                     # Server API, RBAC security, router, AI eval & React UI tests
npm run build                # Vite client chunks + bundled Express dist/server.cjs
npm run test:e2e             # Headless Chromium CDP end-to-end tests
npm audit --omit=dev         # Production dependency audit

# Python RAG microservice suite (from ai-service/)
cd ai-service
python -m unittest tests/test_rag_unittest.py -v
PYTHONPATH=. pytest tests -p no:cacheprovider -v
```

---

## Repository Docs & Policies

* [LICENSE](LICENSE) — MIT License
* [SECURITY.md](SECURITY.md) — Security policy & disclosure process
* [CONTRIBUTING.md](CONTRIBUTING.md) — Contribution & PR workflow
* [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Community standards
* [docs/POSTGRES_MIGRATION.md](docs/POSTGRES_MIGRATION.md) — Multi-replica PostgreSQL migration plan
