import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { DatabaseSync } from "node:sqlite";
import { ENV } from "../config/env";
import { DatabaseState } from "./schema";
import {
  ALL_USER_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  ROLE_METADATA,
  normalizeStoredRole
} from "../security/rbac";

const LEGACY_ROOT_JSON = path.join(process.cwd(), "local_database.json");

let dbInstance: DatabaseSync | null = null;
let activeDbPath: string | null = null;

function generateFallbackUUID(): string {
  return crypto.randomUUID ? crypto.randomUUID() : "id-" + crypto.randomBytes(16).toString("hex");
}

function hashLegacyToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function normalizeLegacyJson(rawData: any): DatabaseState {
  const state: DatabaseState = {
    users: [],
    sessions: [],
    activities: [],
    interviews: [],
    resumes: [],
    applications: [],
    starStories: [],
    auditLogs: []
  };

  if (Array.isArray(rawData?.users)) {
    state.users = rawData.users.map((u: any) => ({
      id: u.id || generateFallbackUUID(),
      fullName: u.fullName || "Candidate",
      email: (u.email || "").toLowerCase().trim(),
      phoneNumber: u.phoneNumber || "",
      passwordHash: u.passwordHash || "",
      profilePhoto: u.profilePhoto || "/assets/avatar-candidate.svg",
      role: normalizeStoredRole(u.role),
      provider: u.provider || "local",
      emailVerified: u.emailVerified ?? true,
      verificationToken: u.verificationToken ? hashLegacyToken(String(u.verificationToken)) : undefined,
      resetPasswordToken: u.resetPasswordToken ? hashLegacyToken(String(u.resetPasswordToken)) : undefined,
      resetPasswordExpires: u.resetPasswordExpires,
      lastLogin: u.lastLogin,
      accountStatus: u.accountStatus || "active",
      createdAt: u.createdAt || new Date().toISOString(),
      updatedAt: u.updatedAt || new Date().toISOString()
    }));
  }

  if (Array.isArray(rawData?.sessions)) {
    state.sessions = rawData.sessions.map((s: any) => ({
      id: s.id || generateFallbackUUID(),
      userId: s.userId,
      device: s.device || "Desktop",
      browser: s.browser || "Chrome",
      operatingSystem: s.operatingSystem || "macOS",
      ipAddress: s.ipAddress || "127.0.0.1",
      country: s.country || "US",
      loginTime: s.loginTime || new Date().toISOString(),
      logoutTime: s.logoutTime,
      refreshTokenHash: s.refreshToken ? hashLegacyToken(s.refreshToken) : (s.refreshTokenHash || ""),
      isActive: s.isActive ?? true,
      expiresAt: s.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    }));
  }

  if (Array.isArray(rawData?.activities)) {
    state.activities = rawData.activities;
  }

  if (Array.isArray(rawData?.interviews)) {
    state.interviews = rawData.interviews.map((i: any) => ({
      id: i.id || generateFallbackUUID(),
      userId: i.userId,
      company: i.company || "General Tech",
      role: i.role || "Software Engineer",
      difficulty: i.difficulty || "Senior",
      interviewerCount: i.interviewerCount || 1,
      persona: i.persona || "mentor",
      state: i.state || "COMPLETED",
      score: typeof i.score === "number" ? i.score : 85,
      timeTaken: i.timeTaken || "15m",
      questions: Array.isArray(i.questions) ? i.questions : (Array.isArray(i.questionsAsked) ? i.questionsAsked : []),
      answers: Array.isArray(i.answers) ? i.answers : [],
      evaluation: i.evaluation || i.feedback || { overallRating: "Strong Hire", overallFeedback: "Good session.", strengths: [], improvements: [] },
      createdAt: i.createdAt || new Date().toISOString(),
      updatedAt: i.updatedAt || new Date().toISOString()
    }));
  }

  if (Array.isArray(rawData?.resumes)) {
    state.resumes = rawData.resumes.map((r: any) => ({
      id: r.id || generateFallbackUUID(),
      userId: r.userId,
      resumeName: r.resumeName || "Resume.pdf",
      fileSize: r.fileSize || 102400,
      fileMimeType: r.fileMimeType || "application/pdf",
      atsScore: r.atsScore ?? 0,
      matchScore: r.matchScore,
      targetRole: r.targetRole,
      parsedContent: r.parsedContent,
      analysis: r.analysis,
      suggestions: r.suggestions,
      fileUrl: r.fileUrl,
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.updatedAt || new Date().toISOString()
    }));
  }

  if (Array.isArray(rawData?.applications)) {
    state.applications = rawData.applications.map((a: any) => ({
      id: a.id || generateFallbackUUID(),
      userId: a.userId,
      company: a.company,
      role: a.role,
      roleCategory: a.roleCategory || "Engineering",
      applicantName: a.applicantName || "Candidate",
      applicantEmail: a.applicantEmail || "candidate@example.com",
      status: a.status || "Screening",
      coverLetter: a.coverLetter,
      matchScore: a.matchScore,
      notes: a.notes,
      interviewDate: a.interviewDate,
      appliedAt: a.appliedAt || new Date().toISOString(),
      updatedAt: a.updatedAt || new Date().toISOString()
    }));
  }

  if (Array.isArray(rawData?.starStories)) {
    state.starStories = rawData.starStories;
  }

  if (Array.isArray(rawData?.auditLogs)) {
    state.auditLogs = rawData.auditLogs.map((l: any) => ({
      id: l.id || generateFallbackUUID(),
      actorId: l.actorId || l.adminUserId || "system",
      actorEmail: l.actorEmail || l.adminEmail || "",
      actorRole: l.actorRole || "platform_admin",
      action: l.action || "LEGACY_EVENT",
      targetType: l.targetType || "user",
      targetId: l.targetId ?? l.targetUserId ?? undefined,
      result: l.result || "SUCCESS",
      reason: l.reason,
      requestId: l.requestId || "",
      ipAddress: l.ipAddress || "unknown",
      details: l.details || "",
      timestamp: l.timestamp || new Date().toISOString()
    }));
  }

  return state;
}

const ROLE_CHECK_SQL =
  "role IN ('candidate', 'support_admin', 'ai_ops_admin', 'security_auditor', 'platform_admin', 'super_admin')";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone_number TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  profile_photo TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(${ROLE_CHECK_SQL}) DEFAULT 'candidate',
  provider TEXT NOT NULL DEFAULT 'local',
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  verification_token_expires TEXT,
  reset_password_token TEXT,
  reset_password_expires TEXT,
  last_login TEXT,
  account_status TEXT NOT NULL CHECK(account_status IN ('active', 'inactive', 'blocked')) DEFAULT 'active',
  token_version INTEGER NOT NULL DEFAULT 0,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  password_reset_required INTEGER NOT NULL DEFAULT 0,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_password_token);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device TEXT NOT NULL,
  browser TEXT NOT NULL,
  operating_system TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'US',
  login_time TEXT NOT NULL,
  logout_time TEXT,
  refresh_token_hash TEXT NOT NULL,
  rotated_from_session_id TEXT,
  revoke_reason TEXT,
  mfa_verified INTEGER NOT NULL DEFAULT 0,
  auth_time INTEGER NOT NULL DEFAULT 0,
  remember_me INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT NOT NULL,
  last_activity_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(refresh_token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(is_active, expires_at);

CREATE TABLE IF NOT EXISTS password_reset_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  otp_hmac TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  resend_count INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  invalidated_at TEXT,
  request_ip TEXT NOT NULL DEFAULT 'unknown',
  user_agent TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_pwd_otp_email_created ON password_reset_otps(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pwd_otp_user_created ON password_reset_otps(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS password_reset_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_id TEXT NOT NULL REFERENCES password_reset_otps(id) ON DELETE CASCADE,
  grant_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  request_ip TEXT NOT NULL DEFAULT 'unknown'
);

CREATE INDEX IF NOT EXISTS idx_pwd_grant_hash ON password_reset_grants(grant_hash);

CREATE TABLE IF NOT EXISTS roles (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS permissions (
  key TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  description TEXT NOT NULL,
  critical INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_key TEXT NOT NULL REFERENCES roles(key) ON DELETE CASCADE,
  permission_key TEXT NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_key, permission_key)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL REFERENCES roles(key) ON DELETE CASCADE,
  assigned_by TEXT,
  assigned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, role_key)
);

CREATE TABLE IF NOT EXISTS admin_invitations (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  target_role TEXT NOT NULL REFERENCES roles(key),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL,
  invited_by_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'revoked', 'expired')) DEFAULT 'pending',
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  accepted_user_id TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_inv_email ON admin_invitations(email, status);

CREATE TABLE IF NOT EXISTS user_mfa (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_encrypted TEXT NOT NULL,
  recovery_codes_hash_json TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL,
  activity_name TEXT NOT NULL,
  description TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  metadata_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_activities_user_ts ON activities(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_activities_ts ON activities(timestamp DESC);

CREATE TABLE IF NOT EXISTS interviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  interviewer_count INTEGER NOT NULL DEFAULT 1,
  persona TEXT NOT NULL DEFAULT 'mentor',
  state TEXT NOT NULL DEFAULT 'COMPLETED',
  score INTEGER NOT NULL DEFAULT 0,
  time_taken TEXT NOT NULL DEFAULT '15m',
  questions_json TEXT NOT NULL DEFAULT '[]',
  answers_json TEXT NOT NULL DEFAULT '[]',
  evaluation_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_interviews_user_created ON interviews(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS resumes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_name TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  file_mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  original_format TEXT,
  original_extension TEXT,
  original_storage_key TEXT,
  edited_storage_key TEXT,
  ats_score INTEGER NOT NULL DEFAULT 0,
  match_score INTEGER,
  baseline_ats_score INTEGER,
  baseline_match_score INTEGER,
  target_role TEXT,
  parsed_content TEXT,
  editor_html TEXT,
  editor_text TEXT,
  suggestion_states_json TEXT,
  analysis_json TEXT,
  suggestions_json TEXT,
  file_url TEXT,
  last_saved_at TEXT,
  last_export_format TEXT,
  last_exported_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_created ON resumes(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS resume_revisions (
  id TEXT PRIMARY KEY,
  resume_id TEXT NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT 'Manual Save',
  editor_html TEXT NOT NULL,
  editor_text TEXT NOT NULL,
  suggestion_states_json TEXT NOT NULL DEFAULT '{}',
  ats_score INTEGER,
  match_score INTEGER,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resume_revisions_resume_created ON resume_revisions(resume_id, user_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  role_category TEXT NOT NULL DEFAULT 'Engineering',
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  status TEXT NOT NULL,
  cover_letter TEXT,
  match_score INTEGER,
  notes TEXT,
  interview_date TEXT,
  applied_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_applications_user_applied ON applications(user_id, applied_at DESC);

CREATE TABLE IF NOT EXISTS star_stories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  company TEXT NOT NULL,
  situation TEXT NOT NULL,
  task TEXT NOT NULL,
  action TEXT NOT NULL,
  result TEXT NOT NULL,
  expert_story TEXT NOT NULL,
  title TEXT,
  coaching_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_star_stories_user_created ON star_stories(user_id, created_at DESC);

-- Legacy compatible audit_logs kept read-only / migrated to admin_audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  admin_user_id TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_user_id TEXT,
  details TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(timestamp DESC);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT 'anonymous',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'system',
  target_id TEXT,
  result TEXT NOT NULL CHECK(result IN ('SUCCESS', 'DENIED', 'FAILURE')) DEFAULT 'SUCCESS',
  reason TEXT,
  request_id TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT 'unknown',
  details TEXT NOT NULL DEFAULT '',
  metadata_json TEXT,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_ts ON admin_audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor ON admin_audit_logs(actor_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_action ON admin_audit_logs(action, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_result ON admin_audit_logs(result, timestamp DESC);

CREATE TRIGGER IF NOT EXISTS trg_admin_audit_no_update
BEFORE UPDATE ON admin_audit_logs
BEGIN
  SELECT RAISE(ABORT, 'admin_audit_logs is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_admin_audit_no_delete
BEFORE DELETE ON admin_audit_logs
BEGIN
  SELECT RAISE(ABORT, 'admin_audit_logs cannot be deleted');
END;

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  model TEXT NOT NULL,
  estimated_tokens INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_ts ON ai_usage_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_ts ON ai_usage_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS rag_documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  character_count INTEGER NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rag_docs_owner ON rag_documents(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  text_content TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_owner_doc ON rag_chunks(owner_id, document_id);

CREATE TABLE IF NOT EXISTS learning_paths (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  starting_level TEXT NOT NULL CHECK(starting_level IN ('absolute_beginner', 'some_basics', 'intermediate')),
  goal TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  modules_outline_json TEXT NOT NULL DEFAULT '[]',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  current_module_index INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_paths_user ON learning_paths(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS learning_lessons (
  id TEXT PRIMARY KEY,
  path_id TEXT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('locked', 'not_started', 'in_progress', 'mastered')) DEFAULT 'not_started',
  lesson_json TEXT NOT NULL DEFAULT '{}',
  best_score INTEGER NOT NULL DEFAULT 0,
  attempts_count INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(path_id, module_index)
);

CREATE INDEX IF NOT EXISTS idx_learning_lessons_path ON learning_lessons(path_id, module_index);

CREATE TABLE IF NOT EXISTS learning_attempts (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons(id) ON DELETE CASCADE,
  path_id TEXT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt_index INTEGER NOT NULL DEFAULT 0,
  prompt_text TEXT NOT NULL,
  user_answer TEXT NOT NULL,
  ai_feedback_json TEXT NOT NULL DEFAULT '{}',
  score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_attempts_lesson ON learning_attempts(lesson_id, created_at DESC);
`;

function ensureColumnExists(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
  definitionSql: string
): void {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!columns.some((col) => col.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql};`);
  }
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback error if transaction already closed
    }
    throw err;
  }
}

function migrateLegacyUsersRoleConstraint(db: DatabaseSync): void {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;

  if (!tableRow?.sql) return;
  if (tableRow.sql.includes("super_admin")) return;

  db.exec("PRAGMA foreign_keys = OFF;");
  try {
    runInTransaction(db, () => {
      db.exec(`
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          phone_number TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          profile_photo TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL CHECK(${ROLE_CHECK_SQL}) DEFAULT 'candidate',
          provider TEXT NOT NULL DEFAULT 'local',
          email_verified INTEGER NOT NULL DEFAULT 0,
          verification_token TEXT,
          verification_token_expires TEXT,
          reset_password_token TEXT,
          reset_password_expires TEXT,
          last_login TEXT,
          account_status TEXT NOT NULL CHECK(account_status IN ('active', 'inactive', 'blocked')) DEFAULT 'active',
          token_version INTEGER NOT NULL DEFAULT 0,
          failed_login_attempts INTEGER NOT NULL DEFAULT 0,
          locked_until TEXT,
          password_reset_required INTEGER NOT NULL DEFAULT 0,
          mfa_enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      db.exec(`
        INSERT INTO users_new (
          id, full_name, email, phone_number, password_hash, profile_photo,
          role, provider, email_verified, verification_token, verification_token_expires,
          reset_password_token, reset_password_expires, last_login, account_status,
          token_version, failed_login_attempts, locked_until, password_reset_required, mfa_enabled,
          created_at, updated_at
        )
        SELECT
          id, full_name, email, phone_number, password_hash, profile_photo,
          CASE WHEN role = 'admin' THEN 'platform_admin' WHEN role IN ('candidate','support_admin','ai_ops_admin','security_auditor','platform_admin','super_admin') THEN role ELSE 'candidate' END,
          provider, email_verified, verification_token, NULL,
          reset_password_token, reset_password_expires, last_login, account_status,
          COALESCE(token_version, 0), 0, NULL, 0, 0,
          created_at, updated_at
        FROM users;
      `);

      db.exec("DROP TABLE users;");
      db.exec("ALTER TABLE users_new RENAME TO users;");
      db.exec("CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);");
      db.exec("CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);");
      db.exec("CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);");
      db.exec("CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_password_token);");
    });
  } finally {
    db.exec("PRAGMA foreign_keys = ON;");
  }
}

function seedRbacCatalog(db: DatabaseSync): void {
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    const upsertRoleStmt = db.prepare(`
      INSERT INTO roles (key, name, description, rank, is_system)
      VALUES (?, ?, ?, ?, 1)
      ON CONFLICT(key) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        rank = excluded.rank
    `);
    for (const roleKey of ALL_USER_ROLES) {
      const meta = ROLE_METADATA[roleKey];
      upsertRoleStmt.run(roleKey, meta.name, meta.description, meta.rank);
    }

    const upsertPermStmt = db.prepare(`
      INSERT INTO permissions (key, module, description, critical)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        module = excluded.module,
        description = excluded.description,
        critical = excluded.critical
    `);
    for (const perm of PERMISSION_CATALOG) {
      upsertPermStmt.run(perm.key, perm.module, perm.description, perm.critical ? 1 : 0);
    }

    // Seed default permissions only when a role currently has zero mapped rows (allows super_admin customizations to persist)
    const countRolePerms = db.prepare("SELECT COUNT(*) AS count FROM role_permissions WHERE role_key = ?");
    const insertRolePerm = db.prepare("INSERT OR IGNORE INTO role_permissions (role_key, permission_key) VALUES (?, ?)");
    for (const roleKey of ALL_USER_ROLES) {
      const existing = (countRolePerms.get(roleKey) as { count: number }).count;
      if (existing === 0) {
        for (const permKey of DEFAULT_ROLE_PERMISSIONS[roleKey]) {
          insertRolePerm.run(roleKey, permKey);
        }
      }
    }

    // Ensure super_admin always holds every permission
    for (const perm of PERMISSION_CATALOG) {
      insertRolePerm.run("super_admin", perm.key);
    }

    // Backfill user_roles mapping from users.role
    db.exec(`
      INSERT OR IGNORE INTO user_roles (user_id, role_key, assigned_by, assigned_at)
      SELECT id, role, 'system_migration', '${now}' FROM users WHERE role != 'candidate';
    `);

    // Initialize platform_settings defaults
    const superAdminExists = (
      db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'super_admin'").get() as { count: number }
    ).count > 0;

    const defaults: Record<string, unknown> = {
      initial_setup_completed: superAdminExists,
      maintenance_mode: false,
      allow_registration: true,
      require_admin_mfa: ENV.REQUIRE_ADMIN_MFA,
      max_failed_logins: 5,
      lockout_minutes: 15,
      ai_daily_user_limit: ENV.AI_DAILY_USER_LIMIT,
      default_ai_model: "gemini-3.5-flash-lite"
    };

    const insertSetting = db.prepare(`
      INSERT OR IGNORE INTO platform_settings (key, value_json, updated_at, updated_by)
      VALUES (?, ?, ?, 'system')
    `);
    for (const [k, v] of Object.entries(defaults)) {
      insertSetting.run(k, JSON.stringify(v), now);
    }
    if (superAdminExists) {
      db.prepare(
        "UPDATE platform_settings SET value_json = 'true', updated_at = ? WHERE key = 'initial_setup_completed' AND value_json != 'true'"
      ).run(now);
    }
  });
}

function importLegacyJsonIfEmpty(db: DatabaseSync): void {
  const allowImport = ENV.ALLOW_LEGACY_JSON_IMPORT || Boolean(process.env.LEGACY_JSON_PATH);
  if (ENV.NODE_ENV === "production" || !allowImport) {
    return;
  }

  const row = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (row.count > 0) return;

  const candidates = [process.env.LEGACY_JSON_PATH, LEGACY_ROOT_JSON].filter(
    (p): p is string => Boolean(p && fs.existsSync(p))
  );

  for (const sourcePath of candidates) {
    try {
      const raw = JSON.parse(fs.readFileSync(sourcePath, "utf-8"));
      const data = normalizeLegacyJson(raw);
      if (data.users.length === 0) continue;

      const validUserIds = new Set<string>();

      runInTransaction(db, () => {
        const insertUserStmt = db.prepare(`
          INSERT OR IGNORE INTO users (
            id, full_name, email, phone_number, password_hash, profile_photo,
            role, provider, email_verified, verification_token, reset_password_token,
            reset_password_expires, last_login, account_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const u of data.users) {
          if (!u.email) continue;
          insertUserStmt.run(
            u.id, u.fullName, u.email, u.phoneNumber, u.passwordHash, u.profilePhoto,
            u.role, u.provider, u.emailVerified ? 1 : 0, u.verificationToken ?? null,
            u.resetPasswordToken ?? null, u.resetPasswordExpires ?? null, u.lastLogin ?? null,
            u.accountStatus, u.createdAt, u.updatedAt
          );
          validUserIds.add(u.id);
        }

        const insertSessionStmt = db.prepare(`
          INSERT OR IGNORE INTO sessions (
            id, user_id, device, browser, operating_system, ip_address, country,
            login_time, logout_time, refresh_token_hash, is_active, expires_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const s of data.sessions) {
          if (!validUserIds.has(s.userId)) continue;
          insertSessionStmt.run(
            s.id, s.userId, s.device, s.browser, s.operatingSystem, s.ipAddress, s.country,
            s.loginTime, s.logoutTime ?? null, s.refreshTokenHash, s.isActive ? 1 : 0, s.expiresAt
          );
        }
      });

      console.log(`[SQLITE MIGRATION] Imported ${data.users.length} users from ${path.basename(sourcePath)}.`);
      return;
    } catch (err) {
      console.warn(`[SQLITE MIGRATION WARN] Could not import legacy JSON from ${path.basename(sourcePath)}:`, (err as Error).message);
    }
  }
}

/**
 * Returns the active SQLite connection, initializing tables, WAL mode, indexes,
 * RBAC catalog, and idempotent schema migrations.
 */
export function getDatabase(): DatabaseSync {
  const targetPath = process.env.DATABASE_PATH || ENV.DATABASE_PATH;
  if (dbInstance && activeDbPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore close error
    }
    dbInstance = null;
  }

  let resolvedPath = targetPath;
  if (resolvedPath !== ":memory:") {
    const dir = path.dirname(resolvedPath);
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      if (fs.existsSync(resolvedPath)) {
        fs.accessSync(resolvedPath, fs.constants.R_OK | fs.constants.W_OK);
      }
    } catch (accessErr) {
      if (ENV.NODE_ENV === "production" && process.env.ALLOW_EPHEMERAL_DB_FALLBACK !== "true") {
        throw new Error(
          `[SQLITE FATAL] Configured DATABASE_PATH (${resolvedPath}) is not writable in production: ${(accessErr as Error).message}`
        );
      }
      resolvedPath = path.join(os.tmpdir(), "recruiter_ai.db");
      console.warn(`[SQLITE] Data directory not writable; falling back to ${resolvedPath}`);
    }
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  if (resolvedPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }

  db.exec(SCHEMA_SQL);
  migrateLegacyUsersRoleConstraint(db);

  ensureColumnExists(db, "users", "token_version", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "users", "verification_token_expires", "TEXT");
  ensureColumnExists(db, "users", "failed_login_attempts", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "users", "locked_until", "TEXT");
  ensureColumnExists(db, "users", "password_reset_required", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "users", "mfa_enabled", "INTEGER NOT NULL DEFAULT 0");

  ensureColumnExists(db, "sessions", "rotated_from_session_id", "TEXT");
  ensureColumnExists(db, "sessions", "revoke_reason", "TEXT");
  ensureColumnExists(db, "sessions", "mfa_verified", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "sessions", "auth_time", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "sessions", "remember_me", "INTEGER NOT NULL DEFAULT 1");
  ensureColumnExists(db, "sessions", "last_activity_at", "TEXT");

  ensureColumnExists(db, "resumes", "original_format", "TEXT");
  ensureColumnExists(db, "resumes", "original_extension", "TEXT");
  ensureColumnExists(db, "resumes", "original_storage_key", "TEXT");
  ensureColumnExists(db, "resumes", "edited_storage_key", "TEXT");
  ensureColumnExists(db, "resumes", "baseline_ats_score", "INTEGER");
  ensureColumnExists(db, "resumes", "baseline_match_score", "INTEGER");
  ensureColumnExists(db, "resumes", "editor_html", "TEXT");
  ensureColumnExists(db, "resumes", "editor_text", "TEXT");
  ensureColumnExists(db, "resumes", "suggestion_states_json", "TEXT");
  ensureColumnExists(db, "resumes", "last_saved_at", "TEXT");
  ensureColumnExists(db, "resumes", "last_export_format", "TEXT");
  ensureColumnExists(db, "resumes", "last_exported_at", "TEXT");

  ensureColumnExists(db, "ai_usage_logs", "status", "TEXT NOT NULL DEFAULT 'success'");
  ensureColumnExists(db, "ai_usage_logs", "latency_ms", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "ai_usage_logs", "input_tokens", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "ai_usage_logs", "output_tokens", "INTEGER NOT NULL DEFAULT 0");
  ensureColumnExists(db, "ai_usage_logs", "error_code", "TEXT");

  if (resolvedPath !== ":memory:") {
    importLegacyJsonIfEmpty(db);
  }

  seedRbacCatalog(db);

  dbInstance = db;
  activeDbPath = targetPath;
  return db;
}

/**
 * Closes and resets the cached SQLite connection (intended for test isolation).
 */
export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore close error
    }
    dbInstance = null;
    activeDbPath = null;
  }
}
