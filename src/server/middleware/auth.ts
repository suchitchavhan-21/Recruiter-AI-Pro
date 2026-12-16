import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ENV } from "../config/env";
import {
  findSessionById,
  findUserById,
  getPlatformSettings,
  getPermissionsForRole,
  insertAuditLog,
  revokeSessionById,
  updateSessionLastActivity
} from "../db/repository";
import { isHttpsRequest, resolveClientIp } from "./security";
import { isAdminRole, PermissionKey, UserRole } from "../security/rbac";
import { ObservedRequest } from "./observability";

const JWT_ISSUER = "recruiter-ai-pro";
const JWT_AUD_ACCESS = "recruiter-ai-pro:access";
const JWT_AUD_REFRESH = "recruiter-ai-pro:refresh";
const JWT_AUD_MFA_LOGIN = "recruiter-ai-pro:mfa_login";
const JWT_AUD_STEP_UP = "recruiter-ai-pro:admin_step_up";

export function resolveSessionIdleTimeoutMinutes(role: UserRole): number {
  const rawOverride = isAdminRole(role)
    ? process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES
    : process.env.SESSION_IDLE_TIMEOUT_MINUTES;
  if (rawOverride !== undefined && rawOverride.trim() !== "") {
    const parsed = Number(rawOverride);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return isAdminRole(role) ? ENV.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES : ENV.SESSION_IDLE_TIMEOUT_MINUTES;
}

export function isSessionIdleExpired(lastActivityAt: string | undefined, loginTime: string, role: UserRole): boolean {
  const idleMinutes = resolveSessionIdleTimeoutMinutes(role);
  if (idleMinutes <= 0) return false;
  const anchorMs = Date.parse(lastActivityAt || loginTime);
  if (!Number.isFinite(anchorMs)) return false;
  return Date.now() - anchorMs > idleMinutes * 60 * 1000;
}

/**
 * Constant-time SHA-256 digest comparison for one-time initial Super Admin bootstrap tokens.
 */
export function verifyBootstrapTokenSafe(candidateToken?: string): boolean {
  const expected = ENV.INITIAL_SUPER_ADMIN_TOKEN.trim();
  const provided = (candidateToken || "").trim();
  if (!expected || expected.length < 16 || !provided) {
    return false;
  }
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export interface AuthenticatedRequest extends ObservedRequest {
  user?: {
    userId: string;
    email: string;
    role: UserRole;
    permissions: PermissionKey[];
    sessionId?: string;
    mfaVerified?: boolean;
    mfaEnabled?: boolean;
    authTime?: number;
  };
}

export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  sid?: string;
  tokenVersion?: number;
  mfaVerified?: boolean;
  authTime?: number;
  purpose?: "access";
  iat?: number;
  exp?: number;
}

export function signAccessToken(payload: {
  userId: string;
  email: string;
  role: UserRole;
  sid?: string;
  tokenVersion?: number;
  mfaVerified?: boolean;
  authTime?: number;
}): string {
  return jwt.sign(
    {
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
      ...(payload.sid ? { sid: payload.sid } : {}),
      tokenVersion: payload.tokenVersion ?? 0,
      mfaVerified: Boolean(payload.mfaVerified),
      authTime: payload.authTime ?? Math.floor(Date.now() / 1000),
      purpose: "access"
    },
    ENV.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUD_ACCESS,
      expiresIn: "15m"
    }
  );
}

export function signMfaChallengeToken(userId: string, rememberMe: boolean = true): string {
  return jwt.sign(
    { userId, rememberMe, purpose: "mfa_login" },
    ENV.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUD_MFA_LOGIN,
      expiresIn: "5m",
      jwtid: crypto.randomUUID()
    }
  );
}

export function verifyMfaChallengeToken(token: string): { userId: string; rememberMe: boolean } | null {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUD_MFA_LOGIN
    }) as { userId?: string; rememberMe?: boolean; purpose?: string };
    if (payload?.purpose !== "mfa_login" || !payload.userId) return null;
    return { userId: payload.userId, rememberMe: payload.rememberMe !== false };
  } catch {
    return null;
  }
}

export function signStepUpToken(userId: string, sessionId?: string): string {
  return jwt.sign(
    { userId, sid: sessionId || "", purpose: "admin_step_up" },
    ENV.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUD_STEP_UP,
      expiresIn: "10m",
      jwtid: crypto.randomUUID()
    }
  );
}

export function verifyStepUpToken(token: string, expectedUserId: string, expectedSessionId?: string): boolean {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUD_STEP_UP
    }) as {
      userId?: string;
      sid?: string;
      purpose?: string;
    };
    if (payload?.purpose !== "admin_step_up" || payload.userId !== expectedUserId) {
      return false;
    }
    if (
      typeof payload.sid !== "string" ||
      payload.sid.length === 0 ||
      typeof expectedSessionId !== "string" ||
      expectedSessionId.length === 0 ||
      payload.sid !== expectedSessionId
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function signRefreshToken(payload: { userId: string; rememberMe?: boolean }): string {
  return jwt.sign(
    { userId: payload.userId, purpose: "refresh" },
    ENV.JWT_REFRESH_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUD_REFRESH,
      expiresIn: payload.rememberMe === false ? "24h" : "7d",
      jwtid: crypto.randomUUID()
    }
  );
}

export type VerifyTokenResult =
  | { ok: true; payload: AccessTokenPayload }
  | { ok: false; reason: "expired" | "invalid" };

export function verifyAccessTokenDetailed(token: string): VerifyTokenResult {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUD_ACCESS
    }) as AccessTokenPayload & { purpose?: string };
    if (payload.purpose !== "access" || typeof payload.userId !== "string" || !payload.userId) {
      return { ok: false, reason: "invalid" };
    }
    return { ok: true, payload };
  } catch (err: any) {
    if (err?.name === "TokenExpiredError") {
      return { ok: false, reason: "expired" };
    }
    return { ok: false, reason: "invalid" };
  }
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const result = verifyAccessTokenDetailed(token);
  return result.ok ? result.payload : null;
}

export function verifyRefreshToken(token: string): { userId: string } | null {
  try {
    const payload = jwt.verify(token, ENV.JWT_REFRESH_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUD_REFRESH
    }) as { userId?: string; purpose?: string };
    if (payload?.purpose !== "refresh" || typeof payload.userId !== "string" || !payload.userId) {
      return null;
    }
    return { userId: payload.userId };
  } catch {
    return null;
  }
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  req?: Request,
  rememberMe = true
) {
  const isHttps = isHttpsRequest(req);
  const sameSite: "lax" = "lax";
  const refreshTtlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  res.cookie("access_token", accessToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite,
    maxAge: 15 * 60 * 1000
  });

  res.cookie("refresh_token", refreshToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite,
    ...(rememberMe ? { maxAge: refreshTtlMs } : {})
  });
}

export function clearAuthCookies(res: Response, req?: Request) {
  const isHttps = isHttpsRequest(req);
  const sameSite: "lax" = "lax";

  res.clearCookie("access_token", {
    httpOnly: true,
    secure: isHttps,
    sameSite
  });
  res.clearCookie("refresh_token", {
    httpOnly: true,
    secure: isHttps,
    sameSite
  });
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  let token: string | undefined = req.cookies?.access_token;

  if (!token && req.headers.authorization) {
    const parts = req.headers.authorization.split(" ");
    if (parts.length === 2 && parts[0] === "Bearer") {
      token = parts[1];
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication required. Please sign in to proceed."
      }
    });
  }

  const tokenCheck = verifyAccessTokenDetailed(token);
  if (!tokenCheck.ok) {
    const isExpired = tokenCheck.reason === "expired";
    return res.status(401).json({
      success: false,
      error: {
        code: isExpired ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
        message: isExpired
          ? "Your session token has expired. Please refresh or log in again."
          : "Authentication token is invalid."
      }
    });
  }
  const payload = tokenCheck.payload;

  try {
    const user = await findUserById(payload.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: "USER_NOT_FOUND",
          message: "The authenticated user account no longer exists."
        }
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        error: {
          code: "ACCOUNT_SUSPENDED",
          message: "This account has been deactivated or suspended."
        }
      });
    }

    if (user.passwordResetRequired) {
      return res.status(403).json({
        success: false,
        error: {
          code: "PASSWORD_RESET_REQUIRED",
          message: "A security password reset is required before accessing workspace resources."
        }
      });
    }

    if ((payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        error: {
          code: "TOKEN_REVOKED",
          message: "Your session has been invalidated. Please sign in again."
        }
      });
    }

    if (!payload.sid || typeof payload.sid !== "string") {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "Authentication session identifier missing."
        }
      });
    }

    const session = await findSessionById(payload.sid);
    if (!session || !session.isActive || session.userId !== user.id) {
      return res.status(401).json({
        success: false,
        error: {
          code: "SESSION_REVOKED",
          message: "This session has been signed out. Please sign in again."
        }
      });
    }

    const nowIso = new Date().toISOString();
    if (session.expiresAt <= nowIso) {
      await revokeSessionById(session.id, "SESSION_EXPIRED");
      return res.status(401).json({
        success: false,
        error: {
          code: "SESSION_EXPIRED",
          message: "Your session has expired. Please sign in again."
        }
      });
    }

    if (isSessionIdleExpired(session.lastActivityAt, session.loginTime, user.role)) {
      await revokeSessionById(session.id, "IDLE_TIMEOUT");
      return res.status(401).json({
        success: false,
        error: {
          code: "SESSION_IDLE_TIMEOUT",
          message: "Your session timed out due to inactivity. Please sign in again."
        }
      });
    }

    // Throttle SQLite activity heartbeat updates to once every 30 seconds (or 1/4 idle window for short windows)
    const idleMinutes = resolveSessionIdleTimeoutMinutes(user.role);
    const heartbeatIntervalMs =
      idleMinutes > 0 ? Math.min(30_000, Math.max(1000, Math.floor((idleMinutes * 60_000) / 4))) : 30_000;
    const lastSeenMs = Date.parse(session.lastActivityAt || session.loginTime);
    if (!Number.isFinite(lastSeenMs) || Date.now() - lastSeenMs >= heartbeatIntervalMs) {
      await updateSessionLastActivity(session.id, nowIso);
    }

    // Load live permissions from SQLite RBAC role_permissions (deny by default for candidates)
    const permissions = isAdminRole(user.role) ? await getPermissionsForRole(user.role) : [];

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
      permissions,
      sessionId: payload.sid,
      mfaVerified: Boolean(payload.mfaVerified),
      mfaEnabled: Boolean(user.mfaEnabled),
      authTime: payload.authTime ?? payload.iat
    };

    next();
  } catch (err) {
    console.error("[AUTH ERROR] Verification failure:", err);
    return res.status(500).json({
      success: false,
      error: {
        code: "AUTH_SYSTEM_ERROR",
        message: "Internal authentication verification failure."
      }
    });
  }
}

async function logAuthzDenied(
  req: AuthenticatedRequest,
  requiredPermissions: string[],
  reason: string
): Promise<void> {
  try {
    await insertAuditLog({
      actorId: req.user?.userId || "anonymous",
      actorEmail: req.user?.email || "",
      actorRole: req.user?.role || "anonymous",
      action: "AUTHZ_DENIED",
      targetType: "endpoint",
      targetId: `${req.method} ${req.baseUrl}${req.path}`,
      result: "DENIED",
      reason,
      requestId: req.requestId || "",
      ipAddress: resolveClientIp(req),
      details: `Authorization denied for ${req.method} ${req.originalUrl}: missing ${requiredPermissions.join(", ")}`
    });
  } catch (err) {
    console.error("[AUDIT ERROR] Failed writing AUTHZ_DENIED entry:", err);
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || !isAdminRole(req.user.role) || !req.user.permissions.includes("admin:access")) {
    void logAuthzDenied(req, ["admin:access"], "Non-admin user attempted admin access");
    return res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "Access denied. Administrative privileges required."
      }
    });
  }
  next();
}

export function requirePermission(...requiredPermissions: PermissionKey[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !isAdminRole(req.user.role)) {
      await logAuthzDenied(req, requiredPermissions, "Insufficient role for admin permission check");
      return res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Access denied. Administrative privileges required."
        }
      });
    }

    const granted = new Set(req.user.permissions || []);
    const missing = requiredPermissions.filter((perm) => !granted.has(perm));
    if (missing.length > 0) {
      await logAuthzDenied(req, missing, `Missing RBAC permission(s): ${missing.join(", ")}`);
      return res.status(403).json({
        success: false,
        error: {
          code: "INSUFFICIENT_PERMISSIONS",
          message: `Access denied. Missing required permission: ${missing[0]}.`
        }
      });
    }

    next();
  };
}

/**
 * Enforces recent step-up verification (within 15 minutes of login/step-up) and MFA when required.
 * Accepts valid X-Admin-Step-Up header token OR fresh session authentication.
 */
export async function requireFreshAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || !isAdminRole(req.user.role)) {
    return res.status(403).json({
      success: false,
      error: { code: "FORBIDDEN", message: "Administrative access required." }
    });
  }

  const settings = await getPlatformSettings();
  const requireMfaPolicy = Boolean(settings.require_admin_mfa || req.user.mfaEnabled);

  if (requireMfaPolicy && !req.user.mfaEnabled) {
    await logAuthzDenied(req, ["mfa_enrolled"], "MFA enrollment required for critical admin action");
    return res.status(403).json({
      success: false,
      error: {
        code: "MFA_ENROLLMENT_REQUIRED",
        message: "Multi-factor authentication (TOTP) must be enabled on your administrator account before performing critical operations."
      }
    });
  }

  const stepUpHeader = req.get("x-admin-step-up") || "";
  if (stepUpHeader && verifyStepUpToken(stepUpHeader, req.user.userId, req.user.sessionId)) {
    return next();
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const authAgeSec = req.user.authTime ? nowSec - req.user.authTime : Infinity;
  const freshWindowSec = 15 * 60;

  if (authAgeSec <= freshWindowSec && (!requireMfaPolicy || req.user.mfaVerified)) {
    return next();
  }

  await logAuthzDenied(req, ["fresh_auth"], "Step-up verification required for sensitive admin operation");
  return res.status(403).json({
    success: false,
    error: {
      code: "STEP_UP_REQUIRED",
      message: "Please re-authenticate to confirm this sensitive administrative operation."
    }
  });
}
