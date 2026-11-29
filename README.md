# Recruiter AI Pro

An interactive mock interview coach, deterministic + AI-assisted ATS resume analyzer, STAR story workbook, personal job application tracker, and optional retrieval-augmented (FAISS + lexical hybrid) knowledge service powered by Google Gemini APIs.

---

## Architecture Overview

```
React 19 SPA (TypeScript + Tailwind CSS v4 + Vite)
   │  REST over HTTPS / HttpOnly JWT cookies + CSRF double-submit header
   ▼
Express API Server (Node.js 22 native node:sqlite WAL + @google/genai)
   ├── Core Auth & Workspace APIs (sessions, STAR stories, resumes, application CRM)
   ├── AI Orchestration & Quota Guard (per-user daily ai_usage_logs cap + rate limiting)
   ├── Deterministic ATS Parser (contact links, bullets, quantified metrics, role keywords)
   └── Optional Python FastAPI RAG Service (X-Internal-Service-Key auth + FAISS hybrid search)
```

### Storage & Scaling Design
* **Single-Node Default Persistence**: Built-in `node:sqlite` (SQLite WAL mode with foreign keys enabled) for zero-setup deployment of single-container instances.
* **Vector Knowledge Base**: Python `ai-service` stores FAISS vectors + document metadata on disk (`./ai-service/data` locally or named Docker volume `/app/data`), isolated by `owner_id` and `scope` (`global` read-only seed vs `private` user uploads).
* **Multi-Replica Scale-Out Note**: When scaling beyond a single Node instance or high concurrent traffic, replace `node:sqlite` and in-memory rate limit maps with PostgreSQL and Redis.

---

## Key Capabilities & Design Boundaries

* **Interview Simulator & Live Follow-Up Probing**: Generates 5 structured technical/behavioral questions (`POST /api/analyze-jd`), supports 1–3 configurable AI panelists, tracks local transcript word count & WPM (without computer-vision webcam tracking), and supports on-demand follow-up probing (`POST /api/follow-up-question`).
* **Calibrated Evaluation Rubric**: Computes overall interview score deterministically as the arithmetic mean of rubric-scored answers (`POST /api/evaluate-interview`), caps skipped responses cleanly, and avoids synthetic fallback scores when Gemini is unavailable (returns HTTP `503 AI_SERVICE_UNAVAILABLE`).
* **ATS Resume Scanner**: Combines deterministic parser telemetry (`extractDeterministicATSMetrics` for word count, quantified bullets, contact signals, and role keywords) with Gemini bullet rewrites and grammar fixes (`POST /api/resumes/scan`). Plain-text export produces the AI-rewritten text when available.
* **Analytics Dashboard**: Aggregates persisted interview scores, assessed question-type averages (displaying `"Not assessed"` when zero samples exist for a competency track), and saved resume ATS results.
* **Personal Role Templates & Manual Application Tracker**: Lets candidates launch mock interviews from curated role descriptions and manually log/update external application stages (`Submitted` → `Screening` → `Interview Scheduled` → `Offered` → `Closed`) in SQLite. No external ATS/LinkedIn auto-apply integration is claimed.
* **RAG Knowledge Hub (`ai-service`)**: Chunks Markdown/text/PDF/DOCX uploads while propagating section headings, ranks candidates via hybrid `0.82 * dense_cosine + 0.18 * lexical_overlap` scoring, and fails closed (`503`) if Gemini embeddings fail while active.

---

## Security & Privacy Controls

* **Fail-Fast Production Secrets**: Requires `JWT_SECRET` (>=16 chars), `JWT_REFRESH_SECRET` (>=16 chars), and `AI_SERVICE_SECRET` when `NODE_ENV=production`.
* **Session & Token Revocation**: Access tokens encode `sid` and `tokenVersion`; logout revokes the active session immediately (`SESSION_REVOKED`), and password resets, profile password changes, and admin status deactivation increment `tokenVersion` (`TOKEN_REVOKED`).
* **CSRF, Headers & Host Protection**: Enforces double-submit CSRF validation for cookie-authenticated writes, explicit CSP (`img-src 'self' data: https://lh3.googleusercontent.com https://avatars.githubusercontent.com`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, dynamic HTTPS-aware cookie flags, `trust proxy`-safe client IP resolution, and `APP_URL`-anchored email links immune to `Host` / `X-Forwarded-Host` spoofing.
* **Prompt-Injection Defenses & AI Quotas**: Separates system instructions from `<untrusted_*>`-delimited user inputs (`systemInstruction`), validates structured JSON responses with schemas, and enforces per-user daily AI call limits (`AI_DAILY_USER_LIMIT`).
* **Third-Party AI Data Notice**: Job descriptions, resume contents, and interview transcripts sent to AI routes are transmitted to Google Gemini APIs for evaluation.

---

## Local Setup & Verification

### 1. Environment Configuration
Copy `.env.example` to `.env` and set at minimum `GEMINI_API_KEY` for live AI generation:
```bash
cp .env.example .env
```

### 2. Development Mode
```bash
npm install
npm run dev
# Opens Express + Vite middleware at http://localhost:3000
```

### 3. Production Build & Docker Compose
```bash
# Single Node container + FastAPI RAG service
docker compose up --build
```
Or build and run Node directly (requires `NODE_ENV=production`, `JWT_SECRET`, `JWT_REFRESH_SECRET`):
```bash
npm run build
npm run start
```

### 4. Automated Verification Suites
```bash
# Strict TypeScript compilation check
npm run lint

# Full Node suite: backend API/security integration, router, offline AI eval harness, React DOM tests
npm test

# Individual suites
npm run eval:ai
npm run test:ui

# Production dependency vulnerability audit
npm audit --omit=dev

# Python RAG service tests (from ai-service/)
cd ai-service && pytest tests -p no:cacheprovider -v
```
