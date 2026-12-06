import fs from "fs";
import path from "path";
import crypto from "crypto";
import { DatabaseSync } from "node:sqlite";
import { ENV } from "../config/env";
import { DatabaseState } from "./schema";

const LEGACY_PROD_JSON = path.join(process.cwd(), "data", "recruiter_ai_prod.json");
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
      role: u.role === "admin" ? "admin" : "candidate",
      provider: u.provider || "local",
      emailVerified: u.emailVerified ?? true,
      verificationToken: u.verificationToken,
      resetPasswordToken: u.resetPasswordToken,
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
    state.auditLogs = rawData.auditLogs;
  }

  return state;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone_number TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  profile_photo TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('candidate', 'admin')) DEFAULT 'candidate',
  provider TEXT NOT NULL DEFAULT 'local',
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  reset_password_token TEXT,
  reset_password_expires TEXT,
  last_login TEXT,
  account_status TEXT NOT NULL CHECK(account_status IN ('active', 'inactive', 'blocked')) DEFAULT 'active',
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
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
  is_active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(refresh_token_hash);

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
  ats_score INTEGER NOT NULL DEFAULT 0,
  match_score INTEGER,
  target_role TEXT,
  parsed_content TEXT,
  analysis_json TEXT,
  suggestions_json TEXT,
  file_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_created ON resumes(user_id, created_at DESC);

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

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  model TEXT NOT NULL,
  estimated_tokens INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_ts ON ai_usage_logs(user_id, created_at DESC);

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

function importLegacyJsonIfEmpty(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  if (row.count > 0) return;

  const candidates = [
    process.env.LEGACY_JSON_PATH,
    LEGACY_ROOT_JSON
  ].filter((p): p is string => Boolean(p && fs.existsSync(p)));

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

        const insertActivityStmt = db.prepare(`
          INSERT OR IGNORE INTO activities (
            id, user_id, activity_type, activity_name, description, timestamp, metadata_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        for (const a of data.activities) {
          if (!validUserIds.has(a.userId)) continue;
          insertActivityStmt.run(
            a.id || generateFallbackUUID(), a.userId, a.activityType, a.activityName,
            a.description, a.timestamp, a.metadata ? JSON.stringify(a.metadata) : null
          );
        }

        const insertInterviewStmt = db.prepare(`
          INSERT OR IGNORE INTO interviews (
            id, user_id, company, role, difficulty, interviewer_count, persona, state,
            score, time_taken, questions_json, answers_json, evaluation_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const i of data.interviews) {
          if (!validUserIds.has(i.userId)) continue;
          insertInterviewStmt.run(
            i.id, i.userId, i.company, i.role, i.difficulty, i.interviewerCount, i.persona,
            i.state, i.score, i.timeTaken, JSON.stringify(i.questions || []),
            JSON.stringify(i.answers || []), JSON.stringify(i.evaluation || {}), i.createdAt, i.updatedAt
          );
        }

        const insertResumeStmt = db.prepare(`
          INSERT OR IGNORE INTO resumes (
            id, user_id, resume_name, file_size, file_mime_type, ats_score, match_score,
            target_role, parsed_content, analysis_json, suggestions_json, file_url, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const r of data.resumes) {
          if (!validUserIds.has(r.userId)) continue;
          insertResumeStmt.run(
            r.id, r.userId, r.resumeName, r.fileSize, r.fileMimeType, r.atsScore,
            r.matchScore ?? null, r.targetRole ?? null, r.parsedContent ?? null,
            r.analysis ? JSON.stringify(r.analysis) : null,
            r.suggestions ? JSON.stringify(r.suggestions) : null,
            r.fileUrl ?? null, r.createdAt, r.updatedAt
          );
        }

        const insertAppStmt = db.prepare(`
          INSERT OR IGNORE INTO applications (
            id, user_id, company, role, role_category, applicant_name, applicant_email,
            status, cover_letter, match_score, notes, interview_date, applied_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const a of data.applications) {
          if (!validUserIds.has(a.userId)) continue;
          insertAppStmt.run(
            a.id, a.userId, a.company, a.role, a.roleCategory, a.applicantName, a.applicantEmail,
            a.status, a.coverLetter ?? null, a.matchScore ?? null, a.notes ?? null,
            a.interviewDate ?? null, a.appliedAt, a.updatedAt
          );
        }

        const insertStoryStmt = db.prepare(`
          INSERT OR IGNORE INTO star_stories (
            id, user_id, role, company, situation, task, action, result, expert_story,
            title, coaching_notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const s of data.starStories) {
          if (!validUserIds.has(s.userId)) continue;
          insertStoryStmt.run(
            s.id, s.userId, s.role, s.company, s.situation, s.task, s.action, s.result,
            s.expertStory, s.title ?? null, s.coachingNotes ?? null, s.createdAt, s.updatedAt
          );
        }

        const insertAuditStmt = db.prepare(`
          INSERT OR IGNORE INTO audit_logs (
            id, admin_user_id, admin_email, action, target_user_id, details, ip_address, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of data.auditLogs) {
          insertAuditStmt.run(
            l.id, l.adminUserId, l.adminEmail, l.action, l.targetUserId ?? null,
            l.details, l.ipAddress, l.timestamp
          );
        }
      });

      console.log(`[SQLITE MIGRATION] Imported ${data.users.length} users from ${path.basename(sourcePath)} into SQLite.`);
      return;
    } catch (err) {
      console.warn(`[SQLITE MIGRATION WARN] Could not import legacy JSON from ${path.basename(sourcePath)}, trying next source:`, (err as Error).message);
    }
  }
}

/**
 * Returns the active SQLite connection, initializing tables, WAL mode, indexes,
 * and performing one-time migration from legacy JSON stores when empty.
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

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }

  db.exec(SCHEMA_SQL);
  ensureColumnExists(db, "users", "token_version", "INTEGER NOT NULL DEFAULT 0");

  if (targetPath !== ":memory:") {
    importLegacyJsonIfEmpty(db);
  }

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
