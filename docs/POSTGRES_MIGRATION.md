# Multi-Replica Scale-Out & PostgreSQL Migration Plan

Recruiter AI Pro currently uses built-in `node:sqlite` (WAL mode + `PRAGMA foreign_keys = ON`) for zero-dependency single-node operation, plus in-memory sliding-window rate limit maps (`src/server/middleware/security.ts`).

When scaling horizontally beyond one container instance (e.g., Cloud Run multi-instance autoscaling `max-instances > 1`), follow this zero-data-loss migration sequence:

## 1. Provision Shared Stateful Backing Services
- **PostgreSQL 16+** (Cloud SQL / RDS) replacing local SQLite disk storage (`DATABASE_PATH`).
- **Redis** replacing in-memory `createRateLimiter` buckets in `src/server/middleware/security.ts` so rate-limit counters and OTP cooldown windows enforce globally across replicas.
- **Persistent Object Storage (GCS / S3)** for optional raw uploaded resume binaries if raw binary archival is enabled in future.

## 2. Schema Translation & Constraints
Preserve all existing constraints, foreign keys (`ON DELETE CASCADE`), and immutability triggers (`admin_audit_logs`):
- `users`: Map `TEXT PRIMARY KEY` -> `UUID` or `TEXT PRIMARY KEY`, `CITEXT` (or `LOWER(email)` unique index) replacing SQLite `COLLATE NOCASE`. Keep `role CHECK(...)`, `account_status CHECK(...)`, and `token_version INTEGER NOT NULL DEFAULT 0`.
- `sessions`: Retain `mfa_verified BOOLEAN`, `auth_time BIGINT`, `rotated_from_session_id`, and `refresh_token_hash`.
- `password_reset_otps` & `password_reset_grants`: Retain `otp_hmac`, `grant_hash` unique constraint, `attempt_count`, `consumed_at`, and `invalidated_at`.
- `admin_audit_logs`: Replicate SQLite append-only immutability triggers via PostgreSQL `BEFORE UPDATE OR DELETE` trigger raising `EXCEPTION 'admin_audit_logs is append-only'`.
- `rag_documents` & `rag_chunks`: Keep `metadata_json JSONB` with GIN index on `metadata_json` or `pgvector` extension (`VECTOR(768)`) to unify vector storage cleanly inside PostgreSQL.

## 3. Data Export & Atomic Import
1. Enable `maintenance_mode = true` via Admin Console Platform Settings (`POST /api/admin/settings` / `PATCH /api/admin/settings`).
2. Run a transactional SQLite read snapshot (`sqlite3 recruiter_ai.db ".backup snapshot.db"`).
3. Stream rows in dependency order (`roles` -> `permissions` -> `role_permissions` -> `users` -> `user_roles` -> `user_mfa` -> `sessions` -> `admin_invitations` -> `platform_settings` -> `password_reset_otps` -> `password_reset_grants` -> `activities` -> `interviews` -> `resumes` -> `applications` -> `star_stories` -> `ai_usage_logs` -> `rag_documents` -> `rag_chunks` -> `admin_audit_logs`) using `pg` parameterized inserts (`ON CONFLICT DO NOTHING`) inside a single migration script.
4. Verify per-table row counts (`COUNT(*)`) and `admin_audit_logs` tail checksum match before cutting traffic over.

## 4. Rollback Plan
- Keep the read-only pre-cutover `snapshot.db` backup intact for 30 days.
- Toggle `DATABASE_URL` off / restore single-instance `DATABASE_PATH=/app/data/recruiter_ai.db` revision via Cloud Run traffic splitting if any Post-Cutover regression surfaces.
