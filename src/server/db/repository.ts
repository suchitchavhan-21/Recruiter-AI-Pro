import crypto from "crypto";
import type { SQLInputValue } from "node:sqlite";
import {
  User,
  UserSession,
  UserActivity,
  InterviewSessionRecord,
  ResumeRecord,
  JobApplicationRecord,
  SavedSTARStoryRecord,
  AdminAuditLog,
  AIUsageRecord
} from "./schema";
import { getDatabase, runInTransaction } from "./sqlite";

export function generateUUID(): string {
  return crypto.randomUUID ? crypto.randomUUID() : "id-" + crypto.randomBytes(16).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Builds an explicit UPDATE statement using a column allowlist so partial updates
 * only mutate declared schema columns and properly handle explicit null/undefined clears.
 */
function buildPartialUpdate<T extends Record<string, any>>(
  tableName: string,
  idColumn: string,
  updates: Partial<T>,
  columnMap: Record<string, { column: string; serialize?: (v: any) => SQLInputValue }>,
  extraAssignments: string[] = []
): { sql: string; values: SQLInputValue[] } | null {
  const assignments: string[] = [...extraAssignments];
  const values: SQLInputValue[] = [];

  for (const [prop, spec] of Object.entries(columnMap)) {
    if (!Object.prototype.hasOwnProperty.call(updates, prop)) continue;
    const rawVal = (updates as Record<string, any>)[prop];
    assignments.push(`${spec.column} = ?`);
    if (spec.serialize) {
      values.push(spec.serialize(rawVal));
    } else {
      values.push(rawVal === undefined ? null : (rawVal as SQLInputValue));
    }
  }

  if (assignments.length === extraAssignments.length) {
    return null;
  }

  return {
    sql: `UPDATE ${tableName} SET ${assignments.join(", ")} WHERE ${idColumn} = ?`,
    values
  };
}

// ----------------------------------------------------
// ROW MAPPERS
// ----------------------------------------------------

function mapUserRow(row: any): User {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phoneNumber: row.phone_number || "",
    passwordHash: row.password_hash,
    profilePhoto: row.profile_photo,
    role: row.role === "admin" ? "admin" : "candidate",
    provider: row.provider || "local",
    emailVerified: Boolean(row.email_verified),
    verificationToken: row.verification_token ?? undefined,
    resetPasswordToken: row.reset_password_token ?? undefined,
    resetPasswordExpires: row.reset_password_expires ?? undefined,
    lastLogin: row.last_login ?? undefined,
    accountStatus: row.account_status,
    tokenVersion: typeof row.token_version === "number" ? row.token_version : 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSessionRow(row: any): UserSession {
  return {
    id: row.id,
    userId: row.user_id,
    device: row.device,
    browser: row.browser,
    operatingSystem: row.operating_system,
    ipAddress: row.ip_address,
    country: row.country,
    loginTime: row.login_time,
    logoutTime: row.logout_time ?? undefined,
    refreshTokenHash: row.refresh_token_hash,
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at
  };
}

function mapActivityRow(row: any): UserActivity {
  return {
    id: row.id,
    userId: row.user_id,
    activityType: row.activity_type,
    activityName: row.activity_name,
    description: row.description,
    timestamp: row.timestamp,
    metadata: row.metadata_json ? parseJsonSafe<Record<string, any> | undefined>(row.metadata_json, undefined) : undefined
  };
}

function mapInterviewRow(row: any): InterviewSessionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    company: row.company,
    role: row.role,
    difficulty: row.difficulty,
    interviewerCount: row.interviewer_count,
    persona: row.persona,
    state: row.state,
    score: row.score,
    timeTaken: row.time_taken,
    questions: parseJsonSafe(row.questions_json, []),
    answers: parseJsonSafe(row.answers_json, []),
    evaluation: parseJsonSafe(row.evaluation_json, {
      overallRating: "No Hire",
      overallFeedback: "",
      strengths: [],
      improvements: []
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapResumeRow(row: any): ResumeRecord {
  return {
    id: row.id,
    userId: row.user_id,
    resumeName: row.resume_name,
    fileSize: row.file_size,
    fileMimeType: row.file_mime_type,
    atsScore: row.ats_score,
    matchScore: row.match_score ?? undefined,
    targetRole: row.target_role ?? undefined,
    parsedContent: row.parsed_content ?? undefined,
    analysis: row.analysis_json ? parseJsonSafe<Record<string, any> | undefined>(row.analysis_json, undefined) : undefined,
    suggestions: row.suggestions_json ? parseJsonSafe<Array<Record<string, any>> | undefined>(row.suggestions_json, undefined) : undefined,
    fileUrl: row.file_url ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapApplicationRow(row: any): JobApplicationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    company: row.company,
    role: row.role,
    roleCategory: row.role_category,
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    status: row.status,
    coverLetter: row.cover_letter ?? undefined,
    matchScore: row.match_score ?? undefined,
    notes: row.notes ?? undefined,
    interviewDate: row.interview_date ?? undefined,
    appliedAt: row.applied_at,
    updatedAt: row.updated_at
  };
}

function mapSTARStoryRow(row: any): SavedSTARStoryRecord {
  return {
    id: row.id,
    userId: row.user_id,
    role: row.role,
    company: row.company,
    situation: row.situation,
    task: row.task,
    action: row.action,
    result: row.result,
    expertStory: row.expert_story,
    title: row.title ?? undefined,
    coachingNotes: row.coaching_notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapAuditLogRow(row: any): AdminAuditLog {
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: row.admin_email,
    action: row.action,
    targetUserId: row.target_user_id ?? undefined,
    details: row.details,
    ipAddress: row.ip_address,
    timestamp: row.timestamp
  };
}

// ----------------------------------------------------
// USER REPOSITORY
// ----------------------------------------------------

const USER_UPDATE_MAP = {
  fullName: { column: "full_name" },
  email: { column: "email", serialize: (v: string) => v.toLowerCase().trim() },
  phoneNumber: { column: "phone_number" },
  passwordHash: { column: "password_hash" },
  profilePhoto: { column: "profile_photo" },
  role: { column: "role" },
  provider: { column: "provider" },
  emailVerified: { column: "email_verified", serialize: (v: boolean) => (v ? 1 : 0) },
  verificationToken: { column: "verification_token" },
  resetPasswordToken: { column: "reset_password_token" },
  resetPasswordExpires: { column: "reset_password_expires" },
  lastLogin: { column: "last_login" },
  accountStatus: { column: "account_status" },
  tokenVersion: { column: "token_version" }
};

export async function findUserById(id: string): Promise<User | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return row ? mapUserRow(row) : null;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const db = getDatabase();
  const clean = email.toLowerCase().trim();
  const row = db.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(clean);
  return row ? mapUserRow(row) : null;
}

export async function findUserByPhone(phone: string): Promise<User | null> {
  const db = getDatabase();
  const clean = phone.trim();
  if (!clean) return null;
  const row = db.prepare("SELECT * FROM users WHERE phone_number = ?").get(clean);
  return row ? mapUserRow(row) : null;
}

export async function findUserByVerificationToken(token: string): Promise<User | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM users WHERE verification_token = ?").get(token);
  return row ? mapUserRow(row) : null;
}

export async function findUserByResetToken(token: string): Promise<User | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const row = db.prepare(
    "SELECT * FROM users WHERE reset_password_token = ? AND reset_password_expires IS NOT NULL AND reset_password_expires > ?"
  ).get(token, now);
  return row ? mapUserRow(row) : null;
}

export async function insertUser(user: User): Promise<User> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO users (
      id, full_name, email, phone_number, password_hash, profile_photo,
      role, provider, email_verified, verification_token, reset_password_token,
      reset_password_expires, last_login, account_status, token_version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user.id,
    user.fullName,
    user.email.toLowerCase().trim(),
    user.phoneNumber || "",
    user.passwordHash,
    user.profilePhoto,
    user.role,
    user.provider,
    user.emailVerified ? 1 : 0,
    user.verificationToken ?? null,
    user.resetPasswordToken ?? null,
    user.resetPasswordExpires ?? null,
    user.lastLogin ?? null,
    user.accountStatus,
    user.tokenVersion ?? 0,
    user.createdAt,
    user.updatedAt
  );
  return user;
}

export async function incrementUserTokenVersion(id: string): Promise<number> {
  const db = getDatabase();
  const now = new Date().toISOString();
  db.prepare("UPDATE users SET token_version = COALESCE(token_version, 0) + 1, updated_at = ? WHERE id = ?").run(now, id);
  const row = db.prepare("SELECT token_version FROM users WHERE id = ?").get(id) as { token_version?: number } | undefined;
  return typeof row?.token_version === "number" ? row.token_version : 0;
}

export async function updateUserById(id: string, updates: Partial<User>): Promise<User | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const plan = buildPartialUpdate<User>("users", "id", updates, USER_UPDATE_MAP, ["updated_at = ?"]);

  if (!plan) {
    return findUserById(id);
  }

  db.prepare(plan.sql).run(now, ...plan.values, id);
  return findUserById(id);
}

export async function deleteUserById(id: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM users WHERE id = ?").run(id);
  return res.changes > 0;
}

export async function listAllUsers(options?: { limit?: number; offset?: number }): Promise<User[]> {
  const db = getDatabase();
  if (typeof options?.limit === "number") {
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit)));
    const offset = Math.max(0, Math.floor(options.offset || 0));
    const rows = db.prepare("SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?").all(limit, offset);
    return rows.map(mapUserRow);
  }
  const rows = db.prepare("SELECT * FROM users ORDER BY created_at DESC").all();
  return rows.map(mapUserRow);
}

export async function countAllUsers(): Promise<number> {
  const db = getDatabase();
  const row = db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  return row.count;
}

// ----------------------------------------------------
// SESSION REPOSITORY
// ----------------------------------------------------

export async function insertSession(session: UserSession): Promise<void> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO sessions (
      id, user_id, device, browser, operating_system, ip_address, country,
      login_time, logout_time, refresh_token_hash, is_active, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    session.id,
    session.userId,
    session.device,
    session.browser,
    session.operatingSystem,
    session.ipAddress,
    session.country,
    session.loginTime,
    session.logoutTime ?? null,
    session.refreshTokenHash,
    session.isActive ? 1 : 0,
    session.expiresAt
  );
}

export async function rotateUserSession(oldSessionId: string, newSession: UserSession): Promise<boolean> {
  const db = getDatabase();
  return runInTransaction(db, () => {
    const revRes = db
      .prepare("UPDATE sessions SET is_active = 0, logout_time = ? WHERE id = ? AND is_active = 1")
      .run(new Date().toISOString(), oldSessionId);
    if (Number(revRes.changes || 0) === 0) {
      return false;
    }
    db.prepare(`
      INSERT INTO sessions (
        id, user_id, device, browser, operating_system, ip_address, country,
        login_time, logout_time, refresh_token_hash, is_active, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newSession.id,
      newSession.userId,
      newSession.device,
      newSession.browser,
      newSession.operatingSystem,
      newSession.ipAddress,
      newSession.country,
      newSession.loginTime,
      newSession.logoutTime ?? null,
      newSession.refreshTokenHash,
      newSession.isActive ? 1 : 0,
      newSession.expiresAt
    );
    return true;
  });
}

export async function findSessionById(id: string): Promise<UserSession | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
  return row ? mapSessionRow(row) : null;
}

export async function findSessionByTokenHash(tokenHash: string): Promise<UserSession | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const row = db.prepare(
    "SELECT * FROM sessions WHERE refresh_token_hash = ? AND is_active = 1 AND expires_at > ?"
  ).get(tokenHash, now);
  return row ? mapSessionRow(row) : null;
}

export async function revokeSessionById(id: string): Promise<void> {
  const db = getDatabase();
  db.prepare("UPDATE sessions SET is_active = 0, logout_time = ? WHERE id = ?").run(new Date().toISOString(), id);
}

export async function revokeSessionByIdForUser(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("UPDATE sessions SET is_active = 0, logout_time = ? WHERE id = ? AND user_id = ?").run(
    new Date().toISOString(),
    id,
    userId
  );
  return res.changes > 0;
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = getDatabase();
  db.prepare("UPDATE sessions SET is_active = 0, logout_time = ? WHERE user_id = ? AND is_active = 1").run(
    new Date().toISOString(),
    userId
  );
}

export async function listActiveSessionsByUserId(userId: string): Promise<UserSession[]> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const rows = db.prepare(
    "SELECT * FROM sessions WHERE user_id = ? AND is_active = 1 AND expires_at > ? ORDER BY login_time DESC"
  ).all(userId, now);
  return rows.map(mapSessionRow);
}

// ----------------------------------------------------
// ACTIVITY REPOSITORY
// ----------------------------------------------------

export async function insertActivity(activity: Omit<UserActivity, "id" | "timestamp">): Promise<UserActivity> {
  const db = getDatabase();
  const record: UserActivity = {
    id: generateUUID(),
    ...activity,
    timestamp: new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO activities (
      id, user_id, activity_type, activity_name, description, timestamp, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.id,
    record.userId,
    record.activityType,
    record.activityName,
    record.description,
    record.timestamp,
    record.metadata ? JSON.stringify(record.metadata) : null
  );

  return record;
}

export interface ListPaginationOptions {
  limit?: number;
  offset?: number;
}

function listUserScopedRows<T>(
  table: "activities" | "interviews" | "resumes" | "applications" | "star_stories",
  orderColumn: "timestamp" | "created_at" | "applied_at",
  userId: string,
  mapper: (row: any) => T,
  options?: ListPaginationOptions
): T[] {
  const db = getDatabase();
  if (typeof options?.limit === "number") {
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit)));
    const offset = Math.max(0, Math.floor(options.offset || 0));
    const rows = db
      .prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY ${orderColumn} DESC LIMIT ? OFFSET ?`)
      .all(userId, limit, offset);
    return rows.map(mapper);
  }
  const rows = db.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY ${orderColumn} DESC`).all(userId);
  return rows.map(mapper);
}

function countUserScopedRows(
  table: "activities" | "interviews" | "resumes" | "applications" | "star_stories",
  userId: string
): number {
  const db = getDatabase();
  const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`).get(userId) as { count: number };
  return row.count;
}

export async function listActivitiesByUserId(
  userId: string,
  options?: ListPaginationOptions
): Promise<UserActivity[]> {
  return listUserScopedRows("activities", "timestamp", userId, mapActivityRow, options);
}

export async function countActivitiesByUserId(userId: string): Promise<number> {
  return countUserScopedRows("activities", userId);
}

export async function listAllActivities(options?: { limit?: number; offset?: number }): Promise<UserActivity[]> {
  const db = getDatabase();
  if (typeof options?.limit === "number") {
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit)));
    const offset = Math.max(0, Math.floor(options.offset || 0));
    const rows = db.prepare("SELECT * FROM activities ORDER BY timestamp DESC LIMIT ? OFFSET ?").all(limit, offset);
    return rows.map(mapActivityRow);
  }
  const rows = db.prepare("SELECT * FROM activities ORDER BY timestamp DESC").all();
  return rows.map(mapActivityRow);
}

export async function countAllActivities(): Promise<number> {
  const db = getDatabase();
  const row = db.prepare("SELECT COUNT(*) AS count FROM activities").get() as { count: number };
  return row.count;
}

export async function clearAllActivities(): Promise<void> {
  const db = getDatabase();
  db.exec("DELETE FROM activities;");
}

// ----------------------------------------------------
// INTERVIEW REPOSITORY
// ----------------------------------------------------

const INTERVIEW_UPDATE_MAP = {
  company: { column: "company" },
  role: { column: "role" },
  difficulty: { column: "difficulty" },
  interviewerCount: { column: "interviewer_count" },
  persona: { column: "persona" },
  state: { column: "state" },
  score: { column: "score" },
  timeTaken: { column: "time_taken" },
  questions: { column: "questions_json", serialize: (v: any) => JSON.stringify(v || []) },
  answers: { column: "answers_json", serialize: (v: any) => JSON.stringify(v || []) },
  evaluation: { column: "evaluation_json", serialize: (v: any) => JSON.stringify(v || {}) }
};

export async function insertInterview(interview: InterviewSessionRecord): Promise<InterviewSessionRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO interviews (
      id, user_id, company, role, difficulty, interviewer_count, persona, state,
      score, time_taken, questions_json, answers_json, evaluation_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    interview.id,
    interview.userId,
    interview.company,
    interview.role,
    interview.difficulty,
    interview.interviewerCount,
    interview.persona,
    interview.state,
    interview.score,
    interview.timeTaken,
    JSON.stringify(interview.questions || []),
    JSON.stringify(interview.answers || []),
    JSON.stringify(interview.evaluation || {}),
    interview.createdAt,
    interview.updatedAt
  );
  return interview;
}

export async function findInterviewById(id: string): Promise<InterviewSessionRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM interviews WHERE id = ?").get(id);
  return row ? mapInterviewRow(row) : null;
}

export async function updateInterviewById(
  id: string,
  updates: Partial<InterviewSessionRecord>
): Promise<InterviewSessionRecord | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const plan = buildPartialUpdate<InterviewSessionRecord>(
    "interviews",
    "id",
    updates,
    INTERVIEW_UPDATE_MAP,
    ["updated_at = ?"]
  );

  if (!plan) {
    return findInterviewById(id);
  }

  db.prepare(plan.sql).run(now, ...plan.values, id);
  return findInterviewById(id);
}

export async function listInterviewsByUserId(
  userId: string,
  options?: ListPaginationOptions
): Promise<InterviewSessionRecord[]> {
  return listUserScopedRows("interviews", "created_at", userId, mapInterviewRow, options);
}

export async function countInterviewsByUserId(userId: string): Promise<number> {
  return countUserScopedRows("interviews", userId);
}

export async function deleteInterviewById(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM interviews WHERE id = ? AND user_id = ?").run(id, userId);
  return res.changes > 0;
}

export async function deleteAllInterviewsByUserId(userId: string): Promise<number> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM interviews WHERE user_id = ?").run(userId);
  return Number(res.changes || 0);
}

// ----------------------------------------------------
// RESUME REPOSITORY
// ----------------------------------------------------

const RESUME_UPDATE_MAP = {
  resumeName: { column: "resume_name" },
  atsScore: { column: "ats_score" },
  matchScore: { column: "match_score" },
  targetRole: { column: "target_role" },
  parsedContent: { column: "parsed_content" },
  analysis: { column: "analysis_json", serialize: (v: any) => (v ? JSON.stringify(v) : null) },
  suggestions: { column: "suggestions_json", serialize: (v: any) => (v ? JSON.stringify(v) : null) },
  fileUrl: { column: "file_url" }
};

export async function insertResume(resume: ResumeRecord): Promise<ResumeRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO resumes (
      id, user_id, resume_name, file_size, file_mime_type, ats_score, match_score,
      target_role, parsed_content, analysis_json, suggestions_json, file_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    resume.id,
    resume.userId,
    resume.resumeName,
    resume.fileSize,
    resume.fileMimeType,
    resume.atsScore,
    resume.matchScore ?? null,
    resume.targetRole ?? null,
    resume.parsedContent ?? null,
    resume.analysis ? JSON.stringify(resume.analysis) : null,
    resume.suggestions ? JSON.stringify(resume.suggestions) : null,
    resume.fileUrl ?? null,
    resume.createdAt,
    resume.updatedAt
  );
  return resume;
}

export async function findResumeById(id: string): Promise<ResumeRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM resumes WHERE id = ?").get(id);
  return row ? mapResumeRow(row) : null;
}

export async function updateResumeById(id: string, updates: Partial<ResumeRecord>): Promise<ResumeRecord | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const plan = buildPartialUpdate<ResumeRecord>("resumes", "id", updates, RESUME_UPDATE_MAP, ["updated_at = ?"]);

  if (!plan) {
    return findResumeById(id);
  }

  db.prepare(plan.sql).run(now, ...plan.values, id);
  return findResumeById(id);
}

export async function updateResumeForUser(
  id: string,
  userId: string,
  updates: Partial<ResumeRecord>
): Promise<ResumeRecord | null> {
  const db = getDatabase();
  const existing = await findResumeById(id);
  if (!existing || existing.userId !== userId) {
    return null;
  }
  return updateResumeById(id, updates);
}

export async function listResumesByUserId(
  userId: string,
  options?: ListPaginationOptions
): Promise<ResumeRecord[]> {
  return listUserScopedRows("resumes", "created_at", userId, mapResumeRow, options);
}

export async function countResumesByUserId(userId: string): Promise<number> {
  return countUserScopedRows("resumes", userId);
}

export async function deleteResumeById(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM resumes WHERE id = ? AND user_id = ?").run(id, userId);
  return res.changes > 0;
}

// ----------------------------------------------------
// APPLICATION TRACKER REPOSITORY
// ----------------------------------------------------

export async function insertApplication(app: JobApplicationRecord): Promise<JobApplicationRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO applications (
      id, user_id, company, role, role_category, applicant_name, applicant_email,
      status, cover_letter, match_score, notes, interview_date, applied_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    app.id,
    app.userId,
    app.company,
    app.role,
    app.roleCategory,
    app.applicantName,
    app.applicantEmail,
    app.status,
    app.coverLetter ?? null,
    app.matchScore ?? null,
    app.notes ?? null,
    app.interviewDate ?? null,
    app.appliedAt,
    app.updatedAt
  );
  return app;
}

export async function listApplicationsByUserId(
  userId: string,
  options?: ListPaginationOptions
): Promise<JobApplicationRecord[]> {
  return listUserScopedRows("applications", "applied_at", userId, mapApplicationRow, options);
}

export async function countApplicationsByUserId(userId: string): Promise<number> {
  return countUserScopedRows("applications", userId);
}

export async function updateApplicationStatus(
  id: string,
  userId: string,
  status: JobApplicationRecord["status"]
): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("UPDATE applications SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
    status,
    new Date().toISOString(),
    id,
    userId
  );
  return res.changes > 0;
}

export async function deleteApplicationById(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM applications WHERE id = ? AND user_id = ?").run(id, userId);
  return res.changes > 0;
}

// ----------------------------------------------------
// STAR STORIES REPOSITORY
// ----------------------------------------------------

export async function insertSTARStory(story: SavedSTARStoryRecord): Promise<SavedSTARStoryRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO star_stories (
      id, user_id, role, company, situation, task, action, result, expert_story,
      title, coaching_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    story.id,
    story.userId,
    story.role,
    story.company,
    story.situation,
    story.task,
    story.action,
    story.result,
    story.expertStory,
    story.title ?? null,
    story.coachingNotes ?? null,
    story.createdAt,
    story.updatedAt
  );
  return story;
}

export async function listSTARStoriesByUserId(
  userId: string,
  options?: ListPaginationOptions
): Promise<SavedSTARStoryRecord[]> {
  return listUserScopedRows("star_stories", "created_at", userId, mapSTARStoryRow, options);
}

export async function countSTARStoriesByUserId(userId: string): Promise<number> {
  return countUserScopedRows("star_stories", userId);
}

export async function deleteSTARStoryById(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM star_stories WHERE id = ? AND user_id = ?").run(id, userId);
  return res.changes > 0;
}

// ----------------------------------------------------
// ADMIN AUDIT LOG REPOSITORY
// ----------------------------------------------------

export async function insertAuditLog(log: Omit<AdminAuditLog, "id" | "timestamp">): Promise<AdminAuditLog> {
  const db = getDatabase();
  const entry: AdminAuditLog = {
    id: generateUUID(),
    ...log,
    timestamp: new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO audit_logs (
      id, admin_user_id, admin_email, action, target_user_id, details, ip_address, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.id,
    entry.adminUserId,
    entry.adminEmail,
    entry.action,
    entry.targetUserId ?? null,
    entry.details,
    entry.ipAddress,
    entry.timestamp
  );

  return entry;
}

export async function listAuditLogs(): Promise<AdminAuditLog[]> {
  const db = getDatabase();
  const rows = db.prepare("SELECT * FROM audit_logs ORDER BY timestamp DESC").all();
  return rows.map(mapAuditLogRow);
}

export async function insertAIUsageLog(entry: Omit<AIUsageRecord, "id" | "createdAt">): Promise<AIUsageRecord> {
  const db = getDatabase();
  const record: AIUsageRecord = {
    id: generateUUID(),
    ...entry,
    createdAt: new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO ai_usage_logs (id, user_id, action, model, estimated_tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(record.id, record.userId, record.action, record.model, record.estimatedTokens, record.createdAt);

  return record;
}

export async function countAIUsageLast24Hours(userId: string): Promise<number> {
  const db = getDatabase();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const row = db
    .prepare("SELECT COUNT(*) AS count FROM ai_usage_logs WHERE user_id = ? AND created_at > ?")
    .get(userId, cutoff) as { count: number };
  return row.count;
}

// Reset database utility (Admin only)
export async function resetDatabaseState(preserveAdminId?: string): Promise<void> {
  const db = getDatabase();
  runInTransaction(db, () => {
    db.exec("DELETE FROM ai_usage_logs;");
    db.exec("DELETE FROM sessions;");
    db.exec("DELETE FROM activities;");
    db.exec("DELETE FROM interviews;");
    db.exec("DELETE FROM resumes;");
    db.exec("DELETE FROM applications;");
    db.exec("DELETE FROM star_stories;");
    db.exec("DELETE FROM audit_logs;");
    if (preserveAdminId) {
      db.prepare("DELETE FROM users WHERE NOT (role = 'admin' AND id = ?)").run(preserveAdminId);
    } else {
      db.exec("DELETE FROM users WHERE role != 'admin';");
    }
  });
}
