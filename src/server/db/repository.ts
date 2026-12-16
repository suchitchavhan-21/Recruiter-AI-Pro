import crypto from "crypto";
import type { SQLInputValue } from "node:sqlite";
import {
  User,
  UserSession,
  UserActivity,
  InterviewSessionRecord,
  ResumeDocumentFormat,
  ResumeRecord,
  ResumeRevisionRecord,
  ResumeSuggestionState,
  JobApplicationRecord,
  SavedSTARStoryRecord,
  AdminAuditLog,
  AdminInvitationRecord,
  UserMfaRecord,
  RoleRecord,
  PlatformSettingsMap,
  AIUsageRecord,
  LearningStartingLevel,
  LearningLessonStatus,
  LearningModuleOutline,
  LearningLessonContent,
  LearningPathRecord,
  LearningLessonRecord,
  LearningAttemptFeedback,
  LearningAttemptRecord,
  LearningSummary
} from "./schema";
import { getDatabase, runInTransaction } from "./sqlite";
import { deletePrivateResumeDirectory, deleteUserResumeStorage } from "../services/resumeStorage.service";
import { forwardAuditEventToSink } from "../services/auditSink.service";
import { ENV } from "../config/env";
import {
  ALL_USER_ROLES,
  PermissionKey,
  UserRole,
  isValidUserRole,
  normalizeStoredRole
} from "../security/rbac";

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
    role: normalizeStoredRole(row.role),
    provider: row.provider || "local",
    emailVerified: Boolean(row.email_verified),
    verificationToken: row.verification_token ?? undefined,
    verificationTokenExpires: row.verification_token_expires ?? undefined,
    resetPasswordToken: row.reset_password_token ?? undefined,
    resetPasswordExpires: row.reset_password_expires ?? undefined,
    lastLogin: row.last_login ?? undefined,
    accountStatus: row.account_status,
    tokenVersion: typeof row.token_version === "number" ? row.token_version : 0,
    failedLoginAttempts: typeof row.failed_login_attempts === "number" ? row.failed_login_attempts : 0,
    lockedUntil: row.locked_until ?? undefined,
    passwordResetRequired: Boolean(row.password_reset_required),
    mfaEnabled: Boolean(row.mfa_enabled),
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
    rotatedFromSessionId: row.rotated_from_session_id ?? undefined,
    revokeReason: row.revoke_reason ?? undefined,
    mfaVerified: Boolean(row.mfa_verified),
    authTime: typeof row.auth_time === "number" ? row.auth_time : 0,
    rememberMe: row.remember_me === undefined || row.remember_me === null ? true : Boolean(row.remember_me),
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at,
    lastActivityAt: row.last_activity_at ?? row.login_time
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
    originalFormat: (row.original_format ?? undefined) as ResumeDocumentFormat | undefined,
    originalExtension: row.original_extension ?? undefined,
    originalStorageKey: row.original_storage_key ?? undefined,
    editedStorageKey: row.edited_storage_key ?? undefined,
    atsScore: row.ats_score,
    matchScore: row.match_score ?? undefined,
    baselineAtsScore: row.baseline_ats_score ?? row.ats_score,
    baselineMatchScore: row.baseline_match_score ?? row.match_score ?? undefined,
    targetRole: row.target_role ?? undefined,
    parsedContent: row.parsed_content ?? undefined,
    editorHtml: row.editor_html ?? undefined,
    editorText: row.editor_text ?? undefined,
    suggestionStates: row.suggestion_states_json
      ? parseJsonSafe<Record<string, ResumeSuggestionState> | undefined>(row.suggestion_states_json, undefined)
      : undefined,
    analysis: row.analysis_json ? parseJsonSafe<Record<string, any> | undefined>(row.analysis_json, undefined) : undefined,
    suggestions: row.suggestions_json ? parseJsonSafe<Array<Record<string, any>> | undefined>(row.suggestions_json, undefined) : undefined,
    fileUrl: row.file_url ?? undefined,
    lastSavedAt: row.last_saved_at ?? undefined,
    lastExportFormat: row.last_export_format ?? undefined,
    lastExportedAt: row.last_exported_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapResumeRevisionRow(row: any): ResumeRevisionRecord {
  return {
    id: row.id,
    resumeId: row.resume_id,
    userId: row.user_id,
    revisionNumber: Number(row.revision_number || 1),
    label: row.label || "Saved revision",
    editorHtml: row.editor_html || "",
    editorText: row.editor_text || "",
    suggestionStates: row.suggestion_states_json
      ? parseJsonSafe<Record<string, ResumeSuggestionState> | undefined>(row.suggestion_states_json, {})
      : {},
    atsScore: row.ats_score ?? undefined,
    matchScore: row.match_score ?? undefined,
    createdAt: row.created_at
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
    actorId: row.actor_id,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id ?? undefined,
    result: row.result || "SUCCESS",
    reason: row.reason ?? undefined,
    requestId: row.request_id || "",
    ipAddress: row.ip_address || "unknown",
    details: row.details || "",
    metadata: row.metadata_json ? parseJsonSafe<Record<string, any> | undefined>(row.metadata_json, undefined) : undefined,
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
  role: { column: "role", serialize: (v: unknown) => normalizeStoredRole(v) },
  provider: { column: "provider" },
  emailVerified: { column: "email_verified", serialize: (v: boolean) => (v ? 1 : 0) },
  verificationToken: { column: "verification_token" },
  verificationTokenExpires: { column: "verification_token_expires" },
  resetPasswordToken: { column: "reset_password_token" },
  resetPasswordExpires: { column: "reset_password_expires" },
  lastLogin: { column: "last_login" },
  accountStatus: { column: "account_status" },
  tokenVersion: { column: "token_version" },
  failedLoginAttempts: { column: "failed_login_attempts" },
  lockedUntil: { column: "locked_until" },
  passwordResetRequired: { column: "password_reset_required", serialize: (v: boolean) => (v ? 1 : 0) },
  mfaEnabled: { column: "mfa_enabled", serialize: (v: boolean) => (v ? 1 : 0) }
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

export async function findValidUserByVerificationToken(tokenHash: string): Promise<User | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const row = db
    .prepare(
      "SELECT * FROM users WHERE verification_token = ? AND (verification_token_expires IS NULL OR verification_token_expires > ?)"
    )
    .get(tokenHash, now);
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

export async function consumeUserResetToken(token: string): Promise<User | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db
      .prepare(
        "SELECT * FROM users WHERE reset_password_token = ? AND reset_password_expires IS NOT NULL AND reset_password_expires > ?"
      )
      .get(token, now) as any;
    if (!row) {
      db.exec("ROLLBACK");
      return null;
    }
    db.prepare(
      "UPDATE users SET reset_password_token = NULL, reset_password_expires = NULL, updated_at = ? WHERE id = ?"
    ).run(now, row.id);
    db.exec("COMMIT");
    return mapUserRow(row);
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    throw err;
  }
}

export async function insertUser(user: User): Promise<User> {
  const db = getDatabase();
  const normalizedRole = normalizeStoredRole(user.role);
  db.prepare(`
    INSERT INTO users (
      id, full_name, email, phone_number, password_hash, profile_photo,
      role, provider, email_verified, verification_token, verification_token_expires,
      reset_password_token, reset_password_expires, last_login, account_status,
      token_version, failed_login_attempts, locked_until, password_reset_required,
      mfa_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user.id,
    user.fullName,
    user.email.toLowerCase().trim(),
    user.phoneNumber || "",
    user.passwordHash,
    user.profilePhoto,
    normalizedRole,
    user.provider,
    user.emailVerified ? 1 : 0,
    user.verificationToken ?? null,
    user.verificationTokenExpires ?? null,
    user.resetPasswordToken ?? null,
    user.resetPasswordExpires ?? null,
    user.lastLogin ?? null,
    user.accountStatus,
    user.tokenVersion ?? 0,
    user.failedLoginAttempts ?? 0,
    user.lockedUntil ?? null,
    user.passwordResetRequired ? 1 : 0,
    user.mfaEnabled ? 1 : 0,
    user.createdAt,
    user.updatedAt
  );
  if (normalizedRole !== "candidate") {
    db.prepare(
      "INSERT OR IGNORE INTO user_roles (user_id, role_key, assigned_by, assigned_at) VALUES (?, ?, 'system', ?)"
    ).run(user.id, normalizedRole, user.createdAt);
  }
  return { ...user, role: normalizedRole };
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
  if (res.changes > 0) {
    await deleteUserResumeStorage(id);
  }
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
      login_time, logout_time, refresh_token_hash, rotated_from_session_id,
      revoke_reason, mfa_verified, auth_time, remember_me, is_active, expires_at, last_activity_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    session.rotatedFromSessionId ?? null,
    session.revokeReason ?? null,
    session.mfaVerified ? 1 : 0,
    session.authTime ?? Math.floor(Date.now() / 1000),
    session.rememberMe === false ? 0 : 1,
    session.isActive ? 1 : 0,
    session.expiresAt,
    session.lastActivityAt ?? session.loginTime
  );

  // Enforce a safe per-user active session cap (retain latest 10 concurrent sessions)
  const excessSessions = db
    .prepare(
      `SELECT id FROM sessions
       WHERE user_id = ? AND is_active = 1
       ORDER BY login_time DESC
       LIMIT -1 OFFSET 10`
    )
    .all(session.userId) as Array<{ id: string }>;
  if (excessSessions.length > 0) {
    const now = new Date().toISOString();
    const revokeStmt = db.prepare(
      "UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = 'SESSION_LIMIT_EXCEEDED' WHERE id = ?"
    );
    for (const s of excessSessions) {
      revokeStmt.run(now, s.id);
    }
  }
}

export async function rotateUserSession(oldSessionId: string, newSession: UserSession): Promise<boolean> {
  const db = getDatabase();
  return runInTransaction(db, () => {
    const revRes = db
      .prepare("UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = 'ROTATED' WHERE id = ? AND is_active = 1")
      .run(new Date().toISOString(), oldSessionId);
    if (Number(revRes.changes || 0) === 0) {
      return false;
    }
    db.prepare(`
      INSERT INTO sessions (
        id, user_id, device, browser, operating_system, ip_address, country,
        login_time, logout_time, refresh_token_hash, rotated_from_session_id,
        revoke_reason, mfa_verified, auth_time, remember_me, is_active, expires_at, last_activity_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      oldSessionId,
      newSession.revokeReason ?? null,
      newSession.mfaVerified ? 1 : 0,
      newSession.authTime ?? Math.floor(Date.now() / 1000),
      newSession.rememberMe === false ? 0 : 1,
      newSession.isActive ? 1 : 0,
      newSession.expiresAt,
      newSession.lastActivityAt ?? newSession.loginTime
    );
    return true;
  });
}

export async function updateSessionLastActivity(id: string, isoTimestamp: string): Promise<void> {
  const db = getDatabase();
  db.prepare("UPDATE sessions SET last_activity_at = ? WHERE id = ? AND is_active = 1").run(isoTimestamp, id);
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

export async function findSessionByTokenHashAny(tokenHash: string): Promise<UserSession | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM sessions WHERE refresh_token_hash = ?").get(tokenHash);
  return row ? mapSessionRow(row) : null;
}

export async function revokeSessionById(id: string, reason = "REVOKED"): Promise<void> {
  const db = getDatabase();
  db.prepare("UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = ? WHERE id = ?").run(
    new Date().toISOString(),
    reason,
    id
  );
}

export async function revokeSessionByIdForUser(id: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db
    .prepare("UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = 'USER_REVOKED' WHERE id = ? AND user_id = ?")
    .run(new Date().toISOString(), id, userId);
  return res.changes > 0;
}

export async function revokeAllUserSessions(userId: string, reason = "SESSION_RESET"): Promise<void> {
  const db = getDatabase();
  db.prepare("UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = ? WHERE user_id = ? AND is_active = 1").run(
    new Date().toISOString(),
    reason,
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
  originalFormat: { column: "original_format" },
  originalExtension: { column: "original_extension" },
  originalStorageKey: { column: "original_storage_key" },
  editedStorageKey: { column: "edited_storage_key" },
  atsScore: { column: "ats_score" },
  matchScore: { column: "match_score" },
  baselineAtsScore: { column: "baseline_ats_score" },
  baselineMatchScore: { column: "baseline_match_score" },
  targetRole: { column: "target_role" },
  parsedContent: { column: "parsed_content" },
  editorHtml: { column: "editor_html" },
  editorText: { column: "editor_text" },
  suggestionStates: { column: "suggestion_states_json", serialize: (v: any) => (v ? JSON.stringify(v) : null) },
  analysis: { column: "analysis_json", serialize: (v: any) => (v ? JSON.stringify(v) : null) },
  suggestions: { column: "suggestions_json", serialize: (v: any) => (v ? JSON.stringify(v) : null) },
  fileUrl: { column: "file_url" },
  lastSavedAt: { column: "last_saved_at" },
  lastExportFormat: { column: "last_export_format" },
  lastExportedAt: { column: "last_exported_at" }
};

export async function insertResume(resume: ResumeRecord): Promise<ResumeRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO resumes (
      id, user_id, resume_name, file_size, file_mime_type,
      original_format, original_extension, original_storage_key, edited_storage_key,
      ats_score, match_score, baseline_ats_score, baseline_match_score,
      target_role, parsed_content, editor_html, editor_text, suggestion_states_json,
      analysis_json, suggestions_json, file_url, last_saved_at, last_export_format, last_exported_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    resume.id,
    resume.userId,
    resume.resumeName,
    resume.fileSize,
    resume.fileMimeType,
    resume.originalFormat ?? null,
    resume.originalExtension ?? null,
    resume.originalStorageKey ?? null,
    resume.editedStorageKey ?? null,
    resume.atsScore,
    resume.matchScore ?? null,
    resume.baselineAtsScore ?? resume.atsScore,
    resume.baselineMatchScore ?? resume.matchScore ?? null,
    resume.targetRole ?? null,
    resume.parsedContent ?? null,
    resume.editorHtml ?? null,
    resume.editorText ?? null,
    resume.suggestionStates ? JSON.stringify(resume.suggestionStates) : null,
    resume.analysis ? JSON.stringify(resume.analysis) : null,
    resume.suggestions ? JSON.stringify(resume.suggestions) : null,
    resume.fileUrl ?? null,
    resume.lastSavedAt ?? resume.updatedAt,
    resume.lastExportFormat ?? null,
    resume.lastExportedAt ?? null,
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

export async function findResumeByIdForUser(id: string, userId: string): Promise<ResumeRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM resumes WHERE id = ? AND user_id = ?").get(id, userId);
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
  if (res.changes > 0) {
    await deletePrivateResumeDirectory(userId, id);
  }
  return res.changes > 0;
}

export async function getNextResumeRevisionNumber(resumeId: string, userId: string): Promise<number> {
  const db = getDatabase();
  const row = db
    .prepare("SELECT COALESCE(MAX(revision_number), 0) AS maxRev FROM resume_revisions WHERE resume_id = ? AND user_id = ?")
    .get(resumeId, userId) as { maxRev?: number } | undefined;
  return Number(row?.maxRev || 0) + 1;
}

export async function insertResumeRevision(revision: ResumeRevisionRecord): Promise<ResumeRevisionRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO resume_revisions (
      id, resume_id, user_id, revision_number, label, editor_html, editor_text,
      suggestion_states_json, ats_score, match_score, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    revision.id,
    revision.resumeId,
    revision.userId,
    revision.revisionNumber,
    revision.label,
    revision.editorHtml,
    revision.editorText,
    JSON.stringify(revision.suggestionStates || {}),
    revision.atsScore ?? null,
    revision.matchScore ?? null,
    revision.createdAt
  );
  return revision;
}

export async function listResumeRevisions(resumeId: string, userId: string, limit = 25): Promise<ResumeRevisionRecord[]> {
  const db = getDatabase();
  const rows = db
    .prepare(
      "SELECT * FROM resume_revisions WHERE resume_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT ?"
    )
    .all(resumeId, userId, Math.max(1, Math.min(100, limit)));
  return rows.map(mapResumeRevisionRow);
}

export async function findResumeRevisionById(
  revisionId: string,
  resumeId: string,
  userId: string
): Promise<ResumeRevisionRecord | null> {
  const db = getDatabase();
  const row = db
    .prepare("SELECT * FROM resume_revisions WHERE id = ? AND resume_id = ? AND user_id = ?")
    .get(revisionId, resumeId, userId);
  return row ? mapResumeRevisionRow(row) : null;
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
// ADMIN AUDIT LOG REPOSITORY (APPEND-ONLY)
// ----------------------------------------------------

export interface InsertAdminAuditInput {
  actorId: string;
  actorEmail: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  result?: "SUCCESS" | "DENIED" | "FAILURE";
  reason?: string;
  requestId?: string;
  ipAddress: string;
  details: string;
  metadata?: Record<string, any>;
}

export async function insertAuditLog(log: InsertAdminAuditInput): Promise<AdminAuditLog> {
  const db = getDatabase();
  const entry: AdminAuditLog = {
    id: generateUUID(),
    actorId: log.actorId || "anonymous",
    actorEmail: log.actorEmail || "",
    actorRole: log.actorRole || "anonymous",
    action: log.action,
    targetType: log.targetType || "system",
    targetId: log.targetId,
    result: log.result || "SUCCESS",
    reason: log.reason,
    requestId: log.requestId || "",
    ipAddress: log.ipAddress || "unknown",
    details: log.details,
    metadata: log.metadata,
    timestamp: new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO admin_audit_logs (
      id, actor_id, actor_email, actor_role, action, target_type, target_id,
      result, reason, request_id, ip_address, details, metadata_json, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.id,
    entry.actorId,
    entry.actorEmail,
    entry.actorRole,
    entry.action,
    entry.targetType,
    entry.targetId ?? null,
    entry.result,
    entry.reason ?? null,
    entry.requestId,
    entry.ipAddress,
    entry.details,
    entry.metadata ? JSON.stringify(entry.metadata) : null,
    entry.timestamp
  );

  await forwardAuditEventToSink(entry);

  return entry;
}

export interface AuditLogFilterOptions {
  limit?: number;
  offset?: number;
  action?: string;
  actorId?: string;
  targetType?: string;
  result?: "SUCCESS" | "DENIED" | "FAILURE";
  search?: string;
}

export async function listAuditLogs(options?: AuditLogFilterOptions): Promise<AdminAuditLog[]> {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];

  if (options?.action) {
    conditions.push("action = ?");
    params.push(options.action);
  }
  if (options?.actorId) {
    conditions.push("actor_id = ?");
    params.push(options.actorId);
  }
  if (options?.targetType) {
    conditions.push("target_type = ?");
    params.push(options.targetType);
  }
  if (options?.result) {
    conditions.push("result = ?");
    params.push(options.result);
  }
  if (options?.search) {
    conditions.push("(actor_email LIKE ? OR action LIKE ? OR details LIKE ? OR target_id LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like, like, like);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = Math.max(1, Math.min(500, Math.floor(options?.limit ?? 100)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));

  const rows = db
    .prepare(`SELECT * FROM admin_audit_logs ${whereSql} ORDER BY timestamp DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  return rows.map(mapAuditLogRow);
}

export async function countAuditLogs(options?: Omit<AuditLogFilterOptions, "limit" | "offset">): Promise<number> {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];

  if (options?.action) {
    conditions.push("action = ?");
    params.push(options.action);
  }
  if (options?.actorId) {
    conditions.push("actor_id = ?");
    params.push(options.actorId);
  }
  if (options?.targetType) {
    conditions.push("target_type = ?");
    params.push(options.targetType);
  }
  if (options?.result) {
    conditions.push("result = ?");
    params.push(options.result);
  }
  if (options?.search) {
    conditions.push("(actor_email LIKE ? OR action LIKE ? OR details LIKE ? OR target_id LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like, like, like);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const row = db.prepare(`SELECT COUNT(*) AS count FROM admin_audit_logs ${whereSql}`).get(...params) as { count: number };
  return row.count;
}

export async function insertAIUsageLog(entry: Omit<AIUsageRecord, "id" | "createdAt">): Promise<AIUsageRecord> {
  const db = getDatabase();
  const record: AIUsageRecord = {
    id: generateUUID(),
    ...entry,
    status: entry.status === "failure" ? "failure" : "success",
    latencyMs: entry.latencyMs ?? 0,
    inputTokens: entry.inputTokens ?? 0,
    outputTokens: entry.outputTokens ?? 0,
    createdAt: new Date().toISOString()
  };

  db.prepare(`
    INSERT INTO ai_usage_logs (
      id, user_id, action, model, estimated_tokens,
      status, latency_ms, input_tokens, output_tokens, error_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.id,
    record.userId,
    record.action,
    record.model,
    record.estimatedTokens,
    record.status ?? "success",
    record.latencyMs ?? 0,
    record.inputTokens ?? 0,
    record.outputTokens ?? 0,
    record.errorCode ?? null,
    record.createdAt
  );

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

// Reset database utility (Super Admin non-production utility; preserves immutable admin_audit_logs!)
export async function resetDatabaseState(preserveAdminId?: string): Promise<void> {
  const db = getDatabase();
  runInTransaction(db, () => {
    db.exec("DELETE FROM ai_usage_logs;");
    db.exec("DELETE FROM sessions;");
    db.exec("DELETE FROM activities;");
    db.exec("DELETE FROM interviews;");
    db.exec("DELETE FROM resume_revisions;");
    db.exec("DELETE FROM resumes;");
    db.exec("DELETE FROM applications;");
    db.exec("DELETE FROM star_stories;");
    db.exec("DELETE FROM password_reset_otps;");
    db.exec("DELETE FROM password_reset_grants;");
    db.exec("DELETE FROM admin_invitations;");
    db.exec("DELETE FROM learning_attempts;");
    db.exec("DELETE FROM learning_lessons;");
    db.exec("DELETE FROM learning_paths;");
    if (preserveAdminId) {
      db.prepare("DELETE FROM users WHERE id != ? AND role != 'super_admin'").run(preserveAdminId);
    } else {
      db.exec("DELETE FROM users WHERE role != 'super_admin';");
    }
  });
}

// ----------------------------------------------------
// RBAC, MFA, INVITATIONS, SETTINGS & ADMIN QUERIES
// ----------------------------------------------------

export async function getPermissionsForRole(roleKey: UserRole): Promise<PermissionKey[]> {
  const db = getDatabase();
  const rows = db
    .prepare("SELECT permission_key FROM role_permissions WHERE role_key = ?")
    .all(roleKey) as Array<{ permission_key: PermissionKey }>;
  return rows.map((r) => r.permission_key);
}

export async function listRolesWithPermissions(): Promise<RoleRecord[]> {
  const db = getDatabase();
  const roles = db.prepare("SELECT * FROM roles ORDER BY rank DESC").all() as Array<any>;
  const mappings = db.prepare("SELECT role_key, permission_key FROM role_permissions").all() as Array<{
    role_key: UserRole;
    permission_key: PermissionKey;
  }>;
  const byRole = new Map<string, PermissionKey[]>();
  for (const m of mappings) {
    const arr = byRole.get(m.role_key) || [];
    arr.push(m.permission_key);
    byRole.set(m.role_key, arr);
  }
  return roles.map((r) => ({
    key: r.key as UserRole,
    name: r.name,
    description: r.description,
    rank: r.rank,
    isSystem: Boolean(r.is_system),
    permissions: byRole.get(r.key) || []
  }));
}

export async function setPermissionsForRole(roleKey: UserRole, permissions: PermissionKey[]): Promise<PermissionKey[]> {
  if (roleKey === "candidate") {
    throw new Error("Cannot assign administrative permissions to candidate role.");
  }
  if (roleKey === "super_admin") {
    throw new Error("Super Admin permissions cannot be reduced or altered.");
  }
  const db = getDatabase();
  runInTransaction(db, () => {
    db.prepare("DELETE FROM role_permissions WHERE role_key = ?").run(roleKey);
    const ins = db.prepare("INSERT OR IGNORE INTO role_permissions (role_key, permission_key) VALUES (?, ?)");
    const unique = Array.from(new Set<PermissionKey>(["admin:access", ...permissions]));
    for (const perm of unique) {
      ins.run(roleKey, perm);
    }
  });
  return getPermissionsForRole(roleKey);
}

export async function assignUserRole(userId: string, roleKey: UserRole, assignedBy: string): Promise<User | null> {
  if (!isValidUserRole(roleKey)) {
    throw new Error("Invalid target role.");
  }
  const db = getDatabase();
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(
      "UPDATE users SET role = ?, token_version = COALESCE(token_version, 0) + 1, updated_at = ? WHERE id = ?"
    ).run(roleKey, now, userId);
    db.prepare("UPDATE sessions SET is_active = 0, logout_time = ?, revoke_reason = 'ROLE_CHANGED' WHERE user_id = ? AND is_active = 1").run(
      now,
      userId
    );
    db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(userId);
    if (roleKey !== "candidate") {
      db.prepare(
        "INSERT INTO user_roles (user_id, role_key, assigned_by, assigned_at) VALUES (?, ?, ?, ?)"
      ).run(userId, roleKey, assignedBy, now);
    }
  });
  return findUserById(userId);
}

export async function countActiveSuperAdmins(): Promise<number> {
  const db = getDatabase();
  const row = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'super_admin' AND account_status = 'active'")
    .get() as { count: number };
  return row.count;
}

export async function getPlatformSettings(): Promise<PlatformSettingsMap> {
  const db = getDatabase();
  const rows = db.prepare("SELECT key, value_json, updated_at, updated_by FROM platform_settings").all() as Array<{
    key: string;
    value_json: string;
    updated_at: string;
    updated_by: string | null;
  }>;
  const map: Record<string, any> = {
    initial_setup_completed: false,
    maintenance_mode: false,
    allow_registration: true,
    require_admin_mfa: false,
    max_failed_logins: 5,
    lockout_minutes: 15,
    ai_daily_user_limit: 100,
    default_ai_model: "gemini-3.5-flash-lite"
  };
  let latestUpdated = "";
  let latestBy = "system";
  for (const r of rows) {
    map[r.key] = parseJsonSafe(r.value_json, map[r.key]);
    if (r.updated_at > latestUpdated) {
      latestUpdated = r.updated_at;
      latestBy = r.updated_by || "system";
    }
  }
  return {
    ...(map as PlatformSettingsMap),
    updatedAt: latestUpdated || undefined,
    updatedBy: latestBy
  };
}

export async function updatePlatformSettings(
  updates: Partial<Omit<PlatformSettingsMap, "initial_setup_completed" | "updatedAt" | "updatedBy">> & {
    initial_setup_completed?: boolean;
  },
  updatedBy: string
): Promise<PlatformSettingsMap> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const allowedKeys = new Set([
    "initial_setup_completed",
    "maintenance_mode",
    "allow_registration",
    "require_admin_mfa",
    "max_failed_logins",
    "lockout_minutes",
    "ai_daily_user_limit",
    "default_ai_model"
  ]);
  const stmt = db.prepare(`
    INSERT INTO platform_settings (key, value_json, updated_at, updated_by)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by
  `);
  runInTransaction(db, () => {
    for (const [k, v] of Object.entries(updates)) {
      if (!allowedKeys.has(k) || v === undefined) continue;
      stmt.run(k, JSON.stringify(v), now, updatedBy);
    }
  });
  return getPlatformSettings();
}

export async function getUserMfa(userId: string): Promise<UserMfaRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM user_mfa WHERE user_id = ?").get(userId) as any;
  if (!row) return null;
  return {
    userId: row.user_id,
    secretEncrypted: row.secret_encrypted,
    recoveryCodesHash: parseJsonSafe<string[]>(row.recovery_codes_hash_json, []),
    enabled: Boolean(row.enabled),
    verifiedAt: row.verified_at ?? undefined,
    updatedAt: row.updated_at
  };
}

export async function upsertUserMfa(record: UserMfaRecord): Promise<void> {
  const db = getDatabase();
  runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO user_mfa (user_id, secret_encrypted, recovery_codes_hash_json, enabled, verified_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        secret_encrypted = excluded.secret_encrypted,
        recovery_codes_hash_json = excluded.recovery_codes_hash_json,
        enabled = excluded.enabled,
        verified_at = excluded.verified_at,
        updated_at = excluded.updated_at
    `).run(
      record.userId,
      record.secretEncrypted,
      JSON.stringify(record.recoveryCodesHash || []),
      record.enabled ? 1 : 0,
      record.verifiedAt ?? null,
      record.updatedAt
    );
    db.prepare("UPDATE users SET mfa_enabled = ?, updated_at = ? WHERE id = ?").run(
      record.enabled ? 1 : 0,
      record.updatedAt,
      record.userId
    );
  });
}

export async function insertAdminInvitation(inv: AdminInvitationRecord): Promise<AdminInvitationRecord> {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO admin_invitations (
      id, email, target_role, token_hash, invited_by, invited_by_email,
      status, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    inv.id,
    inv.email.toLowerCase().trim(),
    inv.targetRole,
    inv.tokenHash,
    inv.invitedBy,
    inv.invitedByEmail,
    inv.status,
    inv.expiresAt,
    inv.createdAt
  );
  return inv;
}

export async function findValidInvitationByTokenHash(tokenHash: string): Promise<AdminInvitationRecord | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const row = db
    .prepare("SELECT * FROM admin_invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?")
    .get(tokenHash, now) as any;
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    targetRole: row.target_role,
    tokenHash: row.token_hash,
    invitedBy: row.invited_by,
    invitedByEmail: row.invited_by_email,
    status: row.status,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at ?? undefined,
    acceptedUserId: row.accepted_user_id ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
    createdAt: row.created_at
  };
}

export async function listAdminInvitations(): Promise<AdminInvitationRecord[]> {
  const db = getDatabase();
  const rows = db.prepare("SELECT * FROM admin_invitations ORDER BY created_at DESC LIMIT 100").all() as any[];
  const now = new Date().toISOString();
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    targetRole: row.target_role,
    tokenHash: "", // never expose stored token hash in lists
    invitedBy: row.invited_by,
    invitedByEmail: row.invited_by_email,
    status: row.status === "pending" && row.expires_at <= now ? "expired" : row.status,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at ?? undefined,
    acceptedUserId: row.accepted_user_id ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
    createdAt: row.created_at
  }));
}

export async function findInvitationById(id: string): Promise<AdminInvitationRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM admin_invitations WHERE id = ?").get(id) as any;
  if (!row) return null;
  const now = new Date().toISOString();
  return {
    id: row.id,
    email: row.email,
    targetRole: row.target_role,
    tokenHash: row.token_hash,
    invitedBy: row.invited_by,
    invitedByEmail: row.invited_by_email,
    status: row.status === "pending" && row.expires_at <= now ? "expired" : row.status,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at ?? undefined,
    acceptedUserId: row.accepted_user_id ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
    createdAt: row.created_at
  };
}

export async function markInvitationAccepted(id: string, acceptedUserId: string): Promise<boolean> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      "UPDATE admin_invitations SET status = 'accepted', accepted_at = ?, accepted_user_id = ? WHERE id = ? AND status = 'pending'"
    )
    .run(now, acceptedUserId, id);
  return res.changes > 0;
}

export async function revokeAdminInvitation(id: string): Promise<boolean> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const res = db
    .prepare("UPDATE admin_invitations SET status = 'revoked', revoked_at = ? WHERE id = ? AND status = 'pending'")
    .run(now, id);
  return res.changes > 0;
}

export async function listUsersAdmin(options: {
  limit?: number;
  offset?: number;
  search?: string;
  role?: string;
  status?: string;
  adminsOnly?: boolean;
  createdAfter?: string;
  lastActiveDays?: number;
  sortBy?: string;
  sortDir?: string;
}): Promise<{ users: User[]; total: number }> {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];
  if (options.search) {
    conditions.push("(email LIKE ? OR full_name LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like);
  }
  if (options.adminsOnly) {
    conditions.push("role != 'candidate'");
  }
  if (options.role && ALL_USER_ROLES.includes(options.role as UserRole)) {
    conditions.push("role = ?");
    params.push(options.role);
  }
  if (options.status && ["active", "inactive", "blocked"].includes(options.status)) {
    conditions.push("account_status = ?");
    params.push(options.status);
  }
  if (options.createdAfter) {
    conditions.push("created_at >= ?");
    params.push(options.createdAfter);
  }
  if (typeof options.lastActiveDays === "number" && options.lastActiveDays > 0) {
    const cutoff = new Date(Date.now() - options.lastActiveDays * 24 * 60 * 60 * 1000).toISOString();
    conditions.push("last_login IS NOT NULL AND last_login >= ?");
    params.push(cutoff);
  }
  const sortColumns: Record<string, string> = {
    createdAt: "created_at",
    lastLogin: "COALESCE(last_login, '')",
    fullName: "full_name COLLATE NOCASE",
    email: "email COLLATE NOCASE",
    role: "role",
    accountStatus: "account_status"
  };
  const orderCol = sortColumns[options.sortBy || ""] || "created_at";
  const orderDir = options.sortDir === "asc" ? "ASC" : "DESC";

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));
  const offset = Math.max(0, Math.floor(options.offset ?? 0));

  const rows = db
    .prepare(`SELECT * FROM users ${whereSql} ORDER BY ${orderCol} ${orderDir} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM users ${whereSql}`).get(...params) as { count: number };
  return { users: rows.map(mapUserRow), total: countRow.count };
}

export async function getUserDetailAdmin(userId: string) {
  const db = getDatabase();
  const user = await findUserById(userId);
  if (!user) return null;

  const interviewsTotal = (
    db.prepare("SELECT COUNT(*) AS count FROM interviews WHERE user_id = ?").get(userId) as { count: number }
  ).count;
  const completedInterviews = (
    db
      .prepare("SELECT COUNT(*) AS count FROM interviews WHERE user_id = ? AND state = 'COMPLETED'")
      .get(userId) as { count: number }
  ).count;
  const avgInterviewScoreRow = db
    .prepare("SELECT AVG(score) AS avgScore FROM interviews WHERE user_id = ? AND state = 'COMPLETED'")
    .get(userId) as { avgScore: number | null };
  const resumesCount = (
    db.prepare("SELECT COUNT(*) AS count FROM resumes WHERE user_id = ?").get(userId) as { count: number }
  ).count;
  const applicationsCount = (
    db.prepare("SELECT COUNT(*) AS count FROM applications WHERE user_id = ?").get(userId) as { count: number }
  ).count;
  const starStoriesCount = (
    db.prepare("SELECT COUNT(*) AS count FROM star_stories WHERE user_id = ?").get(userId) as { count: number }
  ).count;
  const nowIso = new Date().toISOString();
  const activeSessionsCount = (
    db
      .prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = ? AND is_active = 1 AND expires_at > ?")
      .get(userId, nowIso) as { count: number }
  ).count;
  const recentActivities = await listActivitiesByUserId(userId, { limit: 15, offset: 0 });

  return {
    user,
    stats: {
      interviewsTotal,
      completedInterviews,
      avgInterviewScore:
        typeof avgInterviewScoreRow?.avgScore === "number" ? Math.round(avgInterviewScoreRow.avgScore) : null,
      resumesCount,
      applicationsCount,
      starStoriesCount,
      activeSessionsCount
    },
    recentActivities
  };
}

export async function listSessionsAdmin(options?: {
  limit?: number;
  offset?: number;
  activeOnly?: boolean;
  userId?: string;
  search?: string;
}): Promise<{
  sessions: Array<UserSession & { userEmail: string; userRole: UserRole; userName: string }>;
  total: number;
}> {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];
  if (options?.activeOnly) {
    conditions.push("s.is_active = 1 AND s.expires_at > ?");
    params.push(new Date().toISOString());
  }
  if (options?.userId) {
    conditions.push("s.user_id = ?");
    params.push(options.userId);
  }
  if (options?.search && options.search.trim()) {
    conditions.push("(u.email LIKE ? OR u.role LIKE ? OR s.ip_address LIKE ? OR s.browser LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like, like, like);
  }
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = Math.max(1, Math.min(200, Math.floor(options?.limit ?? 50)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));

  const rows = db
    .prepare(
      `SELECT s.*, u.email AS user_email, u.role AS user_role, u.full_name AS user_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       ${whereSql}
       ORDER BY s.login_time DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as any[];
  const countRow = db
    .prepare(`SELECT COUNT(*) AS count FROM sessions s JOIN users u ON u.id = s.user_id ${whereSql}`)
    .get(...params) as { count: number };

  return {
    sessions: rows.map((row) => ({
      ...mapSessionRow(row),
      refreshTokenHash: "",
      userEmail: row.user_email,
      userRole: normalizeStoredRole(row.user_role),
      userName: row.user_name
    })),
    total: countRow.count
  };
}

export async function getAdminOverviewStats() {
  const db = getDatabase();
  const nowIso = new Date().toISOString();
  const dayAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const totalUsers = (db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }).count;
  const activeUsers = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE account_status = 'active'").get() as { count: number }
  ).count;
  const newRegistrations24h = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE created_at > ?").get(dayAgoIso) as { count: number }
  ).count;
  const newRegistrations7d = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE created_at > ?").get(weekAgoIso) as { count: number }
  ).count;
  const activeAdmins = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role != 'candidate' AND account_status = 'active'").get() as {
      count: number;
    }
  ).count;
  const suspendedUsers = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE account_status != 'active'").get() as { count: number }
  ).count;
  const activeSessions = (
    db.prepare("SELECT COUNT(*) AS count FROM sessions WHERE is_active = 1 AND expires_at > ?").get(nowIso) as {
      count: number;
    }
  ).count;
  const interviewsCount = (db.prepare("SELECT COUNT(*) AS count FROM interviews").get() as { count: number }).count;
  const activeInterviewsCount = (
    db.prepare("SELECT COUNT(*) AS count FROM interviews WHERE state NOT IN ('COMPLETED', 'CANCELLED')").get() as {
      count: number;
    }
  ).count;
  const completedInterviewsCount = (
    db.prepare("SELECT COUNT(*) AS count FROM interviews WHERE state = 'COMPLETED'").get() as { count: number }
  ).count;
  const resumesCount = (db.prepare("SELECT COUNT(*) AS count FROM resumes").get() as { count: number }).count;
  const aiCalls24h = (
    db.prepare("SELECT COUNT(*) AS count FROM ai_usage_logs WHERE created_at > ?").get(dayAgoIso) as { count: number }
  ).count;
  const aiFailures24hRow = db
    .prepare(
      "SELECT COUNT(*) AS failedCalls, COALESCE(AVG(NULLIF(latency_ms, 0)), 0) AS avgLatency FROM ai_usage_logs WHERE created_at > ?"
    )
    .get(dayAgoIso) as { failedCalls: number; avgLatency: number };
  const failedAiCalls24h = (
    db
      .prepare("SELECT COUNT(*) AS count FROM ai_usage_logs WHERE status = 'failure' AND created_at > ?")
      .get(dayAgoIso) as { count: number }
  ).count;
  const avgInterviewScoreRow = db
    .prepare("SELECT AVG(score) AS avgScore FROM interviews WHERE state = 'COMPLETED'")
    .get() as { avgScore: number | null };
  const aiUsage7d = db
    .prepare(
      "SELECT COUNT(*) AS calls, COALESCE(SUM(estimated_tokens), 0) AS tokens FROM ai_usage_logs WHERE created_at > ?"
    )
    .get(weekAgoIso) as { calls: number; tokens: number };
  const aiDailyRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS calls, COALESCE(SUM(estimated_tokens), 0) AS tokens
       FROM ai_usage_logs
       WHERE created_at > ?
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC`
    )
    .all(weekAgoIso) as Array<{ day: string; calls: number; tokens: number }>;

  const ragDocsCount = (db.prepare("SELECT COUNT(*) AS count FROM rag_documents").get() as { count: number }).count;
  const denied24h = (
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE result IN ('DENIED', 'FAILURE') AND timestamp > ?")
      .get(dayAgoIso) as { count: number }
  ).count;

  const roleBreakdown = db
    .prepare("SELECT role, COUNT(*) AS count FROM users GROUP BY role")
    .all() as Array<{ role: string; count: number }>;

  return {
    totalUsers,
    activeUsers,
    newRegistrations24h,
    newRegistrations7d,
    activeAdmins,
    suspendedUsers,
    activeSessions,
    interviewsCount,
    activeInterviewsCount,
    completedInterviewsCount,
    avgInterviewScore:
      typeof avgInterviewScoreRow?.avgScore === "number" ? Math.round(avgInterviewScoreRow.avgScore) : null,
    resumesCount,
    aiCalls24h,
    failedAiCalls24h,
    avgAiLatencyMs24h: Math.round(aiFailures24hRow?.avgLatency || 0),
    aiCalls7d: aiUsage7d.calls,
    aiTokens7d: aiUsage7d.tokens,
    aiDailySeries: aiDailyRows,
    ragDocsCount,
    deniedOrFailed24h: denied24h,
    roleBreakdown
  };
}

export async function getSecurityPostureSummary() {
  const db = getDatabase();
  const nowIso = new Date().toISOString();
  const dayAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const totalAdmins = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role != 'candidate'").get() as { count: number }
  ).count;
  const adminsWithMfa = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role != 'candidate' AND mfa_enabled = 1").get() as {
      count: number;
    }
  ).count;
  const lockedAccounts = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE locked_until IS NOT NULL AND locked_until > ?").get(nowIso) as {
      count: number;
    }
  ).count;
  const passwordResetPending = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE password_reset_required = 1").get() as { count: number }
  ).count;
  const failedLogins24h = (
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action IN ('LOGIN_FAILED', 'ADMIN_LOGIN_FAILED', 'MFA_FAILED') AND timestamp > ?")
      .get(dayAgoIso) as { count: number }
  ).count;
  const deniedAuthz24h = (
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'AUTHZ_DENIED' AND timestamp > ?")
      .get(dayAgoIso) as { count: number }
  ).count;
  const tokenReuseAlerts7d = (
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_audit_logs WHERE action = 'REFRESH_TOKEN_REUSE_DETECTED' AND timestamp > ?")
      .get(weekAgoIso) as { count: number }
  ).count;
  const pendingInvitations = (
    db
      .prepare("SELECT COUNT(*) AS count FROM admin_invitations WHERE status = 'pending' AND expires_at > ?")
      .get(nowIso) as { count: number }
  ).count;

  return {
    totalAdmins,
    adminsWithMfa,
    lockedAccounts,
    passwordResetPending,
    failedLogins24h,
    deniedAuthz24h,
    tokenReuseAlerts7d,
    pendingInvitations
  };
}

export async function getAIUsageSummary(days = 7) {
  const db = getDatabase();
  const clampedDays = Math.max(1, Math.min(90, Math.floor(days)));
  const cutoffIso = new Date(Date.now() - clampedDays * 24 * 60 * 60 * 1000).toISOString();

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS totalCalls,
              SUM(CASE WHEN status = 'failure' THEN 1 ELSE 0 END) AS failedCalls,
              COALESCE(SUM(estimated_tokens), 0) AS totalTokens,
              COALESCE(SUM(input_tokens), 0) AS inputTokens,
              COALESCE(SUM(output_tokens), 0) AS outputTokens,
              COALESCE(AVG(NULLIF(latency_ms, 0)), 0) AS avgLatencyMs
       FROM ai_usage_logs WHERE created_at > ?`
    )
    .get(cutoffIso) as {
      totalCalls: number;
      failedCalls: number | null;
      totalTokens: number;
      inputTokens: number;
      outputTokens: number;
      avgLatencyMs: number;
    };

  const byAction = db
    .prepare(
      `SELECT action,
              COUNT(*) AS calls,
              SUM(CASE WHEN status = 'failure' THEN 1 ELSE 0 END) AS failedCalls,
              COALESCE(SUM(estimated_tokens), 0) AS tokens,
              COALESCE(AVG(NULLIF(latency_ms, 0)), 0) AS avgLatencyMs
       FROM ai_usage_logs WHERE created_at > ? GROUP BY action ORDER BY calls DESC`
    )
    .all(cutoffIso) as Array<{ action: string; calls: number; failedCalls: number | null; tokens: number; avgLatencyMs: number }>;

  const byModel = db
    .prepare(
      `SELECT model,
              COUNT(*) AS calls,
              SUM(CASE WHEN status = 'failure' THEN 1 ELSE 0 END) AS failedCalls,
              COALESCE(SUM(estimated_tokens), 0) AS tokens,
              COALESCE(AVG(NULLIF(latency_ms, 0)), 0) AS avgLatencyMs
       FROM ai_usage_logs WHERE created_at > ? GROUP BY model ORDER BY calls DESC`
    )
    .all(cutoffIso) as Array<{ model: string; calls: number; failedCalls: number | null; tokens: number; avgLatencyMs: number }>;

  const dailySeries = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day,
              COUNT(*) AS calls,
              SUM(CASE WHEN status = 'failure' THEN 1 ELSE 0 END) AS failedCalls,
              COALESCE(SUM(estimated_tokens), 0) AS tokens
       FROM ai_usage_logs
       WHERE created_at > ?
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC`
    )
    .all(cutoffIso) as Array<{ day: string; calls: number; failedCalls: number | null; tokens: number }>;

  const topUsers = db
    .prepare(
      `SELECT l.user_id AS userId,
              u.email AS email,
              COUNT(*) AS calls,
              SUM(CASE WHEN l.status = 'failure' THEN 1 ELSE 0 END) AS failedCalls,
              COALESCE(SUM(l.estimated_tokens), 0) AS tokens
       FROM ai_usage_logs l
       JOIN users u ON u.id = l.user_id
       WHERE l.created_at > ?
       GROUP BY l.user_id
       ORDER BY calls DESC LIMIT 10`
    )
    .all(cutoffIso) as Array<{ userId: string; email: string; calls: number; failedCalls: number | null; tokens: number }>;

  const totalCalls = totals.totalCalls || 0;
  const failedCalls = Number(totals.failedCalls || 0);
  const errorRate = totalCalls > 0 ? Math.round((failedCalls / totalCalls) * 10000) / 100 : 0;

  return {
    windowDays: clampedDays,
    totalCalls,
    failedCalls,
    errorRate,
    avgLatencyMs: Math.round(totals.avgLatencyMs || 0),
    totalTokens: totals.totalTokens,
    inputTokens: totals.inputTokens,
    outputTokens: totals.outputTokens,
    byAction: byAction.map((a) => ({
      action: a.action,
      calls: a.calls,
      failedCalls: Number(a.failedCalls || 0),
      tokens: a.tokens,
      avgLatencyMs: Math.round(a.avgLatencyMs || 0)
    })),
    byModel: byModel.map((m) => ({
      model: m.model,
      calls: m.calls,
      failedCalls: Number(m.failedCalls || 0),
      tokens: m.tokens,
      avgLatencyMs: Math.round(m.avgLatencyMs || 0)
    })),
    dailySeries: dailySeries.map((d) => ({
      day: d.day,
      calls: d.calls,
      failedCalls: Number(d.failedCalls || 0),
      tokens: d.tokens
    })),
    topUsers: topUsers.map((u) => ({
      userId: u.userId,
      email: u.email,
      calls: u.calls,
      failedCalls: Number(u.failedCalls || 0),
      tokens: u.tokens
    }))
  };
}

export async function listRagDocumentsAdmin(options?: { limit?: number; offset?: number }) {
  const db = getDatabase();
  const limit = Math.max(1, Math.min(200, Math.floor(options?.limit ?? 50)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));

  const rows = db
    .prepare(
      `SELECT d.id, d.owner_id, u.email AS owner_email, d.title, d.character_count, d.chunk_count, d.metadata_json, d.created_at
       FROM rag_documents d
       LEFT JOIN users u ON u.id = d.owner_id
       ORDER BY d.created_at DESC LIMIT ? OFFSET ?`
    )
    .all(limit, offset) as any[];

  const totals = db
    .prepare(
      "SELECT COUNT(*) AS docCount, COALESCE(SUM(chunk_count), 0) AS chunkCount FROM rag_documents"
    )
    .get() as { docCount: number; chunkCount: number };

  return {
    documents: rows.map((r) => ({
      id: r.id,
      ownerId: r.owner_id,
      ownerEmail: r.owner_email || "global",
      title: r.title,
      characterCount: r.character_count,
      chunkCount: r.chunk_count,
      metadata: parseJsonSafe(r.metadata_json, {}),
      createdAt: r.created_at
    })),
    totalDocuments: totals.docCount,
    totalChunks: totals.chunkCount
  };
}

export async function listInterviewsMetadataAdmin(options?: {
  limit?: number;
  offset?: number;
  search?: string;
  state?: string;
}) {
  const db = getDatabase();
  const limit = Math.max(1, Math.min(200, Math.floor(options?.limit ?? 50)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];
  if (options?.search && options.search.trim()) {
    conditions.push("(i.company LIKE ? OR i.role LIKE ? OR u.email LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like, like);
  }
  if (options?.state && options.state.trim()) {
    conditions.push("i.state = ?");
    params.push(options.state.trim().toUpperCase());
  }
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT i.id, i.user_id, u.email AS user_email, i.company, i.role, i.difficulty, i.persona,
              i.state, i.score, i.time_taken, i.questions_json, i.answers_json, i.evaluation_json, i.created_at
       FROM interviews i
       JOIN users u ON u.id = i.user_id
       ${whereSql}
       ORDER BY i.created_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as any[];
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS count FROM interviews i JOIN users u ON u.id = i.user_id ${whereSql}`)
      .get(...params) as { count: number }
  ).count;

  const summaryRow = db
    .prepare(
      `SELECT COUNT(*) AS totalCount,
              SUM(CASE WHEN state = 'COMPLETED' THEN 1 ELSE 0 END) AS completedCount,
              SUM(CASE WHEN state NOT IN ('COMPLETED', 'CANCELLED') THEN 1 ELSE 0 END) AS activeCount,
              SUM(CASE WHEN state = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelledCount,
              SUM(CASE WHEN state = 'COMPLETED' AND (evaluation_json IS NULL OR evaluation_json = '{}' OR length(evaluation_json) < 10) THEN 1 ELSE 0 END) AS incompleteEvalCount,
              AVG(CASE WHEN state = 'COMPLETED' THEN score ELSE NULL END) AS avgScore
       FROM interviews`
    )
    .get() as {
      totalCount: number;
      completedCount: number | null;
      activeCount: number | null;
      cancelledCount: number | null;
      incompleteEvalCount: number | null;
      avgScore: number | null;
    };

  const totalCount = summaryRow.totalCount || 0;
  const completedCount = Number(summaryRow.completedCount || 0);

  return {
    interviews: rows.map((r) => {
      const qs = parseJsonSafe<any[]>(r.questions_json, []);
      const ans = parseJsonSafe<any[]>(r.answers_json, []);
      const ev = parseJsonSafe<Record<string, any>>(r.evaluation_json, {});
      const hasEvaluation = Boolean(ev && typeof ev.overallRating === "string" && ev.overallRating.length > 0);
      const evaluationIssue =
        r.state === "COMPLETED" && !hasEvaluation
          ? "Missing evaluation payload"
          : r.state === "COMPLETED" && ans.length === 0
          ? "Completed with 0 recorded answers"
          : undefined;
      return {
        id: r.id,
        userId: r.user_id,
        userEmail: r.user_email,
        company: r.company,
        role: r.role,
        difficulty: r.difficulty,
        persona: r.persona,
        state: r.state,
        score: r.score,
        timeTaken: r.time_taken,
        questionsCount: qs.length,
        answersCount: ans.length,
        hasEvaluation,
        evaluationRating: ev?.overallRating || null,
        evaluationIssue,
        createdAt: r.created_at
      };
    }),
    total,
    summary: {
      totalCount,
      completedCount,
      activeCount: Number(summaryRow.activeCount || 0),
      cancelledCount: Number(summaryRow.cancelledCount || 0),
      incompleteEvalCount: Number(summaryRow.incompleteEvalCount || 0),
      completionRate: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      avgScore: typeof summaryRow.avgScore === "number" ? Math.round(summaryRow.avgScore) : null
    }
  };
}

export async function listResumesMetadataAdmin(options?: {
  limit?: number;
  offset?: number;
  search?: string;
  format?: string;
}) {
  const db = getDatabase();
  const limit = Math.max(1, Math.min(200, Math.floor(options?.limit ?? 50)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];
  if (options?.search && options.search.trim()) {
    conditions.push("(r.resume_name LIKE ? OR r.target_role LIKE ? OR u.email LIKE ?)");
    const like = `%${options.search.trim()}%`;
    params.push(like, like, like);
  }
  if (options?.format && options.format.trim()) {
    conditions.push("r.original_format = ?");
    params.push(options.format.trim().toLowerCase());
  }
  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT r.id, r.user_id, u.email AS user_email, r.resume_name, r.file_size, r.file_mime_type,
              r.original_format, r.original_storage_key, r.edited_storage_key, r.last_export_format, r.last_exported_at,
              r.ats_score, r.match_score, r.target_role, length(COALESCE(r.parsed_content, '')) AS parsed_len, r.created_at
       FROM resumes r
       JOIN users u ON u.id = r.user_id
       ${whereSql}
       ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as any[];
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS count FROM resumes r JOIN users u ON u.id = r.user_id ${whereSql}`)
      .get(...params) as { count: number }
  ).count;

  const summaryRow = db
    .prepare(
      `SELECT COUNT(*) AS totalCount,
              AVG(ats_score) AS avgAtsScore,
              SUM(CASE WHEN length(COALESCE(parsed_content, '')) < 50 THEN 1 ELSE 0 END) AS incompleteParseCount,
              SUM(CASE WHEN edited_storage_key IS NOT NULL OR last_exported_at IS NOT NULL THEN 1 ELSE 0 END) AS editedOrExportedCount
       FROM resumes`
    )
    .get() as {
      totalCount: number;
      avgAtsScore: number | null;
      incompleteParseCount: number | null;
      editedOrExportedCount: number | null;
    };

  return {
    resumes: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userEmail: r.user_email,
      resumeName: r.resume_name,
      fileSize: r.file_size,
      fileMimeType: r.file_mime_type,
      originalFormat: r.original_format || null,
      hasOriginalStorage: Boolean(r.original_storage_key),
      hasEditedStorage: Boolean(r.edited_storage_key),
      lastExportFormat: r.last_export_format || null,
      lastExportedAt: r.last_exported_at || null,
      parsingStatus: Number(r.parsed_len || 0) >= 50 ? "parsed" : "incomplete",
      atsScore: r.ats_score,
      matchScore: r.match_score ?? undefined,
      targetRole: r.target_role ?? undefined,
      createdAt: r.created_at
    })),
    total,
    summary: {
      totalCount: summaryRow.totalCount || 0,
      avgAtsScore: typeof summaryRow.avgAtsScore === "number" ? Math.round(summaryRow.avgAtsScore) : null,
      incompleteParseCount: Number(summaryRow.incompleteParseCount || 0),
      editedOrExportedCount: Number(summaryRow.editedOrExportedCount || 0)
    }
  };
}

// ----------------------------------------------------
// PASSWORD RESET OTP & SINGLE-USE GRANT REPOSITORY
// ----------------------------------------------------

export function computeOtpHmac(userId: string, email: string, otp: string): string {
  const cleanEmail = email.toLowerCase().trim();
  return crypto
    .createHmac("sha256", ENV.OTP_HMAC_SECRET)
    .update(`${userId}:${cleanEmail}:${otp.trim()}`)
    .digest("hex");
}

export async function isPasswordResetOtpInCooldown(userId: string, cooldownSeconds = 60): Promise<boolean> {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT created_at FROM password_reset_otps
       WHERE user_id = ? AND invalidated_at IS NULL AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as { created_at?: string } | undefined;

  if (!row?.created_at) return false;
  const ageMs = Date.now() - new Date(row.created_at).getTime();
  return ageMs >= 0 && ageMs < cooldownSeconds * 1000;
}

export async function issuePasswordResetOtp(params: {
  userId: string;
  email: string;
  otp: string;
  ttlMinutes?: number;
  requestIp: string;
  userAgent?: string;
}): Promise<{ otpId: string; expiresAt: string; resendCount: number }> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const ttlMs = Math.max(5, Math.min(10, params.ttlMinutes ?? 8)) * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const cleanEmail = params.email.toLowerCase().trim();
  const otpHmac = computeOtpHmac(params.userId, cleanEmail, params.otp);
  const otpId = generateUUID();

  return runInTransaction(db, () => {
    const priorCountRow = db
      .prepare("SELECT COUNT(*) AS count FROM password_reset_otps WHERE user_id = ? AND created_at >= ?")
      .get(params.userId, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) as { count: number };

    // Invalidate all outstanding OTPs & unused grants for this account
    db.prepare(
      "UPDATE password_reset_otps SET invalidated_at = ? WHERE user_id = ? AND consumed_at IS NULL AND invalidated_at IS NULL"
    ).run(now, params.userId);
    db.prepare(
      "UPDATE password_reset_grants SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL"
    ).run(now, params.userId);

    const resendCount = (priorCountRow?.count || 0) + 1;
    db.prepare(
      `INSERT INTO password_reset_otps (
         id, user_id, email, otp_hmac, created_at, expires_at,
         attempt_count, resend_count, request_ip, user_agent
       ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    ).run(
      otpId,
      params.userId,
      cleanEmail,
      otpHmac,
      now,
      expiresAt,
      resendCount,
      params.requestIp || "unknown",
      (params.userAgent || "").slice(0, 300)
    );

    return { otpId, expiresAt, resendCount };
  });
}

export async function invalidatePasswordResetOtp(otpId: string): Promise<void> {
  const db = getDatabase();
  const now = new Date().toISOString();
  db.prepare("UPDATE password_reset_otps SET invalidated_at = ? WHERE id = ? AND consumed_at IS NULL").run(now, otpId);
}

export async function verifyAndConsumeResetOtp(params: {
  email: string;
  otp: string;
  requestIp: string;
}): Promise<{ ok: true; grantToken: string; userId: string } | { ok: false }> {
  const db = getDatabase();
  const cleanEmail = params.email.toLowerCase().trim();
  const cleanOtp = params.otp.trim();
  const now = new Date().toISOString();

  if (!/^\d{8}$/.test(cleanOtp)) {
    return { ok: false };
  }

  return runInTransaction(db, () => {
    const row = db
      .prepare(
        `SELECT * FROM password_reset_otps
         WHERE email = ? AND consumed_at IS NULL AND invalidated_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(cleanEmail) as Record<string, any> | undefined;

    if (!row) {
      return { ok: false };
    }

    if (row.expires_at <= now || Number(row.attempt_count || 0) >= 5) {
      db.prepare("UPDATE password_reset_otps SET invalidated_at = ? WHERE id = ?").run(now, row.id);
      return { ok: false };
    }

    const expectedHmac = computeOtpHmac(row.user_id, cleanEmail, cleanOtp);
    const storedBuf = Buffer.from(String(row.otp_hmac || ""), "hex");
    const candidateBuf = Buffer.from(expectedHmac, "hex");
    const matched =
      storedBuf.length > 0 &&
      storedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(storedBuf, candidateBuf);

    if (!matched) {
      const nextAttempts = Number(row.attempt_count || 0) + 1;
      db.prepare(
        `UPDATE password_reset_otps
         SET attempt_count = ?, invalidated_at = CASE WHEN ? >= 5 THEN ? ELSE invalidated_at END
         WHERE id = ?`
      ).run(nextAttempts, nextAttempts, now, row.id);
      return { ok: false };
    }

    const consumeRes = db
      .prepare(
        `UPDATE password_reset_otps
         SET consumed_at = ?
         WHERE id = ? AND consumed_at IS NULL AND invalidated_at IS NULL AND attempt_count < 5`
      )
      .run(now, row.id);

    if (Number(consumeRes.changes || 0) === 0) {
      return { ok: false };
    }

    const rawGrantToken = crypto.randomBytes(32).toString("hex");
    const grantHash = crypto.createHash("sha256").update(rawGrantToken).digest("hex");
    const grantExpires = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min single-use grant

    db.prepare(
      `INSERT INTO password_reset_grants (
         id, user_id, otp_id, grant_hash, created_at, expires_at, request_ip
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(generateUUID(), row.user_id, row.id, grantHash, now, grantExpires, params.requestIp || "unknown");

    return {
      ok: true,
      grantToken: rawGrantToken,
      userId: row.user_id
    };
  });
}

export async function consumePasswordResetGrant(rawGrantToken: string): Promise<{ userId: string } | null> {
  if (!rawGrantToken || rawGrantToken.trim().length < 16) return null;
  const db = getDatabase();
  const grantHash = crypto.createHash("sha256").update(rawGrantToken.trim()).digest("hex");
  const now = new Date().toISOString();

  return runInTransaction(db, () => {
    const grant = db
      .prepare(
        `SELECT id, user_id FROM password_reset_grants
         WHERE grant_hash = ? AND consumed_at IS NULL AND expires_at > ?`
      )
      .get(grantHash, now) as { id: string; user_id: string } | undefined;

    if (!grant) return null;

    const res = db
      .prepare("UPDATE password_reset_grants SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL")
      .run(now, grant.id);
    if (Number(res.changes || 0) === 0) return null;

    // Invalidate all remaining unconsumed grants for user
    db.prepare("UPDATE password_reset_grants SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL").run(
      now,
      grant.user_id
    );

    return { userId: grant.user_id };
  });
}

// ----------------------------------------------------
// LEARN FROM SCRATCH PATHS, LESSONS & ATTEMPTS
// ----------------------------------------------------

function mapLearningPathRow(row: any): LearningPathRecord {
  return {
    id: row.id,
    userId: row.user_id,
    topic: row.topic,
    startingLevel: (row.starting_level || "absolute_beginner") as LearningStartingLevel,
    goal: row.goal || "",
    summary: row.summary || "",
    modulesOutline: parseJsonSafe<LearningModuleOutline[]>(row.modules_outline_json, []),
    progressPercent: typeof row.progress_percent === "number" ? row.progress_percent : 0,
    currentModuleIndex: typeof row.current_module_index === "number" ? row.current_module_index : 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapLearningLessonRow(row: any): LearningLessonRecord {
  const parsedContent = parseJsonSafe<LearningLessonContent | null>(row.lesson_json, null);
  const hasContent =
    parsedContent &&
    typeof parsedContent.plainIntuition === "string" &&
    parsedContent.plainIntuition.trim().length > 0;
  return {
    id: row.id,
    pathId: row.path_id,
    userId: row.user_id,
    moduleIndex: Number(row.module_index || 0),
    title: row.title,
    status: (row.status || "not_started") as LearningLessonStatus,
    lessonContent: hasContent ? parsedContent : null,
    bestScore: typeof row.best_score === "number" ? row.best_score : 0,
    attemptsCount: typeof row.attempts_count === "number" ? row.attempts_count : 0,
    completedAt: row.completed_at ?? undefined,
    updatedAt: row.updated_at
  };
}

function mapLearningAttemptRow(row: any): LearningAttemptRecord {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    pathId: row.path_id,
    userId: row.user_id,
    promptIndex: Number(row.prompt_index || 0),
    promptText: row.prompt_text,
    userAnswer: row.user_answer,
    aiFeedback: parseJsonSafe<LearningAttemptFeedback>(row.ai_feedback_json, {
      score: Number(row.score || 0),
      isCorrect: Number(row.score || 0) >= 75,
      conceptGaps: [],
      socraticHint: "",
      modelExplanation: ""
    }),
    score: Number(row.score || 0),
    createdAt: row.created_at
  };
}

export async function insertLearningPathWithModules(params: {
  userId: string;
  topic: string;
  startingLevel: LearningStartingLevel;
  goal: string;
  summary: string;
  modulesOutline: LearningModuleOutline[];
}): Promise<{ path: LearningPathRecord; lessons: LearningLessonRecord[] }> {
  const db = getDatabase();
  const pathId = generateUUID();
  const now = new Date().toISOString();

  return runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO learning_paths (
         id, user_id, topic, starting_level, goal, summary,
         modules_outline_json, progress_percent, current_module_index, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      pathId,
      params.userId,
      params.topic,
      params.startingLevel,
      params.goal,
      params.summary,
      JSON.stringify(params.modulesOutline),
      now,
      now
    );

    const insertLessonStmt = db.prepare(
      `INSERT INTO learning_lessons (
         id, path_id, user_id, module_index, title, status,
         lesson_json, best_score, attempts_count, completed_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'not_started', '{}', 0, 0, NULL, ?)`
    );

    const lessons: LearningLessonRecord[] = [];
    for (const mod of params.modulesOutline) {
      const lessonId = generateUUID();
      insertLessonStmt.run(lessonId, pathId, params.userId, mod.moduleIndex, mod.title, now);
      lessons.push({
        id: lessonId,
        pathId,
        userId: params.userId,
        moduleIndex: mod.moduleIndex,
        title: mod.title,
        status: "not_started",
        lessonContent: null,
        bestScore: 0,
        attemptsCount: 0,
        updatedAt: now
      });
    }

    const row = db.prepare("SELECT * FROM learning_paths WHERE id = ?").get(pathId);
    return {
      path: mapLearningPathRow(row),
      lessons
    };
  });
}

export async function listLearningPathsByUserId(userId: string): Promise<LearningPathRecord[]> {
  const db = getDatabase();
  const rows = db
    .prepare("SELECT * FROM learning_paths WHERE user_id = ? ORDER BY updated_at DESC")
    .all(userId);
  return rows.map(mapLearningPathRow);
}

export async function findLearningPathWithLessonsForUser(
  pathId: string,
  userId: string
): Promise<{ path: LearningPathRecord; lessons: LearningLessonRecord[] } | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM learning_paths WHERE id = ? AND user_id = ?").get(pathId, userId);
  if (!row) return null;
  const lessonRows = db
    .prepare("SELECT * FROM learning_lessons WHERE path_id = ? AND user_id = ? ORDER BY module_index ASC")
    .all(pathId, userId);
  return {
    path: mapLearningPathRow(row),
    lessons: lessonRows.map(mapLearningLessonRow)
  };
}

export async function deleteLearningPathForUser(pathId: string, userId: string): Promise<boolean> {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM learning_paths WHERE id = ? AND user_id = ?").run(pathId, userId);
  return Number(res.changes || 0) > 0;
}

export async function findLearningLessonByIdForUser(
  lessonId: string,
  userId: string
): Promise<LearningLessonRecord | null> {
  const db = getDatabase();
  const row = db.prepare("SELECT * FROM learning_lessons WHERE id = ? AND user_id = ?").get(lessonId, userId);
  return row ? mapLearningLessonRow(row) : null;
}

export async function findLearningLessonByPathAndIndexForUser(
  pathId: string,
  moduleIndex: number,
  userId: string
): Promise<LearningLessonRecord | null> {
  const db = getDatabase();
  const row = db
    .prepare("SELECT * FROM learning_lessons WHERE path_id = ? AND module_index = ? AND user_id = ?")
    .get(pathId, moduleIndex, userId);
  return row ? mapLearningLessonRow(row) : null;
}

export async function saveGeneratedLessonContentForUser(
  lessonId: string,
  userId: string,
  content: LearningLessonContent
): Promise<LearningLessonRecord | null> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `UPDATE learning_lessons
       SET lesson_json = ?,
           status = CASE WHEN status = 'not_started' THEN 'in_progress' ELSE status END,
           updated_at = ?
       WHERE id = ? AND user_id = ?`
    )
    .run(JSON.stringify(content), now, lessonId, userId);
  if (Number(res.changes || 0) === 0) return null;
  return findLearningLessonByIdForUser(lessonId, userId);
}

export async function recordLearningAttemptAndProgress(params: {
  lessonId: string;
  pathId: string;
  userId: string;
  promptIndex: number;
  promptText: string;
  userAnswer: string;
  feedback: LearningAttemptFeedback;
}): Promise<{
  attempt: LearningAttemptRecord;
  lesson: LearningLessonRecord;
  path: LearningPathRecord;
}> {
  const db = getDatabase();
  const attemptId = generateUUID();
  const now = new Date().toISOString();
  const score = Math.max(0, Math.min(100, Math.round(params.feedback.score)));

  return runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO learning_attempts (
         id, lesson_id, path_id, user_id, prompt_index, prompt_text, user_answer, ai_feedback_json, score, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      attemptId,
      params.lessonId,
      params.pathId,
      params.userId,
      params.promptIndex,
      params.promptText,
      params.userAnswer,
      JSON.stringify(params.feedback),
      score,
      now
    );

    const existingLesson = db
      .prepare("SELECT * FROM learning_lessons WHERE id = ? AND user_id = ?")
      .get(params.lessonId, params.userId) as any;
    const prevBest = Number(existingLesson?.best_score || 0);
    const nextBest = Math.max(prevBest, score);
    const nextStatus: LearningLessonStatus = nextBest >= 75 ? "mastered" : "in_progress";
    const completedAt = nextStatus === "mastered" ? (existingLesson?.completed_at || now) : existingLesson?.completed_at || null;

    db.prepare(
      `UPDATE learning_lessons
       SET best_score = ?,
           attempts_count = attempts_count + 1,
           status = ?,
           completed_at = ?,
           updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(nextBest, nextStatus, completedAt, now, params.lessonId, params.userId);

    const allLessons = db
      .prepare("SELECT module_index, status FROM learning_lessons WHERE path_id = ? AND user_id = ? ORDER BY module_index ASC")
      .all(params.pathId, params.userId) as Array<{ module_index: number; status: string }>;
    const masteredCount = allLessons.filter((l) => l.status === "mastered").length;
    const progressPercent = allLessons.length > 0 ? Math.round((masteredCount / allLessons.length) * 100) : 0;
    const nextIncomplete = allLessons.find((l) => l.status !== "mastered");
    const currentModuleIndex = nextIncomplete
      ? Number(nextIncomplete.module_index)
      : Math.max(0, allLessons.length - 1);

    db.prepare(
      `UPDATE learning_paths
       SET progress_percent = ?,
           current_module_index = ?,
           updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(progressPercent, currentModuleIndex, now, params.pathId, params.userId);

    const attemptRow = db.prepare("SELECT * FROM learning_attempts WHERE id = ?").get(attemptId);
    const lessonRow = db.prepare("SELECT * FROM learning_lessons WHERE id = ?").get(params.lessonId);
    const pathRow = db.prepare("SELECT * FROM learning_paths WHERE id = ?").get(params.pathId);

    return {
      attempt: mapLearningAttemptRow(attemptRow),
      lesson: mapLearningLessonRow(lessonRow),
      path: mapLearningPathRow(pathRow)
    };
  });
}

export async function listLearningAttemptsByLessonForUser(
  lessonId: string,
  userId: string
): Promise<LearningAttemptRecord[]> {
  const db = getDatabase();
  const rows = db
    .prepare("SELECT * FROM learning_attempts WHERE lesson_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(lessonId, userId);
  return rows.map(mapLearningAttemptRow);
}

export async function getLearningSummaryByUserId(userId: string): Promise<LearningSummary> {
  const db = getDatabase();
  const pathCountRow = db
    .prepare("SELECT COUNT(*) AS count FROM learning_paths WHERE user_id = ?")
    .get(userId) as { count: number };
  const lessonAggRow = db
    .prepare(
      `SELECT COUNT(*) AS total_count,
              SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count,
              AVG(CASE WHEN attempts_count > 0 THEN best_score ELSE NULL END) AS avg_score
       FROM learning_lessons
       WHERE user_id = ?`
    )
    .get(userId) as { total_count: number; mastered_count: number | null; avg_score: number | null };

  return {
    activePathsCount: Number(pathCountRow?.count || 0),
    masteredLessonsCount: Number(lessonAggRow?.mastered_count || 0),
    totalLessonsCount: Number(lessonAggRow?.total_count || 0),
    averageMasteryScore:
      typeof lessonAggRow?.avg_score === "number" && Number.isFinite(lessonAggRow.avg_score)
        ? Math.round(lessonAggRow.avg_score)
        : null
  };
}
