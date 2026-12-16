import fs from "fs";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Response } from "express";
import { z } from "zod";
import {
  listUsersAdmin,
  getUserDetailAdmin,
  findUserById,
  findUserByEmail,
  findSessionById,
  updateUserById,
  deleteUserById,
  incrementUserTokenVersion,
  revokeSessionById,
  revokeAllUserSessions,
  listAllActivities,
  countAllActivities,
  insertAuditLog,
  listAuditLogs,
  countAuditLogs,
  resetDatabaseState,
  listRolesWithPermissions,
  setPermissionsForRole,
  assignUserRole,
  countActiveSuperAdmins,
  insertAdminInvitation,
  listAdminInvitations,
  findInvitationById,
  revokeAdminInvitation,
  getPlatformSettings,
  updatePlatformSettings,
  listSessionsAdmin,
  getAdminOverviewStats,
  getSecurityPostureSummary,
  getAIUsageSummary,
  listRagDocumentsAdmin,
  listInterviewsMetadataAdmin,
  findInterviewById,
  listResumesMetadataAdmin,
  findResumeById,
  getUserMfa,
  upsertUserMfa,
  generateUUID,
  hashToken
} from "../db/repository";
import { AuthenticatedRequest, signStepUpToken, verifyStepUpToken } from "../middleware/auth";
import { ENV } from "../config/env";
import { parsePaginationQuery } from "../middleware/validate";
import { resolveClientIp } from "../middleware/security";
import { getRuntimeApiMetrics } from "../middleware/observability";
import {
  ALL_PERMISSION_KEYS,
  ALL_USER_ROLES,
  ADMIN_ROLES,
  PERMISSION_CATALOG,
  ROLE_METADATA,
  PermissionKey,
  UserRole,
  canActorManageTargetRole,
  canActorGrantPermission,
  isCriticalPermission,
  getRoleRank
} from "../security/rbac";
import { AI_MODEL_CATALOG, isAllowedAiModel } from "../config/aiModels";
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyTotpCode,
  hashRecoveryCode
} from "../security/mfa";
import {
  sendAdminInvitationEmail,
  sendPasswordResetEmail,
  isSmtpConfigured,
  isEmailDeliveryConfigured,
  getEmailProviderStatus
} from "../services/email.service";
import { getDatabase } from "../db/sqlite";
import { getAuditSinkStatus } from "../services/auditSink.service";
import {
  checkPythonServiceHealth,
  callPythonRAGIngest,
  callPythonRAGDeleteDocument,
  callPythonRAGListDocuments,
  callPythonRAGSearch,
  callPythonRAGStats,
  callPythonRAGReindex
} from "../services/pythonService";
import {
  ingestLocalRAGDocument,
  deleteLocalRAGDocumentAdmin,
  searchLocalRAG
} from "../services/ragLocal.service";
import { getResumeStorageRoot } from "../services/resumeStorage.service";
import { User } from "../db/schema";

export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "inactive", "blocked"], {
    message: "Status must be one of: active, inactive, blocked."
  }),
  reason: z.string().trim().max(300).optional()
});

export const adminForcePasswordResetSchema = z
  .object({
    reason: z.string().trim().min(3, "Reason is required for password recovery actions.").max(300).optional(),
    requireImmediateReset: z.boolean().optional().default(true)
  })
  .strict();

export const resetDatabaseSchema = z.object({
  confirm: z.string().optional()
});

export const assignUserRoleSchema = z.object({
  role: z.enum(ALL_USER_ROLES as [UserRole, ...UserRole[]]),
  reason: z.string().trim().min(5, "A justification reason (at least 5 characters) is required for role changes.").max(300)
});

export const updateRolePermissionsSchema = z.object({
  permissions: z.array(z.enum(ALL_PERMISSION_KEYS as [PermissionKey, ...PermissionKey[]])).min(1),
  reason: z.string().trim().min(5, "Reason is required when changing role permissions.").max(300)
});

export const createAdminInvitationSchema = z.object({
  email: z.string().email("Valid email address is required."),
  targetRole: z.enum(ADMIN_ROLES as [Exclude<UserRole, "candidate">, ...Exclude<UserRole, "candidate">[]]),
  reason: z.string().trim().min(3).max(300).optional()
});

export const stepUpAuthSchema = z.object({
  password: z.string().min(1, "Current password is required for re-authentication."),
  mfaCode: z.string().optional()
});

export const mfaConfirmSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "A valid 6-digit TOTP code is required.")
});

export const mfaDisableSchema = z.object({
  password: z.string().min(1, "Password is required."),
  code: z.string().min(4, "Current TOTP or recovery code is required.")
});

export const updateSecurityConfigSchema = z.object({
  require_admin_mfa: z.boolean().optional(),
  max_failed_logins: z.number().int().min(3).max(20).optional(),
  lockout_minutes: z.number().int().min(1).max(120).optional(),
  reason: z.string().trim().min(5, "Reason is required for security policy changes.").max(300)
});

export const updateAiConfigSchema = z.object({
  ai_daily_user_limit: z.number().int().min(0).max(10000).optional(),
  default_ai_model: z.string().trim().min(3).max(80).optional(),
  reason: z.string().trim().min(5, "Reason is required for AI configuration changes.").max(300)
});

export const updatePlatformSettingsSchema = z.object({
  maintenance_mode: z.boolean().optional(),
  allow_registration: z.boolean().optional(),
  reason: z.string().trim().min(5, "Reason is required for platform settings changes.").max(300)
});

export const adminRagIngestSchema = z.object({
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(10).max(100000),
  category: z.string().trim().max(80).optional()
});

export const adminRagTestRetrievalSchema = z.object({
  query: z.string().trim().min(2, "Test query must be at least 2 characters.").max(1000),
  topK: z.number().int().min(1).max(20).optional().default(5),
  ownerId: z.string().trim().max(128).optional()
});

function maskPhone(phone: string): string {
  const clean = (phone || "").trim();
  if (!clean) return "";
  if (clean.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

function sanitizeUserForAdmin(u: User, includePii: boolean) {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phoneNumber: includePii ? u.phoneNumber : maskPhone(u.phoneNumber),
    profilePhoto: u.profilePhoto,
    role: u.role,
    roleTitle: ROLE_METADATA[u.role].name,
    provider: u.provider,
    emailVerified: u.emailVerified,
    accountStatus: u.accountStatus,
    mfaEnabled: Boolean(u.mfaEnabled),
    passwordResetRequired: Boolean(u.passwordResetRequired),
    lockedUntil: u.lockedUntil || null,
    createdAt: u.createdAt,
    lastLogin: u.lastLogin || null
  };
}

function shouldEchoDevLinks(): boolean {
  return !isSmtpConfigured() && !isEmailDeliveryConfigured() && ENV.NODE_ENV !== "production";
}

function resolveBaseUrl(req: AuthenticatedRequest): string {
  if (ENV.APP_URL_CONFIGURED || ENV.NODE_ENV === "production") {
    return ENV.APP_URL;
  }
  const host = (req.get("host") || "").trim();
  if (/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(host)) {
    return `${req.protocol === "https" ? "https" : "http"}://${host}`;
  }
  return ENV.APP_URL;
}

// ----------------------------------------------------
// 1. MY ADMIN SECURITY, STEP-UP & MFA MANAGEMENT
// ----------------------------------------------------

export async function getMyAdminSecurityHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const mfa = await getUserMfa(actor.userId);
  const nowSec = Math.floor(Date.now() / 1000);
  const authAge = actor.authTime ? Math.max(0, nowSec - actor.authTime) : 9999;
  const freshRemainingSeconds = Math.max(0, 15 * 60 - authAge);

  return res.status(200).json({
    success: true,
    security: {
      userId: actor.userId,
      email: actor.email,
      role: actor.role,
      roleTitle: ROLE_METADATA[actor.role].name,
      permissions: actor.permissions,
      mfaEnabled: Boolean(mfa?.enabled),
      recoveryCodesRemaining: mfa?.enabled ? mfa.recoveryCodesHash.length : 0,
      freshAuthRemainingSeconds: freshRemainingSeconds
    }
  });
}

export async function setupAdminMfaHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const existingMfa = await getUserMfa(actor.userId);
  if (existingMfa?.enabled) {
    const stepUpHeader = req.get("x-admin-step-up") || "";
    if (!stepUpHeader || !verifyStepUpToken(stepUpHeader, actor.userId, actor.sessionId)) {
      return res.status(403).json({
        success: false,
        error: {
          code: "STEP_UP_REQUIRED",
          message: "Existing MFA is active. Complete step-up authentication before re-enrolling MFA."
        }
      });
    }
  }

  const secret = generateTotpSecret();
  const { plainCodes, hashedCodes } = generateRecoveryCodes(8);

  await upsertUserMfa({
    userId: actor.userId,
    secretEncrypted: encryptMfaSecret(secret),
    recoveryCodesHash: hashedCodes,
    enabled: false,
    updatedAt: new Date().toISOString()
  });

  return res.status(200).json({
    success: true,
    secret,
    otpauthUri: buildOtpAuthUri(actor.email, secret),
    recoveryCodes: plainCodes,
    message: "Scan the authenticator URI and confirm with a 6-digit verification code to activate MFA."
  });
}

export async function confirmAdminMfaHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const { code } = req.body;
  const mfa = await getUserMfa(actor.userId);
  if (!mfa) {
    return res.status(400).json({
      success: false,
      error: { code: "MFA_NOT_INITIALIZED", message: "Initialize MFA setup before confirming." }
    });
  }

  let secret = "";
  try {
    secret = decryptMfaSecret(mfa.secretEncrypted);
  } catch {
    return res.status(500).json({
      success: false,
      error: { code: "MFA_DECRYPT_ERROR", message: "Unable to read pending MFA setup." }
    });
  }

  if (!verifyTotpCode(secret, code)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_MFA_CODE", message: "Verification code did not match. Ensure device clock is synced." }
    });
  }

  const now = new Date().toISOString();
  await upsertUserMfa({
    ...mfa,
    enabled: true,
    verifiedAt: now,
    updatedAt: now
  });

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_MFA_ENABLED",
    targetType: "user",
    targetId: actor.userId,
    result: "SUCCESS",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Administrator ${actor.email} enabled TOTP multi-factor authentication.`
  });

  const stepUpToken = signStepUpToken(actor.userId, actor.sessionId);
  return res.status(200).json({
    success: true,
    message: "TOTP Multi-Factor Authentication is now active.",
    stepUpToken
  });
}

export async function disableAdminMfaHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const { password, code } = req.body;
  const settings = await getPlatformSettings();
  if (settings.require_admin_mfa) {
    return res.status(403).json({
      success: false,
      error: {
        code: "POLICY_REQUIRES_MFA",
        message: "Platform security policy mandates administrator MFA; cannot disable MFA."
      }
    });
  }

  const user = await findUserById(actor.userId);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Current password verification failed." }
    });
  }

  const mfa = await getUserMfa(actor.userId);
  if (!mfa || !mfa.enabled) {
    return res.status(400).json({
      success: false,
      error: { code: "MFA_NOT_ENABLED", message: "MFA is not currently active." }
    });
  }

  let mfaValid = false;
  try {
    const secret = decryptMfaSecret(mfa.secretEncrypted);
    if (verifyTotpCode(secret, code)) {
      mfaValid = true;
    } else if (typeof code === "string" && code.trim().length >= 4) {
      const candidateHash = hashRecoveryCode(code);
      if (mfa.recoveryCodesHash.includes(candidateHash)) {
        mfaValid = true;
      }
    }
  } catch {
    return res.status(500).json({
      success: false,
      error: { code: "MFA_DECRYPT_ERROR", message: "Unable to read administrator MFA configuration." }
    });
  }
  if (!mfaValid) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_MFA_CODE", message: "Valid current 6-digit TOTP or recovery code is required." }
    });
  }

  await upsertUserMfa({
    ...mfa,
    enabled: false,
    recoveryCodesHash: [],
    updatedAt: new Date().toISOString()
  });

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_MFA_DISABLED",
    targetType: "user",
    targetId: actor.userId,
    result: "SUCCESS",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Administrator ${actor.email} disabled TOTP multi-factor authentication.`
  });

  return res.status(200).json({
    success: true,
    message: "Multi-factor authentication disabled."
  });
}

export async function adminStepUpHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const { password, mfaCode } = req.body;
  const user = await findUserById(actor.userId);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "ADMIN_STEP_UP_FAILED",
      targetType: "session",
      targetId: actor.sessionId,
      result: "FAILURE",
      reason: "Invalid password during step-up verification",
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Step-up authentication failed for ${actor.email}.`
    });
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Password verification failed." }
    });
  }

  if (user.mfaEnabled) {
    const mfa = await getUserMfa(user.id);
    let valid = false;
    if (mfa?.enabled && mfaCode) {
      try {
        valid = verifyTotpCode(decryptMfaSecret(mfa.secretEncrypted), mfaCode);
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      await insertAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "ADMIN_STEP_UP_FAILED",
        targetType: "session",
        targetId: actor.sessionId,
        result: "FAILURE",
        reason: "Invalid TOTP code during step-up verification",
        requestId: req.requestId || "",
        ipAddress: resolveClientIp(req),
        details: `MFA step-up verification failed for ${actor.email}.`
      });
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_MFA_CODE", message: "Valid 6-digit MFA code is required for step-up confirmation." }
      });
    }
  }

  const stepUpToken = signStepUpToken(actor.userId, actor.sessionId);
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_STEP_UP_VERIFIED",
    targetType: "session",
    targetId: actor.sessionId,
    result: "SUCCESS",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Administrator ${actor.email} completed step-up verification.`
  });

  return res.status(200).json({
    success: true,
    stepUpToken,
    expiresInSeconds: 600
  });
}

// ----------------------------------------------------
// 2. DASHBOARD OVERVIEW
// ----------------------------------------------------

export async function adminOverviewHandler(_req: AuthenticatedRequest, res: Response) {
  let databaseOk = false;
  try {
    const checkRow = getDatabase().prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
    databaseOk = checkRow?.ok === 1;
  } catch {
    databaseOk = false;
  }

  const [overview, security, pythonHealth] = await Promise.all([
    getAdminOverviewStats(),
    getSecurityPostureSummary(),
    checkPythonServiceHealth()
  ]);

  const geminiConfigured = Boolean(
    ENV.GEMINI_API_KEY && ENV.GEMINI_API_KEY.trim().length > 10 && !ENV.GEMINI_API_KEY.startsWith("mock_")
  );

  return res.status(200).json({
    success: true,
    overview,
    securityHighlights: {
      lockedAccounts: security.lockedAccounts,
      deniedAuthz24h: security.deniedAuthz24h,
      tokenReuseAlerts7d: security.tokenReuseAlerts7d,
      failedLogins24h: security.failedLogins24h,
      mfaAdoption: {
        enabled: security.adminsWithMfa,
        totalAdmins: security.totalAdmins
      }
    },
    platformHealth: {
      databaseOk,
      geminiConfigured,
      pythonRagReady: pythonHealth.ready,
      emailConfigured: isEmailDeliveryConfigured()
    }
  });
}

// ----------------------------------------------------
// 3. USER MANAGEMENT (WITH HIERARCHY & IDOR GUARDS)
// ----------------------------------------------------

export async function adminListUsersHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
  const role = typeof req.query.role === "string" ? req.query.role.trim() : undefined;
  const status = typeof req.query.status === "string" ? req.query.status.trim() : undefined;
  const adminsOnly = req.query.adminsOnly === "true";
  const createdAfter = typeof req.query.createdAfter === "string" ? req.query.createdAfter.trim() : undefined;
  const lastActiveDaysRaw = Number(req.query.lastActiveDays);
  const lastActiveDays = Number.isFinite(lastActiveDaysRaw) && lastActiveDaysRaw > 0 ? lastActiveDaysRaw : undefined;
  const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy.trim() : undefined;
  const sortDir = typeof req.query.sortDir === "string" ? req.query.sortDir.trim() : undefined;

  const includePii = Boolean(req.user?.permissions.includes("users:pii_read"));
  const { users, total } = await listUsersAdmin({
    limit,
    offset,
    search,
    role,
    status,
    adminsOnly,
    createdAfter,
    lastActiveDays,
    sortBy,
    sortDir
  });

  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    piiUnmasked: includePii,
    users: users.map((u) => sanitizeUserForAdmin(u, includePii))
  });
}

export async function adminExportUsersHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const includePiiRequested = req.query.includePii === "true";
  const actorHasPii = Boolean(actor.permissions.includes("users:pii_read"));

  if (includePiiRequested && !actorHasPii) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user_export",
      result: "DENIED",
      reason: "Attempted unmasked user PII export without users:pii_read permission",
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked unmasked user PII export for ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: {
        code: "INSUFFICIENT_PERMISSIONS",
        message: "Access denied. Exporting unmasked user PII requires users:pii_read permission."
      }
    });
  }

  const reason =
    typeof req.query.reason === "string" && req.query.reason.trim()
      ? req.query.reason.trim()
      : "Administrative user directory export";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;
  const role = typeof req.query.role === "string" ? req.query.role.trim() : undefined;
  const status = typeof req.query.status === "string" ? req.query.status.trim() : undefined;
  const adminsOnly = req.query.adminsOnly === "true";
  const createdAfter = typeof req.query.createdAfter === "string" ? req.query.createdAfter.trim() : undefined;
  const lastActiveDaysRaw = Number(req.query.lastActiveDays);
  const lastActiveDays = Number.isFinite(lastActiveDaysRaw) && lastActiveDaysRaw > 0 ? lastActiveDaysRaw : undefined;
  const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy.trim() : undefined;
  const sortDir = typeof req.query.sortDir === "string" ? req.query.sortDir.trim() : undefined;

  const exportedWithPii = includePiiRequested && actorHasPii;
  const { users } = await listUsersAdmin({
    limit: 5000,
    offset: 0,
    search,
    role,
    status,
    adminsOnly,
    createdAfter,
    lastActiveDays,
    sortBy,
    sortDir
  });

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_USERS_EXPORTED",
    targetType: "user_export",
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Exported ${users.length} user records as CSV (unmaskedPii=${exportedWithPii}).`,
    metadata: {
      count: users.length,
      includePii: exportedWithPii,
      filters: { search, role, status, adminsOnly, createdAfter, lastActiveDays }
    }
  });

  const header = [
    "id",
    "fullName",
    "email",
    "phoneNumber",
    "role",
    "accountStatus",
    "emailVerified",
    "mfaEnabled",
    "createdAt",
    "lastLogin"
  ].join(",");

  const lines = users.map((u) => {
    const row = sanitizeUserForAdmin(u, exportedWithPii);
    return [
      row.id,
      row.fullName,
      row.email,
      row.phoneNumber || "",
      row.role,
      row.accountStatus,
      String(row.emailVerified),
      String(row.mfaEnabled),
      row.createdAt,
      row.lastLogin || ""
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="admin_users_${exportedWithPii ? "full_pii" : "masked"}.csv"`
  );
  return res.status(200).send([header, ...lines].join("\n"));
}

export async function adminGetUserDetailHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const detail = await getUserDetailAdmin(id);
  if (!detail) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }
  const includePii = Boolean(req.user?.permissions.includes("users:pii_read"));
  return res.status(200).json({
    success: true,
    piiUnmasked: includePii,
    user: sanitizeUserForAdmin(detail.user, includePii),
    stats: detail.stats,
    recentActivities: detail.recentActivities
  });
}

export async function adminToggleUserStatusHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const { status, reason } = req.body;
  const actor = req.user!;

  const targetUser = await findUserById(id);
  if (!targetUser) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }

  if (targetUser.id === actor.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_MODIFY_SELF", message: "Administrators cannot suspend or lock their own account." }
    });
  }

  if (!canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: targetUser.id,
      result: "DENIED",
      reason: `Role ${actor.role} cannot modify status of ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked status change on ${targetUser.email} (${targetUser.role}) by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to modify this user's status." }
    });
  }

  if (targetUser.role === "super_admin" && status !== "active") {
    const activeSuperAdmins = await countActiveSuperAdmins();
    if (activeSuperAdmins <= 1) {
      return res.status(409).json({
        success: false,
        error: { code: "LAST_SUPER_ADMIN_PROTECTED", message: "Cannot suspend the last active Super Admin." }
      });
    }
  }

  const updated = await updateUserById(id, { accountStatus: status });
  if (status !== "active") {
    await incrementUserTokenVersion(id);
    await revokeAllUserSessions(id, "ACCOUNT_SUSPENDED");
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: status === "active" ? "ADMIN_USER_ACTIVATED" : "ADMIN_USER_SUSPENDED",
    targetType: "user",
    targetId: id,
    result: "SUCCESS",
    reason: reason || `Account status set to ${status}`,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Set account status of ${targetUser.email} (${targetUser.role}) to ${status}.`
  });

  const includePii = actor.permissions.includes("users:pii_read");
  return res.status(200).json({
    success: true,
    message: `Account status for ${targetUser.email} updated to ${status}.`,
    user: updated ? sanitizeUserForAdmin(updated, includePii) : null
  });
}

export async function adminResetUserPasswordHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const { reason, requireImmediateReset } = req.body;
  const actor = req.user!;

  const targetUser = await findUserById(id);
  if (!targetUser) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }

  if (targetUser.id === actor.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_MODIFY_SELF", message: "Use your personal profile or Forgot Password flow for your own account." }
    });
  }

  if (!canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: targetUser.id,
      result: "DENIED",
      reason: `Role ${actor.role} cannot force reset password of ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked password recovery trigger for ${targetUser.email} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to reset credentials for this role." }
    });
  }

  // Generate single-use hashed recovery token rather than accepting plaintext password via admin API
  const rawResetToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  await updateUserById(id, {
    resetPasswordToken: hashToken(rawResetToken),
    resetPasswordExpires: expiresAt,
    passwordResetRequired: requireImmediateReset !== false
  });
  await incrementUserTokenVersion(id);
  await revokeAllUserSessions(id, "ADMIN_PASSWORD_RESET");

  const baseUrl = resolveBaseUrl(req);
  try {
    await sendPasswordResetEmail(targetUser.email, rawResetToken, baseUrl);
  } catch (err) {
    console.warn("[MAIL WARNING] Failed dispatching admin-triggered password reset email:", err);
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_PASSWORD_RESET_FORCED",
    targetType: "user",
    targetId: id,
    result: "SUCCESS",
    reason: reason || "Administrator initiated secure credential recovery",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Forced password recovery link issued and sessions revoked for ${targetUser.email}.`
  });

  return res.status(200).json({
    success: true,
    message: `Password recovery link dispatched and active sessions revoked for ${targetUser.email}.`,
    ...(shouldEchoDevLinks() ? { resetLink: `${baseUrl}/reset-password?token=${rawResetToken}` } : {})
  });
}

export async function adminDeleteUserHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const actor = req.user!;
  const reason = (req.body?.reason || req.get("x-action-reason") || "").trim();
  if (reason.length < 3) {
    return res.status(400).json({
      success: false,
      error: { code: "REASON_REQUIRED", message: "A reason (at least 3 characters) is required to delete a user account." }
    });
  }

  const targetUser = await findUserById(id);
  if (!targetUser) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }

  if (targetUser.id === actor.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_DELETE_SELF", message: "Administrators cannot delete their own active account from here." }
    });
  }

  if (targetUser.role === "super_admin" || !canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: targetUser.id,
      result: "DENIED",
      reason: `Role ${actor.role} cannot delete ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked deletion attempt for ${targetUser.email} (${targetUser.role}) by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to delete this account." }
    });
  }

  await revokeAllUserSessions(id, "ACCOUNT_DELETED");
  await deleteUserById(id);

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_USER_DELETED",
    targetType: "user",
    targetId: id,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Deleted account ${targetUser.email} (${targetUser.role}).`
  });

  return res.status(200).json({
    success: true,
    message: `Account ${targetUser.email} deleted permanently.`
  });
}

// ----------------------------------------------------
// 4. ROLES, PERMISSIONS & ADMIN INVITATIONS
// ----------------------------------------------------

export async function adminListRolesHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const roles = await listRolesWithPermissions();
  const permissionMatrix = PERMISSION_CATALOG.map((perm) => ({
    key: perm.key,
    module: perm.module,
    description: perm.description,
    critical: Boolean(perm.critical),
    restrictedToSuperAdmin: isCriticalPermission(perm.key),
    actorCanGrant: canActorGrantPermission(actor.role, actor.permissions, perm.key),
    grantedRoles: roles.filter((r) => r.permissions.includes(perm.key)).map((r) => r.key)
  }));
  return res.status(200).json({
    success: true,
    roles,
    permissionCatalog: PERMISSION_CATALOG,
    permissionMatrix
  });
}

export async function adminUpdateRolePermissionsHandler(req: AuthenticatedRequest, res: Response) {
  const roleKey = String(req.params.roleKey) as UserRole;
  const { permissions, reason } = req.body;
  const actor = req.user!;

  if (!ALL_USER_ROLES.includes(roleKey) || roleKey === "candidate" || roleKey === "super_admin") {
    return res.status(400).json({
      success: false,
      error: { code: "ROLE_IMMUTABLE", message: "System roles 'candidate' and 'super_admin' permissions cannot be altered." }
    });
  }

  if (roleKey === actor.role || !canActorManageTargetRole(actor.role, roleKey)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "role",
      targetId: roleKey,
      result: "DENIED",
      reason: `Hierarchy violation: ${actor.role} cannot modify ${roleKey} permissions`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked role permission update on ${roleKey} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to modify permissions for this role." }
    });
  }

  if (actor.role !== "super_admin" && Array.isArray(permissions)) {
    const blockedCritical = permissions.filter((p: string) => isCriticalPermission(p as PermissionKey));
    if (blockedCritical.length > 0) {
      await insertAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "AUTHZ_DENIED",
        targetType: "role",
        targetId: roleKey,
        result: "DENIED",
        reason: `Blocked critical permission grant: ${blockedCritical.join(", ")}`,
        requestId: req.requestId || "",
        ipAddress: resolveClientIp(req),
        details: `Blocked critical permission escalation on ${roleKey} by ${actor.email}.`
      });
      return res.status(403).json({
        success: false,
        error: { code: "ESCALATION_BLOCKED", message: "Only Super Admins can grant critical administrative permissions." }
      });
    }
    const actorPermSet = new Set(actor.permissions || []);
    const unheld = permissions.filter((p: string) => !actorPermSet.has(p as PermissionKey));
    if (unheld.length > 0) {
      await insertAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "AUTHZ_DENIED",
        targetType: "role",
        targetId: roleKey,
        result: "DENIED",
        reason: `Blocked grant of unheld permission(s): ${unheld.join(", ")}`,
        requestId: req.requestId || "",
        ipAddress: resolveClientIp(req),
        details: `Blocked granting unpossessed permission(s) (${unheld.join(", ")}) to ${roleKey} by ${actor.email}.`
      });
      return res.status(403).json({
        success: false,
        error: {
          code: "ESCALATION_BLOCKED",
          message: `Administrators cannot grant permissions they do not possess (${unheld[0]}).`
        }
      });
    }
  }

  const updated = await setPermissionsForRole(roleKey, permissions);
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ROLE_PERMISSIONS_UPDATED",
    targetType: "role",
    targetId: roleKey,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Updated permissions for role ${roleKey} (${updated.length} permissions active).`,
    metadata: { permissions: updated }
  });

  return res.status(200).json({
    success: true,
    roleKey,
    permissions: updated
  });
}

export async function adminAssignUserRoleHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const { role, reason } = req.body as { role: UserRole; reason: string };
  const actor = req.user!;

  if (id === actor.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_CHANGE_OWN_ROLE", message: "Administrators cannot promote or modify their own role." }
    });
  }

  const targetUser = await findUserById(id);
  if (!targetUser) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }

  if (!canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: targetUser.id,
      result: "DENIED",
      reason: `Role ${actor.role} cannot reassign role of ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked role assignment on ${targetUser.email} (${targetUser.role}) by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to modify this user's role." }
    });
  }

  if (
    (role === "super_admin" && actor.role !== "super_admin") ||
    (actor.role !== "super_admin" && getRoleRank(role) >= getRoleRank(actor.role))
  ) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: targetUser.id,
      result: "DENIED",
      reason: `Escalation blocked: ${actor.role} attempted to assign ${role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked role escalation on ${targetUser.email} to ${role} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "ESCALATION_BLOCKED", message: "Insufficient rank to assign peer or higher administrative roles." }
    });
  }

  if (targetUser.role === "super_admin" && role !== "super_admin") {
    const activeSuperAdmins = await countActiveSuperAdmins();
    if (activeSuperAdmins <= 1) {
      return res.status(409).json({
        success: false,
        error: { code: "LAST_SUPER_ADMIN_PROTECTED", message: "Cannot demote the last active Super Admin." }
      });
    }
  }

  const oldRole = targetUser.role;
  const updated = await assignUserRole(id, role, actor.userId);

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "USER_ROLE_CHANGED",
    targetType: "user",
    targetId: id,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Changed role for ${targetUser.email} from ${oldRole} to ${role}; active sessions invalidated.`,
    metadata: { oldRole, newRole: role }
  });

  const includePii = actor.permissions.includes("users:pii_read");
  return res.status(200).json({
    success: true,
    message: `Updated role for ${targetUser.email} to ${ROLE_METADATA[role].name}.`,
    user: updated ? sanitizeUserForAdmin(updated, includePii) : null
  });
}

export async function adminListInvitationsHandler(_req: AuthenticatedRequest, res: Response) {
  const invitations = await listAdminInvitations();
  return res.status(200).json({
    success: true,
    invitations
  });
}

export async function adminCreateInvitationHandler(req: AuthenticatedRequest, res: Response) {
  const { email, targetRole, reason } = req.body as {
    email: string;
    targetRole: Exclude<UserRole, "candidate">;
    reason?: string;
  };
  const actor = req.user!;
  if (
    actor.role !== "super_admin" &&
    (targetRole === "super_admin" || getRoleRank(targetRole) >= getRoleRank(actor.role))
  ) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "invitation",
      result: "DENIED",
      reason: `Escalation blocked: ${actor.role} attempted to invite ${targetRole}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked invitation for ${email} as ${targetRole} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "ESCALATION_BLOCKED", message: "Insufficient authority to invite an administrator of that rank." }
    });
  }
  const cleanEmail = email.toLowerCase().trim();
  const existingAccount = await findUserByEmail(cleanEmail);
  if (
    existingAccount &&
    existingAccount.role !== "candidate" &&
    !canActorManageTargetRole(actor.role, existingAccount.role)
  ) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "invitation",
      targetId: existingAccount.id,
      result: "DENIED",
      reason: `Cannot invite existing ${existingAccount.role} account without authority`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked admin invitation targeting existing ${existingAccount.role} (${cleanEmail}) by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "ESCALATION_BLOCKED", message: "Insufficient authority to invite or reassign an existing administrator of this rank." }
    });
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const invitation = await insertAdminInvitation({
    id: generateUUID(),
    email: cleanEmail,
    targetRole,
    tokenHash: hashToken(rawToken),
    invitedBy: actor.userId,
    invitedByEmail: actor.email,
    status: "pending",
    expiresAt,
    createdAt: now
  });

  const baseUrl = resolveBaseUrl(req);
  try {
    await sendAdminInvitationEmail(cleanEmail, ROLE_METADATA[targetRole].name, rawToken, baseUrl);
  } catch (err) {
    console.warn("[MAIL WARNING] Failed delivering admin invitation email:", err);
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_INVITATION_CREATED",
    targetType: "invitation",
    targetId: invitation.id,
    result: "SUCCESS",
    reason: reason || `Invited as ${targetRole}`,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Invited ${cleanEmail} for role ${targetRole}.`
  });

  return res.status(201).json({
    success: true,
    invitation: { ...invitation, tokenHash: "" },
    ...(shouldEchoDevLinks() ? { inviteToken: rawToken, inviteLink: `${baseUrl}/?invite=${rawToken}` } : {})
  });
}

export async function adminRevokeInvitationHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const actor = req.user!;
  const reason = (req.body?.reason || req.get("x-action-reason") || "Administrator revoked pending invitation").trim();
  const existingInvite = await findInvitationById(id);
  if (
    existingInvite &&
    actor.role !== "super_admin" &&
    (existingInvite.targetRole === "super_admin" || getRoleRank(existingInvite.targetRole) >= getRoleRank(actor.role))
  ) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "invitation",
      targetId: id,
      result: "DENIED",
      reason: `Hierarchy violation revoking ${existingInvite.targetRole} invitation`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked revocation of invitation ${id} (${existingInvite.targetRole}) by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to revoke an invitation of that rank." }
    });
  }

  const revoked = await revokeAdminInvitation(id);
  if (!revoked) {
    return res.status(404).json({
      success: false,
      error: { code: "INVITATION_NOT_FOUND", message: "Pending invitation not found." }
    });
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_INVITATION_REVOKED",
    targetType: "invitation",
    targetId: id,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Revoked pending admin invitation ${id}${existingInvite ? ` (${existingInvite.email})` : ""}.`
  });

  return res.status(200).json({
    success: true,
    message: "Invitation revoked."
  });
}

// ----------------------------------------------------
// 5. SECURITY CENTRE & SESSIONS
// ----------------------------------------------------

export async function adminListSessionsHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const activeOnly = req.query.activeOnly === "true";
  const userId = typeof req.query.userId === "string" ? req.query.userId.trim() : undefined;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;

  const { sessions, total } = await listSessionsAdmin({ limit, offset, activeOnly, userId, search });
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    sessions
  });
}

export async function adminRevokeSessionHandler(req: AuthenticatedRequest, res: Response) {
  const sessionId = String(req.params.id);
  const actor = req.user!;
  const reason = (req.body?.reason || req.get("x-action-reason") || "Administrator session revocation").trim();

  const session = await findSessionById(sessionId);
  if (!session) {
    return res.status(404).json({
      success: false,
      error: { code: "SESSION_NOT_FOUND", message: "Session not found." }
    });
  }

  const targetUser = await findUserById(session.userId);
  const isSelfSession = session.userId === actor.userId;
  if (!isSelfSession && targetUser && !canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "session",
      targetId: sessionId,
      result: "DENIED",
      reason: `Role ${actor.role} cannot revoke sessions of ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked session revocation on ${targetUser.email} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to revoke this session." }
    });
  }

  await revokeSessionById(sessionId, "ADMIN_REVOKED");
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_SESSION_REVOKED",
    targetType: "session",
    targetId: sessionId,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Revoked session ${sessionId} belonging to ${targetUser?.email || session.userId}.`
  });

  return res.status(200).json({
    success: true,
    message: "Session revoked successfully."
  });
}

export async function adminRevokeAllUserSessionsHandler(req: AuthenticatedRequest, res: Response) {
  const userId = String(req.params.id);
  const actor = req.user!;
  const reason = (req.body?.reason || "Administrator bulk session reset").trim();

  const targetUser = await findUserById(userId);
  if (!targetUser) {
    return res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found." }
    });
  }

  if (userId !== actor.userId && !canActorManageTargetRole(actor.role, targetUser.role)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AUTHZ_DENIED",
      targetType: "user",
      targetId: userId,
      result: "DENIED",
      reason: `Role ${actor.role} cannot revoke all sessions of ${targetUser.role}`,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Blocked bulk session revocation on ${targetUser.email} by ${actor.email}.`
    });
    return res.status(403).json({
      success: false,
      error: { code: "HIERARCHY_VIOLATION", message: "Insufficient authority to revoke all sessions for this user." }
    });
  }

  await incrementUserTokenVersion(userId);
  await revokeAllUserSessions(userId, "ADMIN_BULK_REVOKED");

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_ALL_SESSIONS_REVOKED",
    targetType: "user",
    targetId: userId,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Revoked all active sessions and bumped tokenVersion for ${targetUser.email}.`
  });

  return res.status(200).json({
    success: true,
    message: `All active sessions revoked for ${targetUser.email}.`
  });
}

export async function adminGetSecurityHandler(_req: AuthenticatedRequest, res: Response) {
  const [posture, settings, recentSecurityEvents] = await Promise.all([
    getSecurityPostureSummary(),
    getPlatformSettings(),
    listAuditLogs({ limit: 25 })
  ]);

  return res.status(200).json({
    success: true,
    posture,
    policy: {
      require_admin_mfa: settings.require_admin_mfa,
      max_failed_logins: settings.max_failed_logins,
      lockout_minutes: settings.lockout_minutes,
      initial_setup_completed: settings.initial_setup_completed,
      dbResetEnabledInEnv: ENV.ALLOW_ADMIN_DB_RESET && ENV.NODE_ENV !== "production"
    },
    recentEvents: recentSecurityEvents
  });
}

export async function adminUpdateSecurityConfigHandler(req: AuthenticatedRequest, res: Response) {
  const { require_admin_mfa, max_failed_logins, lockout_minutes, reason } = req.body;
  const actor = req.user!;

  const updated = await updatePlatformSettings(
    {
      ...(require_admin_mfa !== undefined ? { require_admin_mfa } : {}),
      ...(max_failed_logins !== undefined ? { max_failed_logins } : {}),
      ...(lockout_minutes !== undefined ? { lockout_minutes } : {})
    },
    actor.userId
  );

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SECURITY_CONFIG_UPDATED",
    targetType: "security_config",
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Updated security policy settings.`,
    metadata: {
      require_admin_mfa: updated.require_admin_mfa,
      max_failed_logins: updated.max_failed_logins,
      lockout_minutes: updated.lockout_minutes
    }
  });

  return res.status(200).json({
    success: true,
    policy: {
      require_admin_mfa: updated.require_admin_mfa,
      max_failed_logins: updated.max_failed_logins,
      lockout_minutes: updated.lockout_minutes
    }
  });
}

// ----------------------------------------------------
// 6. DEDICATED APPEND-ONLY AUDIT LOGS & ACTIVITIES
// ----------------------------------------------------

export async function adminListAuditLogsHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 500);
  const action = typeof req.query.action === "string" && req.query.action.trim() ? req.query.action.trim() : undefined;
  const actorId = typeof req.query.actorId === "string" && req.query.actorId.trim() ? req.query.actorId.trim() : undefined;
  const targetType = typeof req.query.targetType === "string" && req.query.targetType.trim() ? req.query.targetType.trim() : undefined;
  const resultRaw = typeof req.query.result === "string" ? req.query.result.trim().toUpperCase() : undefined;
  const result: "SUCCESS" | "DENIED" | "FAILURE" | undefined =
    resultRaw === "SUCCESS" || resultRaw === "DENIED" || resultRaw === "FAILURE" ? resultRaw : undefined;
  const search = typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : undefined;

  const filter = { action, actorId, targetType, result, search };
  const [logs, total] = await Promise.all([
    listAuditLogs({ ...filter, limit, offset }),
    countAuditLogs(filter)
  ]);

  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    logs
  });
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function adminExportAuditLogsHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const format = req.query.format === "csv" ? "csv" : "json";
  const reason = typeof req.query.reason === "string" && req.query.reason.trim()
    ? req.query.reason.trim()
    : "Compliance audit export";
  const action = typeof req.query.action === "string" && req.query.action.trim() ? req.query.action.trim() : undefined;
  const actorId = typeof req.query.actorId === "string" && req.query.actorId.trim() ? req.query.actorId.trim() : undefined;
  const targetType = typeof req.query.targetType === "string" && req.query.targetType.trim() ? req.query.targetType.trim() : undefined;
  const resultRaw = typeof req.query.result === "string" ? req.query.result.trim().toUpperCase() : undefined;
  const result: "SUCCESS" | "DENIED" | "FAILURE" | undefined =
    resultRaw === "SUCCESS" || resultRaw === "DENIED" || resultRaw === "FAILURE" ? resultRaw : undefined;
  const search = typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : undefined;

  const logs = await listAuditLogs({ action, actorId, targetType, result, search, limit: 5000, offset: 0 });
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "AUDIT_LOGS_EXPORTED",
    targetType: "audit_log",
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Exported ${logs.length} audit log records in ${format.toUpperCase()} format.`,
    metadata: { format, count: logs.length, filters: { action, actorId, targetType, result, search } }
  });

  if (format === "csv") {
    const header = ["id", "timestamp", "actorId", "actorEmail", "actorRole", "action", "targetType", "targetId", "result", "reason", "requestId", "ipAddress", "details"].join(",");
    const lines = logs.map((l) =>
      [l.id, l.timestamp, l.actorId, l.actorEmail, l.actorRole, l.action, l.targetType, l.targetId || "", l.result, l.reason || "", l.requestId, l.ipAddress, l.details]
        .map(escapeCsvCell)
        .join(",")
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"admin_audit_logs.csv\"");
    return res.status(200).send([header, ...lines].join("\n"));
  }

  return res.status(200).json({
    success: true,
    exportedAt: new Date().toISOString(),
    count: logs.length,
    logs
  });
}

export async function adminListActivitiesHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const [activities, total] = await Promise.all([
    listAllActivities({ limit, offset }),
    countAllActivities()
  ]);

  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    activities
  });
}

// ----------------------------------------------------
// 7. AI USAGE & RAG GOVERNANCE
// ----------------------------------------------------

export async function adminAiUsageHandler(req: AuthenticatedRequest, res: Response) {
  const days = Math.max(1, Math.min(90, Number(req.query.days) || 7));
  const [summary, settings] = await Promise.all([
    getAIUsageSummary(days),
    getPlatformSettings()
  ]);
  const geminiConfigured = Boolean(
    ENV.GEMINI_API_KEY && ENV.GEMINI_API_KEY.trim().length > 10 && !ENV.GEMINI_API_KEY.startsWith("mock_")
  );

  return res.status(200).json({
    success: true,
    geminiConfigured,
    allowedModels: AI_MODEL_CATALOG,
    config: {
      ai_daily_user_limit: settings.ai_daily_user_limit,
      default_ai_model: settings.default_ai_model
    },
    summary
  });
}

export async function adminUpdateAiConfigHandler(req: AuthenticatedRequest, res: Response) {
  const { ai_daily_user_limit, default_ai_model, reason } = req.body;
  const actor = req.user!;

  if (default_ai_model !== undefined && !isAllowedAiModel(default_ai_model)) {
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "AI_CONFIG_UPDATE_FAILED",
      targetType: "ai_config",
      result: "FAILURE",
      reason,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Rejected unsupported AI model identifier "${default_ai_model}".`
    });
    return res.status(400).json({
      success: false,
      error: {
        code: "UNSUPPORTED_AI_MODEL",
        message: `Model "${default_ai_model}" is not in the server-side supported Gemini model allowlist.`,
        allowedModels: AI_MODEL_CATALOG.map((m) => m.id)
      }
    });
  }

  const previous = await getPlatformSettings();
  const updated = await updatePlatformSettings(
    {
      ...(ai_daily_user_limit !== undefined ? { ai_daily_user_limit } : {}),
      ...(default_ai_model !== undefined ? { default_ai_model: default_ai_model.trim() } : {})
    },
    actor.userId
  );

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "AI_CONFIG_UPDATED",
    targetType: "ai_config",
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Updated AI operational config (dailyLimit=${updated.ai_daily_user_limit}, model=${updated.default_ai_model}).`,
    metadata: {
      previous: {
        ai_daily_user_limit: previous.ai_daily_user_limit,
        default_ai_model: previous.default_ai_model
      },
      next: {
        ai_daily_user_limit: updated.ai_daily_user_limit,
        default_ai_model: updated.default_ai_model
      }
    }
  });

  return res.status(200).json({
    success: true,
    config: {
      ai_daily_user_limit: updated.ai_daily_user_limit,
      default_ai_model: updated.default_ai_model
    }
  });
}

export async function adminListRagHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const [localCorpus, pythonHealth] = await Promise.all([
    listRagDocumentsAdmin({ limit, offset }),
    checkPythonServiceHealth()
  ]);

  let pythonStats: any = null;
  let pythonDocs: any[] = [];
  if (pythonHealth.ready) {
    try {
      const [statsRes, docsRes] = await Promise.all([
        callPythonRAGStats().catch(() => null),
        callPythonRAGListDocuments(undefined, true).catch(() => null)
      ]);
      pythonStats = statsRes;
      pythonDocs = Array.isArray(docsRes?.documents) ? docsRes.documents : [];
    } catch {
      // Ignore partial Python stats failure
    }
  }

  const pyById = new Map<string, any>();
  const pyByTitle = new Map<string, any>();
  for (const pd of pythonDocs) {
    if (pd?.document_id) pyById.set(String(pd.document_id), pd);
    if (pd?.title) pyByTitle.set(String(pd.title).toLowerCase().trim(), pd);
  }

  const seenIds = new Set<string>();
  const mergedDocs = localCorpus.documents.map((doc) => {
    seenIds.add(doc.id);
    const pyMatch = pyById.get(doc.id) || pyByTitle.get(doc.title.toLowerCase().trim());
    return {
      ...doc,
      storageEngine: pyMatch ? "sqlite+faiss" : "sqlite-lexical-fallback",
      vectorIndexed: Boolean(pyMatch),
      indexingStatus: pyMatch ? "indexed_vector_and_lexical" : "indexed_lexical_only"
    };
  });

  if (offset === 0) {
    for (const pd of pythonDocs) {
      const pid = String(pd.document_id || "");
      const ptitle = String(pd.title || "");
      const alreadyMerged =
        seenIds.has(pid) ||
        mergedDocs.some((d) => d.title.toLowerCase().trim() === ptitle.toLowerCase().trim());
      if (!alreadyMerged && pid) {
        const meta = pd.metadata || {};
        mergedDocs.push({
          id: pid,
          ownerId: meta.owner_id || "global",
          ownerEmail: meta.owner_id || "global",
          title: ptitle,
          characterCount: Number(pd.character_count || 0),
          chunkCount: Number(pd.chunk_count || 0),
          metadata: meta,
          createdAt: pd.created_at || meta.created_at || new Date().toISOString(),
          storageEngine: "python-faiss",
          vectorIndexed: true,
          indexingStatus: "indexed_vector_only"
        });
      }
    }
  }

  const titleCounts = new Map<string, number>();
  for (const d of mergedDocs) {
    const key = d.title.toLowerCase().trim();
    titleCounts.set(key, (titleCounts.get(key) || 0) + 1);
  }
  const duplicateTitles = Array.from(titleCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([title]) => title);

  return res.status(200).json({
    success: true,
    pythonService: {
      ...pythonHealth,
      ...(pythonStats ? { stats: pythonStats } : {})
    },
    retrievalMode: pythonHealth.ready ? "python-faiss-hybrid" : "sqlite-lexical-fallback",
    duplicateTitles,
    corpus: {
      ...localCorpus,
      totalDocuments: Math.max(localCorpus.totalDocuments, pythonDocs.length, mergedDocs.length),
      documents: mergedDocs
    }
  });
}

export async function adminIngestGlobalRagHandler(req: AuthenticatedRequest, res: Response) {
  const { title, content, category } = req.body;
  const actor = req.user!;

  const localResult = ingestLocalRAGDocument({
    ownerId: actor.userId,
    title,
    content,
    scope: "global",
    metadata: { category: category || "Global Guide", addedBy: actor.email }
  });

  // Also forward to Python FAISS service with the same deterministic document_id when online
  let pythonSynced = false;
  try {
    await callPythonRAGIngest(
      title,
      content,
      { scope: "global", category: category || "Global Guide" },
      actor.userId,
      localResult.document_id
    );
    pythonSynced = true;
  } catch {
    // SQLite fallback remains persisted
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "RAG_GLOBAL_INGESTED",
    targetType: "rag_document",
    targetId: localResult.document_id,
    result: "SUCCESS",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Ingested global RAG document "${title}" (${localResult.chunks_created} chunks, pythonSynced=${pythonSynced}).`
  });

  return res.status(201).json({
    success: true,
    pythonSynced,
    document: localResult
  });
}

export async function adminDeleteRagHandler(req: AuthenticatedRequest, res: Response) {
  const docId = String(req.params.id);
  const actor = req.user!;
  const reason = (req.body?.reason || req.get("x-action-reason") || "Administrator RAG document removal").trim();
  const localDel = deleteLocalRAGDocumentAdmin(docId);

  let pythonDeleted = false;
  try {
    const pyRes = await callPythonRAGDeleteDocument(docId, undefined, true);
    pythonDeleted = Boolean(pyRes?.success);
  } catch {
    // Ignore if absent from Python FAISS
  }

  if (localDel.status === 404 && !pythonDeleted) {
    return res.status(404).json({
      success: false,
      error: { code: "DOCUMENT_NOT_FOUND", message: localDel.message }
    });
  }

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "RAG_DOCUMENT_DELETED",
    targetType: "rag_document",
    targetId: docId,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Deleted RAG document ${docId} (sqlite=${localDel.status === 200}, python=${pythonDeleted}).`
  });

  return res.status(200).json({
    success: true,
    message: localDel.status === 200 ? localDel.message : "Document removed from vector index."
  });
}

export async function adminTestRagRetrievalHandler(req: AuthenticatedRequest, res: Response) {
  const { query, topK, ownerId } = req.body as { query: string; topK: number; ownerId?: string };
  const actor = req.user!;
  const targetOwnerId = ownerId || actor.userId;

  const startedAt = Date.now();
  try {
    const pyRes = await callPythonRAGSearch(query, topK, targetOwnerId);
    return res.status(200).json({
      success: true,
      engine: "python-faiss-hybrid",
      semanticVectorUsed: true,
      query,
      latencyMs: Math.max(1, Date.now() - startedAt),
      results: Array.isArray(pyRes?.results) ? pyRes.results : []
    });
  } catch (err: any) {
    const localRes = searchLocalRAG(query, topK, targetOwnerId);
    return res.status(200).json({
      success: true,
      engine: "sqlite-lexical-fallback",
      semanticVectorUsed: false,
      fallbackReason: err?.message || "Python vector service offline; executed SQLite keyword/lexical matching.",
      query,
      latencyMs: localRes.latency_ms,
      results: localRes.results
    });
  }
}

export async function adminReindexRagHandler(req: AuthenticatedRequest, res: Response) {
  const actor = req.user!;
  const pythonHealth = await checkPythonServiceHealth();
  if (!pythonHealth.ready) {
    return res.status(503).json({
      success: false,
      error: {
        code: "PYTHON_RAG_OFFLINE",
        message: "Python FAISS vector service is offline. Local SQLite lexical store does not require vector reindexing."
      }
    });
  }

  try {
    const reindexResult = await callPythonRAGReindex();
    await insertAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "RAG_CORPUS_REINDEXED",
      targetType: "rag_corpus",
      result: "SUCCESS",
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Triggered Python FAISS vector reindex (${reindexResult?.reindexed_chunks ?? 0} chunks).`
    });
    return res.status(200).json({
      success: true,
      ...reindexResult
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: {
        code: "RAG_REINDEX_FAILED",
        message: err?.message || "Failed to reindex Python FAISS vector store."
      }
    });
  }
}

// ----------------------------------------------------
// 8. CANDIDATE METADATA & GATED SENSITIVE CONTENT
// ----------------------------------------------------

export async function adminListInterviewsHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const state = typeof req.query.state === "string" ? req.query.state : undefined;
  const data = await listInterviewsMetadataAdmin({ limit, offset, search, state });
  return res.status(200).json({ success: true, ...data });
}

export async function adminGetInterviewContentHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const reason = typeof req.query.reason === "string" ? req.query.reason.trim() : "";
  if (reason.length < 5) {
    return res.status(400).json({
      success: false,
      error: { code: "REASON_REQUIRED", message: "An audit reason (at least 5 characters) is required to access interview answers." }
    });
  }

  const interview = await findInterviewById(id);
  if (!interview) {
    return res.status(404).json({
      success: false,
      error: { code: "INTERVIEW_NOT_FOUND", message: "Interview session not found." }
    });
  }

  const actor = req.user!;
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SENSITIVE_INTERVIEW_CONTENT_ACCESSED",
    targetType: "interview",
    targetId: id,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Accessed private interview transcript/evaluation for interview ${id}.`
  });

  return res.status(200).json({
    success: true,
    interview
  });
}

export async function adminListResumesHandler(req: AuthenticatedRequest, res: Response) {
  const { limit, offset } = parsePaginationQuery(req.query, 50, 200);
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const format = typeof req.query.format === "string" ? req.query.format : undefined;
  const data = await listResumesMetadataAdmin({ limit, offset, search, format });
  return res.status(200).json({ success: true, ...data });
}

export async function adminGetResumeContentHandler(req: AuthenticatedRequest, res: Response) {
  const id = String(req.params.id);
  const reason = typeof req.query.reason === "string" ? req.query.reason.trim() : "";
  if (reason.length < 5) {
    return res.status(400).json({
      success: false,
      error: { code: "REASON_REQUIRED", message: "An audit reason (at least 5 characters) is required to view parsed resume text." }
    });
  }

  const resume = await findResumeById(id);
  if (!resume) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const actor = req.user!;
  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SENSITIVE_RESUME_CONTENT_ACCESSED",
    targetType: "resume",
    targetId: id,
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Accessed extracted resume text/analysis for resume ${id}.`
  });

  return res.status(200).json({
    success: true,
    resume
  });
}

// ----------------------------------------------------
// 9. SYSTEM HEALTH & PLATFORM SETTINGS
// ----------------------------------------------------

function getDirectoryStatsSafe(targetDir: string): { exists: boolean; fileCount: number; totalBytes: number } {
  try {
    if (!fs.existsSync(targetDir)) return { exists: false, fileCount: 0, totalBytes: 0 };
    let fileCount = 0;
    let totalBytes = 0;
    const stack = [targetDir];
    while (stack.length > 0) {
      const current = stack.pop()!;
      const entries = fs.readdirSync(current, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          fileCount += 1;
          totalBytes += fs.statSync(full).size;
        }
      }
    }
    return { exists: true, fileCount, totalBytes };
  } catch {
    return { exists: false, fileCount: 0, totalBytes: 0 };
  }
}

export async function adminSystemHealthHandler(_req: AuthenticatedRequest, res: Response) {
  const mem = process.memoryUsage();
  let dbSizeBytes: number | null = null;
  let databaseOk = false;
  let incompleteResumesCount = 0;
  let incompleteInterviewsCount = 0;
  const dbPath = process.env.DATABASE_PATH || ENV.DATABASE_PATH;
  try {
    const db = getDatabase();
    const checkRow = db.prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
    databaseOk = checkRow?.ok === 1;
    incompleteResumesCount = (
      db
        .prepare("SELECT COUNT(*) AS count FROM resumes WHERE length(COALESCE(parsed_content, '')) < 50")
        .get() as { count: number }
    ).count;
    incompleteInterviewsCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS count FROM interviews WHERE state = 'COMPLETED' AND (evaluation_json IS NULL OR evaluation_json = '{}' OR length(evaluation_json) < 10)"
        )
        .get() as { count: number }
    ).count;
  } catch {
    databaseOk = false;
  }
  if (dbPath !== ":memory:" && fs.existsSync(dbPath)) {
    try {
      dbSizeBytes = fs.statSync(dbPath).size;
    } catch {
      dbSizeBytes = null;
    }
  }

  const resumeStorageRoot = getResumeStorageRoot();
  const resumeStorageStats = getDirectoryStatsSafe(resumeStorageRoot);
  const isCloudRun = Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB);

  const [pythonHealth, overview] = await Promise.all([checkPythonServiceHealth(), getAdminOverviewStats()]);
  const emailStatus = getEmailProviderStatus();

  return res.status(200).json({
    success: true,
    health: {
      nodeVersion: process.version,
      environment: ENV.NODE_ENV,
      deploymentPlatform: isCloudRun ? "google-cloud-run" : "self-hosted-node",
      serviceRevision: process.env.K_REVISION || process.env.npm_package_version || "local",
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      databaseOk,
      databasePathMode: dbPath === ":memory:" ? "in-memory" : "file",
      databaseSizeBytes: dbSizeBytes,
      resumeStorage: {
        pathMode: dbPath === ":memory:" ? "ephemeral-tmp" : "local-filesystem",
        fileCount: resumeStorageStats.fileCount,
        totalBytes: resumeStorageStats.totalBytes
      },
      persistenceAdvisory:
        dbPath === ":memory:"
          ? "SQLite is running in :memory: mode; all state resets on process exit."
          : "SQLite, uploaded resume originals, and Python FAISS indexes use local container filesystem paths. On multi-instance or restarting Cloud Run deployments without a persistent network volume or external database/object storage, local files are ephemeral per instance.",
      apiMetrics: getRuntimeApiMetrics(),
      processingHealth: {
        incompleteResumesCount,
        incompleteInterviewsCount,
        failedAiCalls24h: overview.failedAiCalls24h ?? 0
      },
      smtpConfigured: isSmtpConfigured(),
      emailConfigured: isEmailDeliveryConfigured(),
      emailProvider: emailStatus.provider,
      emailMode: emailStatus.mode,
      geminiConfigured: Boolean(
        ENV.GEMINI_API_KEY && ENV.GEMINI_API_KEY.trim().length > 10 && !ENV.GEMINI_API_KEY.startsWith("mock_")
      ),
      pythonRagReady: pythonHealth.ready,
      pythonStats: pythonHealth.stats || null,
      auditSink: getAuditSinkStatus()
    }
  });
}

export async function adminGetPlatformSettingsHandler(_req: AuthenticatedRequest, res: Response) {
  const settings = await getPlatformSettings();
  return res.status(200).json({
    success: true,
    settings
  });
}

export async function adminUpdatePlatformSettingsHandler(req: AuthenticatedRequest, res: Response) {
  const { maintenance_mode, allow_registration, reason } = req.body;
  const actor = req.user!;

  const settings = await updatePlatformSettings(
    {
      ...(maintenance_mode !== undefined ? { maintenance_mode } : {}),
      ...(allow_registration !== undefined ? { allow_registration } : {})
    },
    actor.userId
  );

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "PLATFORM_SETTINGS_UPDATED",
    targetType: "platform_settings",
    result: "SUCCESS",
    reason,
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Updated platform settings (maintenance_mode=${settings.maintenance_mode}, allow_registration=${settings.allow_registration}).`
  });

  return res.status(200).json({
    success: true,
    settings
  });
}

// Reset non-audit development database state (strictly opt-in & non-production)
export async function adminResetDatabaseHandler(req: AuthenticatedRequest, res: Response) {
  if (!ENV.ALLOW_ADMIN_DB_RESET || ENV.NODE_ENV === "production") {
    return res.status(403).json({
      success: false,
      error: {
        code: "ADMIN_RESET_DISABLED",
        message: "Database reset endpoint is disabled unless ALLOW_ADMIN_DB_RESET=true in a non-production environment."
      }
    });
  }

  const { confirm } = req.body;
  if (confirm !== "RESET_DATABASE") {
    return res.status(400).json({
      success: false,
      error: {
        code: "CONFIRMATION_REQUIRED",
        message: 'Confirm full database reset by passing { "confirm": "RESET_DATABASE" }.'
      }
    });
  }

  const actor = req.user!;
  await resetDatabaseState(actor.userId);

  await insertAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMIN_DATABASE_RESET",
    targetType: "system",
    result: "SUCCESS",
    reason: "Non-production development reset triggered",
    requestId: req.requestId || "",
    ipAddress: resolveClientIp(req),
    details: `Database workspace records cleared by ${actor.email} (audit logs preserved).`
  });

  return res.status(200).json({
    success: true,
    message: "Workspace database cleared. Super Admin accounts and audit logs remain preserved."
  });
}
