import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import {
  findUserByEmail,
  findUserById,
  findUserByPhone,
  findValidUserByVerificationToken,
  findUserByResetToken,
  insertUser,
  updateUserById,
  incrementUserTokenVersion,
  insertSession,
  rotateUserSession,
  findSessionByTokenHash,
  findSessionByTokenHashAny,
  revokeSessionById,
  revokeAllUserSessions,
  hashToken,
  generateUUID,
  insertActivity,
  insertAuditLog,
  getPlatformSettings,
  updatePlatformSettings,
  getPermissionsForRole,
  getUserMfa,
  upsertUserMfa,
  countActiveSuperAdmins,
  findValidInvitationByTokenHash,
  markInvitationAccepted,
  assignUserRole,
  isPasswordResetOtpInCooldown,
  issuePasswordResetOtp,
  invalidatePasswordResetOtp,
  verifyAndConsumeResetOtp,
  consumePasswordResetGrant
} from "../db/repository";
import { User, UserSession } from "../db/schema";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  signMfaChallengeToken,
  verifyMfaChallengeToken,
  setAuthCookies,
  clearAuthCookies,
  verifyBootstrapTokenSafe,
  AuthenticatedRequest
} from "../middleware/auth";
import {
  sendVerificationEmail,
  sendPasswordOtpEmail,
  sendPasswordChangedNotificationEmail,
  isSmtpConfigured,
  isEmailDeliveryConfigured
} from "../services/email.service";
import { ensureCsrfTokenCookie, resolveClientIp } from "../middleware/security";
import { safeProfilePhotoSchema, strongPasswordSchema } from "../middleware/validate";
import { ENV } from "../config/env";
import { ROLE_METADATA, isAdminRole } from "../security/rbac";
import { decryptMfaSecret, hashRecoveryCode, verifyTotpCode } from "../security/mfa";
import { ObservedRequest } from "../middleware/observability";

export const registerSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters."),
  email: z.string().email("Please provide a valid email address."),
  phoneNumber: z.string().min(6, "Please provide a valid phone number."),
  password: strongPasswordSchema,
  confirmPassword: z.string().min(8, "Confirm password is required."),
  profilePhoto: safeProfilePhotoSchema.optional(),
  agreeTerms: z.boolean().refine((val) => val === true, { message: "You must accept the terms of service." })
});

export const loginSchema = z.object({
  email: z.string().email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required."),
  mfaCode: z.string().optional(),
  recoveryCode: z.string().optional(),
  rememberMe: z.boolean().optional()
});

export const mfaVerifyLoginSchema = z.object({
  mfaChallengeToken: z.string().min(1, "MFA challenge token is required."),
  code: z.string().optional(),
  recoveryCode: z.string().optional()
});

export const bootstrapSuperAdminSchema = z.object({
  bootstrapToken: z.string().min(16, "Bootstrap token is invalid."),
  fullName: z.string().min(2, "Full name must be at least 2 characters."),
  email: z.string().email("Please provide a valid email address."),
  phoneNumber: z.string().min(6, "Please provide a valid phone number.").optional().default("+10000000000"),
  password: strongPasswordSchema,
  confirmPassword: z.string().min(8, "Confirm password is required.")
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(16, "Invitation token is required."),
  fullName: z.string().min(2, "Full name must be at least 2 characters.").optional(),
  phoneNumber: z.string().min(6, "Please provide a valid phone number.").optional(),
  password: strongPasswordSchema,
  confirmPassword: z.string().min(8, "Confirm password is required.")
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Please provide a valid email address.")
});

export const verifyResetOtpSchema = z.object({
  email: z.string().email("Please provide a valid email address."),
  otp: z.string().trim().regex(/^\d{8}$/, "Please enter the 8-digit numeric verification code.")
});

export const resetPasswordSchema = z
  .object({
    grantToken: z.string().min(16).optional(),
    token: z.string().min(1).optional(),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(8, "Confirm password is required.")
  })
  .refine((data) => Boolean((data.grantToken && data.grantToken.trim()) || (data.token && data.token.trim())), {
    message: "Password reset authorization token is required."
  });

function shouldEchoDevLinks(): boolean {
  return !isSmtpConfigured() && !isEmailDeliveryConfigured() && ENV.NODE_ENV !== "production";
}

function resolveSafeAppUrl(req: Request): string {
  if (ENV.APP_URL_CONFIGURED || ENV.NODE_ENV === "production") {
    return ENV.APP_URL;
  }

  const hostHeader = (req.get("host") || "").trim();
  if (/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(hostHeader)) {
    return `${req.protocol === "https" ? "https" : "http"}://${hostHeader}`;
  }

  return ENV.APP_URL;
}

export function parseClientAgent(req: Request) {
  const ua = req.headers["user-agent"] || "";
  let browser = "Chrome";
  let operatingSystem = "macOS";
  let device = "Desktop";

  if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("Safari") && !ua.includes("Chrome")) browser = "Safari";
  else if (ua.includes("Edge")) browser = "Edge";

  if (ua.includes("Windows")) operatingSystem = "Windows";
  else if (ua.includes("Linux")) operatingSystem = "Linux";
  else if (ua.includes("Android")) operatingSystem = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) operatingSystem = "iOS";

  if (ua.includes("Mobile") || ua.includes("Android") || ua.includes("iPhone")) {
    device = "Mobile";
  } else if (ua.includes("iPad") || ua.includes("Tablet")) {
    device = "Tablet";
  }

  const ipAddress = resolveClientIp(req);

  return { browser, operatingSystem, device, ipAddress };
}

function getRequestId(req: Request): string {
  return (req as ObservedRequest).requestId || "";
}

async function buildSafeUserResponse(user: User) {
  const permissions = isAdminRole(user.role) ? await getPermissionsForRole(user.role) : [];
  const meta = ROLE_METADATA[user.role];
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    profilePhoto: user.profilePhoto,
    role: user.role,
    roleTitle: meta.name,
    isAdmin: meta.isAdmin,
    permissions,
    mfaEnabled: Boolean(user.mfaEnabled),
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    lastLogin: user.lastLogin
  };
}

async function verifyUserMfaChallenge(
  userId: string,
  code?: string,
  recoveryCode?: string
): Promise<{ verified: boolean; reason?: string }> {
  const mfa = await getUserMfa(userId);
  if (!mfa || !mfa.enabled) {
    return { verified: true };
  }

  if (code && code.trim()) {
    try {
      const secret = decryptMfaSecret(mfa.secretEncrypted);
      if (verifyTotpCode(secret, code.trim())) {
        return { verified: true };
      }
      return { verified: false, reason: "Invalid verification code." };
    } catch {
      return { verified: false, reason: "MFA secret verification failed." };
    }
  }

  if (recoveryCode && recoveryCode.trim()) {
    const candidateHash = hashRecoveryCode(recoveryCode);
    const idx = mfa.recoveryCodesHash.indexOf(candidateHash);
    if (idx >= 0) {
      const remaining = mfa.recoveryCodesHash.filter((_, i) => i !== idx);
      await upsertUserMfa({
        ...mfa,
        recoveryCodesHash: remaining,
        updatedAt: new Date().toISOString()
      });
      return { verified: true };
    }
    return { verified: false, reason: "Invalid recovery code." };
  }

  return { verified: false, reason: "Multi-factor verification code required." };
}

async function recordFailedAuthAttempt(
  user: User,
  action: "LOGIN_FAILED" | "ADMIN_LOGIN_FAILED" | "MFA_FAILED",
  reasonPrefix: string,
  req: Request
): Promise<boolean> {
  const settings = await getPlatformSettings();
  const nextFailures = (user.failedLoginAttempts || 0) + 1;
  const maxAttempts = Math.max(3, Number(settings.max_failed_logins || 5));
  const lockoutMinutes = Math.max(1, Number(settings.lockout_minutes || 15));
  const shouldLock = nextFailures >= maxAttempts;

  await updateUserById(user.id, {
    failedLoginAttempts: shouldLock ? 0 : nextFailures,
    lockedUntil: shouldLock ? new Date(Date.now() + lockoutMinutes * 60 * 1000).toISOString() : undefined
  });

  await insertAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action,
    targetType: "user",
    targetId: user.id,
    result: "FAILURE",
    reason: shouldLock ? `Locked for ${lockoutMinutes}m after ${maxAttempts} bad attempts` : reasonPrefix,
    requestId: getRequestId(req),
    ipAddress: resolveClientIp(req),
    details: `${reasonPrefix} for ${user.email} (${user.role}).`
  });

  return shouldLock;
}

async function issueAuthenticatedSessionResponse(
  req: Request,
  res: Response,
  user: User,
  mfaVerified: boolean,
  rememberMe = true
) {
  const sessionId = generateUUID();
  const authTime = Math.floor(Date.now() / 1000);
  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sid: sessionId,
    tokenVersion: user.tokenVersion ?? 0,
    mfaVerified,
    authTime
  });

  const refreshToken = signRefreshToken({ userId: user.id });
  const refreshTokenHash = hashToken(refreshToken);
  const clientInfo = parseClientAgent(req);
  const sessionLifetimeMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  const newSession: UserSession = {
    id: sessionId,
    userId: user.id,
    device: clientInfo.device,
    browser: clientInfo.browser,
    operatingSystem: clientInfo.operatingSystem,
    ipAddress: clientInfo.ipAddress,
    country: "US",
    loginTime: new Date().toISOString(),
    refreshTokenHash,
    mfaVerified,
    authTime,
    isActive: true,
    expiresAt: new Date(Date.now() + sessionLifetimeMs).toISOString()
  };

  await insertSession(newSession);
  await updateUserById(user.id, {
    lastLogin: new Date().toISOString(),
    failedLoginAttempts: 0,
    lockedUntil: undefined
  });

  setAuthCookies(res, accessToken, refreshToken, req, rememberMe);
  const csrfToken = ensureCsrfTokenCookie(req, res);

  await insertActivity({
    userId: user.id,
    activityType: "USER_LOGIN",
    activityName: "Account Login",
    description: `User logged in from ${clientInfo.browser} on ${clientInfo.operatingSystem}.`,
    metadata: { ip: clientInfo.ipAddress, device: clientInfo.device }
  });

  if (isAdminRole(user.role)) {
    await insertAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "ADMIN_LOGIN_SUCCESS",
      targetType: "session",
      targetId: sessionId,
      result: "SUCCESS",
      requestId: getRequestId(req),
      ipAddress: clientInfo.ipAddress,
      details: `Administrator ${user.email} (${user.role}) signed in successfully${mfaVerified ? " with MFA" : ""}.`
    });
  }

  const safeUser = await buildSafeUserResponse(user);
  return res.status(200).json({
    success: true,
    message: "Login successful.",
    accessToken,
    refreshToken,
    csrfToken,
    user: safeUser
  });
}

// 1. REGISTER (Strictly candidate role only; never accepts frontend role or shared passcode)
export async function registerHandler(req: Request, res: Response) {
  const settings = await getPlatformSettings();
  if (!settings.allow_registration) {
    return res.status(403).json({
      success: false,
      error: { code: "REGISTRATION_DISABLED", message: "New user registration is currently disabled by administrator." }
    });
  }

  const { fullName, email, phoneNumber, password, confirmPassword, profilePhoto } = req.body;

  if (password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match." }
    });
  }

  const existingEmail = await findUserByEmail(email);
  if (existingEmail) {
    return res.status(409).json({
      success: false,
      error: { code: "EMAIL_EXISTS", message: "An account with this email address already exists." }
    });
  }

  const existingPhone = await findUserByPhone(phoneNumber);
  if (existingPhone) {
    return res.status(409).json({
      success: false,
      error: { code: "PHONE_EXISTS", message: "An account with this phone number already exists." }
    });
  }

  if (ENV.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        code: "EMAIL_PROVIDER_NOT_CONFIGURED",
        message: "Account registration is temporarily unavailable because outbound email verification is not configured."
      }
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const rawVerificationToken = crypto.randomBytes(32).toString("hex");
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  // Always provision public registrations strictly as candidate (deny privilege self-assignment)
  const newUser: User = {
    id: generateUUID(),
    fullName: fullName.trim(),
    email: email.toLowerCase().trim(),
    phoneNumber: phoneNumber.trim(),
    passwordHash,
    profilePhoto: profilePhoto || "/assets/avatar-candidate.svg",
    role: "candidate",
    provider: "local",
    emailVerified: false,
    verificationToken: hashToken(rawVerificationToken),
    verificationTokenExpires: verificationExpires,
    accountStatus: "active",
    tokenVersion: 0,
    failedLoginAttempts: 0,
    passwordResetRequired: false,
    mfaEnabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await insertUser(newUser);

  await insertActivity({
    userId: newUser.id,
    activityType: "ACCOUNT_REGISTERED",
    activityName: "User Registration",
    description: `New candidate account registered for ${newUser.email}.`,
    metadata: { role: "candidate" }
  });

  const appUrl = resolveSafeAppUrl(req);
  try {
    await sendVerificationEmail(newUser.email, rawVerificationToken, appUrl);
  } catch (mailErr) {
    console.warn("[MAIL WARNING] Failed to deliver verification email:", mailErr);
  }

  return res.status(201).json({
    success: true,
    message: "Registration successful. Please verify your email address to complete activation.",
    user: {
      id: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
      role: newUser.role,
      emailVerified: false
    },
    ...(shouldEchoDevLinks()
      ? { verificationLink: `${appUrl}/api/auth/verify-email?token=${rawVerificationToken}` }
      : {})
  });
}

// 2. LOGIN (With lockout, failed-attempt auditing, forced reset gate, and TOTP MFA challenge)
export async function loginHandler(req: Request, res: Response) {
  const { email, password, mfaCode, recoveryCode, rememberMe } = req.body;
  const keepPersistentSession = rememberMe !== false;
  const ipAddress = parseClientAgent(req).ipAddress;
  const requestId = getRequestId(req);

  const user = await findUserByEmail(email);
  if (!user) {
    await insertAuditLog({
      actorId: "anonymous",
      actorEmail: String(email || "").toLowerCase().trim(),
      actorRole: "anonymous",
      action: "LOGIN_FAILED",
      targetType: "user",
      result: "FAILURE",
      reason: "Unknown email",
      requestId,
      ipAddress,
      details: "Failed login attempt for unknown account."
    });
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." }
    });
  }

  if (user.accountStatus !== "active") {
    return res.status(403).json({
      success: false,
      error: { code: "ACCOUNT_LOCKED", message: "Your account is currently inactive or suspended." }
    });
  }

  if (user.lockedUntil && user.lockedUntil > new Date().toISOString()) {
    return res.status(423).json({
      success: false,
      error: {
        code: "TEMPORARILY_LOCKED",
        message: "Account temporarily locked due to repeated failed login attempts. Please try again later."
      }
    });
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    await recordFailedAuthAttempt(
      user,
      isAdminRole(user.role) ? "ADMIN_LOGIN_FAILED" : "LOGIN_FAILED",
      "Invalid password",
      req
    );

    return res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." }
    });
  }

  if (!user.emailVerified) {
    const appUrl = resolveSafeAppUrl(req);
    const rawVerificationToken = crypto.randomBytes(32).toString("hex");
    await updateUserById(user.id, {
      verificationToken: hashToken(rawVerificationToken),
      verificationTokenExpires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });
    try {
      await sendVerificationEmail(user.email, rawVerificationToken, appUrl);
    } catch (err) {
      console.warn("[MAIL WARNING] Failed re-sending verification email:", err);
    }
    return res.status(403).json({
      success: false,
      error: { code: "EMAIL_NOT_VERIFIED", message: "Please verify your email address before logging in." },
      unverifiedUser: {
        email: user.email,
        ...(shouldEchoDevLinks()
          ? { verificationLink: `${appUrl}/api/auth/verify-email?token=${rawVerificationToken}` }
          : {})
      }
    });
  }

  if (user.passwordResetRequired) {
    return res.status(403).json({
      success: false,
      error: {
        code: "PASSWORD_RESET_REQUIRED",
        message: "A security password reset is required before signing in. Use Forgot Password with your recovery link."
      }
    });
  }

  // Enforce TOTP MFA challenge when MFA is enabled on the account
  if (user.mfaEnabled) {
    if (!mfaCode && !recoveryCode) {
      const mfaChallengeToken = signMfaChallengeToken(user.id);
      return res.status(200).json({
        success: true,
        requiresMfa: true,
        mfaChallengeToken,
        message: "Multi-factor verification required to complete sign-in.",
        user: {
          id: user.id,
          email: user.email,
          role: user.role
        }
      });
    }

    const mfaResult = await verifyUserMfaChallenge(user.id, mfaCode, recoveryCode);
    if (!mfaResult.verified) {
      await recordFailedAuthAttempt(user, "MFA_FAILED", mfaResult.reason || "Invalid MFA code", req);
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_MFA_CODE", message: mfaResult.reason || "Invalid MFA code." }
      });
    }
    return issueAuthenticatedSessionResponse(req, res, user, true, keepPersistentSession);
  }

  return issueAuthenticatedSessionResponse(req, res, user, false, keepPersistentSession);
}

// 2b. VERIFY MFA LOGIN CHALLENGE
export async function verifyMfaLoginHandler(req: Request, res: Response) {
  const { mfaChallengeToken, code, recoveryCode } = req.body;
  const challenge = verifyMfaChallengeToken(mfaChallengeToken);
  if (!challenge) {
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_MFA_CHALLENGE", message: "MFA challenge token expired or invalid." }
    });
  }

  const user = await findUserById(challenge.userId);
  if (!user || user.accountStatus !== "active") {
    return res.status(403).json({
      success: false,
      error: { code: "USER_INVALID", message: "Account unavailable." }
    });
  }

  if (user.lockedUntil && user.lockedUntil > new Date().toISOString()) {
    return res.status(423).json({
      success: false,
      error: {
        code: "TEMPORARILY_LOCKED",
        message: "Account temporarily locked due to repeated failed verification attempts."
      }
    });
  }

  const check = await verifyUserMfaChallenge(user.id, code, recoveryCode);
  if (!check.verified) {
    await recordFailedAuthAttempt(user, "MFA_FAILED", check.reason || "Invalid MFA code", req);
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_MFA_CODE", message: check.reason || "Invalid verification code." }
    });
  }

  return issueAuthenticatedSessionResponse(req, res, user, true);
}

// 3. LOGOUT
export async function logoutHandler(req: AuthenticatedRequest, res: Response) {
  const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken;
  let revoked = false;
  if (refreshToken) {
    const hash = hashToken(refreshToken);
    const session = await findSessionByTokenHash(hash);
    if (session) {
      await revokeSessionById(session.id, "LOGOUT");
      revoked = true;
    }
  }
  if (!revoked && req.user?.sessionId) {
    await revokeSessionById(req.user.sessionId, "LOGOUT");
  }

  if (req.user?.userId) {
    await insertActivity({
      userId: req.user.userId,
      activityType: "USER_LOGOUT",
      activityName: "Account Logout",
      description: "User session closed."
    });

    if (isAdminRole(req.user.role)) {
      await insertAuditLog({
        actorId: req.user.userId,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: "ADMIN_LOGOUT",
        targetType: "session",
        targetId: req.user.sessionId,
        result: "SUCCESS",
        requestId: req.requestId || "",
        ipAddress: resolveClientIp(req),
        details: `Administrator ${req.user.email} signed out.`
      });
    }
  }

  clearAuthCookies(res, req);

  return res.status(200).json({
    success: true,
    message: "Successfully logged out."
  });
}

// 4. REFRESH TOKEN (With rotation & replay reuse detection)
export async function refreshTokenHandler(req: Request, res: Response) {
  const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken || req.headers["x-refresh-token"];

  if (!refreshToken || typeof refreshToken !== "string") {
    return res.status(401).json({
      success: false,
      error: { code: "NO_REFRESH_TOKEN", message: "Refresh token missing." }
    });
  }

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    return res.status(401).json({
      success: false,
      error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token expired or invalid." }
    });
  }

  const tokenHash = hashToken(refreshToken);
  const session = await findSessionByTokenHash(tokenHash);
  if (!session) {
    // Detect replay of an already-rotated or revoked refresh token!
    const historicalSession = await findSessionByTokenHashAny(tokenHash);
    if (historicalSession && (!historicalSession.isActive || historicalSession.logoutTime)) {
      await revokeAllUserSessions(historicalSession.userId, "REFRESH_TOKEN_REUSE_DETECTED");
      await incrementUserTokenVersion(historicalSession.userId);
      const compromisedUser = await findUserById(historicalSession.userId);
      await insertAuditLog({
        actorId: historicalSession.userId,
        actorEmail: compromisedUser?.email || "",
        actorRole: compromisedUser?.role || "candidate",
        action: "REFRESH_TOKEN_REUSE_DETECTED",
        targetType: "session",
        targetId: historicalSession.id,
        result: "DENIED",
        reason: "Replayed rotated/revoked refresh token; revoked all active user sessions",
        requestId: getRequestId(req),
        ipAddress: resolveClientIp(req),
        details: `Refresh token reuse detected for user ${historicalSession.userId}; entire session family invalidated.`
      });
      clearAuthCookies(res, req);
      return res.status(401).json({
        success: false,
        error: {
          code: "REFRESH_TOKEN_REUSE_DETECTED",
          message: "Refresh token reuse detected. All active sessions have been revoked for security."
        }
      });
    }

    return res.status(401).json({
      success: false,
      error: { code: "SESSION_REVOKED", message: "Session is inactive or revoked." }
    });
  }

  const user = await findUserById(payload.userId);
  if (!user || user.accountStatus !== "active") {
    return res.status(403).json({
      success: false,
      error: { code: "USER_INVALID", message: "User account unavailable." }
    });
  }

  const rotatedSessionId = generateUUID();
  const preservedAuthTime =
    typeof session.authTime === "number" && session.authTime > 0
      ? session.authTime
      : Math.floor(new Date(session.loginTime).getTime() / 1000) || Math.floor(Date.now() / 1000);
  const preservedMfaVerified = Boolean(session.mfaVerified);

  const newAccessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sid: rotatedSessionId,
    tokenVersion: user.tokenVersion ?? 0,
    mfaVerified: preservedMfaVerified,
    authTime: preservedAuthTime
  });
  const newRefreshToken = signRefreshToken({ userId: user.id });

  const clientInfo = parseClientAgent(req);
  const rotatedSession: UserSession = {
    id: rotatedSessionId,
    userId: user.id,
    device: clientInfo.device,
    browser: clientInfo.browser,
    operatingSystem: clientInfo.operatingSystem,
    ipAddress: clientInfo.ipAddress,
    country: "US",
    loginTime: new Date().toISOString(),
    refreshTokenHash: hashToken(newRefreshToken),
    rotatedFromSessionId: session.id,
    mfaVerified: preservedMfaVerified,
    authTime: preservedAuthTime,
    isActive: true,
    expiresAt: session.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  };

  const rotated = await rotateUserSession(session.id, rotatedSession);
  if (!rotated) {
    await revokeAllUserSessions(user.id, "REFRESH_TOKEN_REUSE_DETECTED");
    await incrementUserTokenVersion(user.id);
    clearAuthCookies(res, req);
    return res.status(401).json({
      success: false,
      error: { code: "REFRESH_TOKEN_REUSE_DETECTED", message: "Concurrent refresh reuse detected; sessions revoked." }
    });
  }

  setAuthCookies(res, newAccessToken, newRefreshToken, req);
  const csrfToken = ensureCsrfTokenCookie(req, res);
  const safeUser = await buildSafeUserResponse(user);

  return res.status(200).json({
    success: true,
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    csrfToken,
    user: safeUser
  });
}

// 5. VERIFY EMAIL (Hashed token lookup + expiry + single-use clearing)
export async function verifyEmailHandler(req: Request, res: Response) {
  const token = req.query.token as string;
  if (!token) {
    return res.status(400).send("Verification token is required.");
  }

  const user = await findValidUserByVerificationToken(hashToken(token));
  if (!user) {
    return res.status(400).send("Invalid or expired email verification token.");
  }

  await updateUserById(user.id, {
    emailVerified: true,
    verificationToken: undefined,
    verificationTokenExpires: undefined
  });

  await insertActivity({
    userId: user.id,
    activityType: "EMAIL_VERIFIED",
    activityName: "Email Verified",
    description: `Email address verified for ${user.email}.`
  });

  const redirectUrl = `/?verified=true&email=${encodeURIComponent(user.email)}`;
  return res.redirect(redirectUrl);
}

// 6. FORGOT PASSWORD (8-digit CSPRNG OTP with keyed HMAC, 60s cooldown, fail-safe email handling)
export async function forgotPasswordHandler(req: Request, res: Response) {
  if (ENV.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        code: "EMAIL_PROVIDER_NOT_CONFIGURED",
        message: "Password recovery email delivery is unavailable because no email provider is configured on this server."
      }
    });
  }

  const { email } = req.body;
  const user = await findUserByEmail(email);

  const neutralResponse = {
    success: true,
    message: "If an account exists with this email address, an 8-digit verification code has been sent."
  };

  if (!user) {
    return res.status(200).json(neutralResponse);
  }

  // Enforce 60-second cooldown silently without leaking account existence
  const inCooldown = await isPasswordResetOtpInCooldown(user.id, 60);
  if (inCooldown) {
    return res.status(200).json(neutralResponse);
  }

  const otp = String(crypto.randomInt(10_000_000, 100_000_000));
  const { otpId } = await issuePasswordResetOtp({
    userId: user.id,
    email: user.email,
    otp,
    ttlMinutes: 8,
    requestIp: resolveClientIp(req),
    userAgent: String(req.headers["user-agent"] || "")
  });

  const appUrl = resolveSafeAppUrl(req);
  try {
    await sendPasswordOtpEmail(user.email, otp, appUrl);
  } catch (err) {
    // Never leave an undisclosed usable OTP in DB when email delivery fails
    await invalidatePasswordResetOtp(otpId);
    console.warn("[MAIL WARNING] Failed delivering password reset OTP email; OTP invalidated safely.", (err as Error)?.message || err);
    await insertActivity({
      userId: user.id,
      activityType: "PASSWORD_OTP_DELIVERY_FAILED",
      activityName: "Password OTP Delivery Failed",
      description: "Email provider failed while dispatching recovery OTP; code invalidated."
    });
    return res.status(200).json(neutralResponse);
  }

  return res.status(200).json(neutralResponse);
}

// 6b. VERIFY PASSWORD RESET OTP (Issues short-lived, single-use reset grant token)
export async function verifyResetOtpHandler(req: Request, res: Response) {
  const { email, otp } = req.body;
  const result = await verifyAndConsumeResetOtp({
    email,
    otp,
    requestIp: resolveClientIp(req)
  });

  if (!result.ok) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_OR_EXPIRED_OTP",
        message: "Verification code is invalid, expired, or has exceeded maximum attempts."
      }
    });
  }

  return res.status(200).json({
    success: true,
    resetGrant: result.grantToken,
    expiresInSeconds: 600,
    message: "Verification code confirmed. Enter your new password within 10 minutes."
  });
}

// 7. RESET PASSWORD (Single-use reset grant or admin recovery token + revokes all sessions + notification email)
export async function resetPasswordHandler(req: Request, res: Response) {
  const { grantToken, token, password, confirmPassword } = req.body;

  if (password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match." }
    });
  }

  const candidateToken = (grantToken || token || "").trim();
  let user: User | null = null;

  const grantResult = await consumePasswordResetGrant(candidateToken);
  if (grantResult) {
    user = await findUserById(grantResult.userId);
  } else {
    // Admin-triggered recovery link token fallback (SHA-256 single-use token on user record)
    user = await findUserByResetToken(hashToken(candidateToken));
  }

  if (!user) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_RESET_TOKEN", message: "Password reset authorization is invalid or has expired." }
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await updateUserById(user.id, {
    passwordHash,
    resetPasswordToken: undefined,
    resetPasswordExpires: undefined,
    passwordResetRequired: false,
    failedLoginAttempts: 0,
    lockedUntil: undefined
  });

  await incrementUserTokenVersion(user.id);
  await revokeAllUserSessions(user.id, "PASSWORD_RESET");
  clearAuthCookies(res, req);

  await insertActivity({
    userId: user.id,
    activityType: "PASSWORD_RESET",
    activityName: "Password Changed",
    description: "User successfully reset account password."
  });

  if (isAdminRole(user.role)) {
    await insertAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "ADMIN_PASSWORD_RESET_COMPLETED",
      targetType: "user",
      targetId: user.id,
      result: "SUCCESS",
      requestId: getRequestId(req),
      ipAddress: resolveClientIp(req),
      details: `Administrator ${user.email} completed password reset and rotated sessions.`
    });
  }

  try {
    await sendPasswordChangedNotificationEmail(user.email, resolveSafeAppUrl(req));
  } catch (err) {
    console.warn("[MAIL WARNING] Failed sending password changed confirmation email:", err);
  }

  return res.status(200).json({
    success: true,
    message: "Password reset successfully. You can now log in with your new password."
  });
}

// 8. CONTROLLED INITIAL SUPER ADMIN BOOTSTRAP (Disabled permanently once provisioned)
export async function getBootstrapStatusHandler(_req: Request, res: Response) {
  const settings = await getPlatformSettings();
  const superAdmins = await countActiveSuperAdmins();
  const completed = settings.initial_setup_completed || superAdmins > 0;
  return res.status(200).json({
    success: true,
    initialSetupCompleted: completed,
    bootstrapTokenConfigured: Boolean(ENV.INITIAL_SUPER_ADMIN_TOKEN && ENV.INITIAL_SUPER_ADMIN_TOKEN.length >= 16)
  });
}

export async function bootstrapSuperAdminHandler(req: Request, res: Response) {
  const settings = await getPlatformSettings();
  const existingSuperAdmins = await countActiveSuperAdmins();
  if (settings.initial_setup_completed || existingSuperAdmins > 0) {
    return res.status(403).json({
      success: false,
      error: {
        code: "BOOTSTRAP_DISABLED",
        message: "Initial Super Admin setup has already been completed and is permanently disabled."
      }
    });
  }

  const { bootstrapToken, fullName, email, phoneNumber, password, confirmPassword } = req.body;
  if (!verifyBootstrapTokenSafe(bootstrapToken)) {
    await insertAuditLog({
      actorId: "anonymous",
      actorEmail: String(email || "").toLowerCase().trim(),
      actorRole: "anonymous",
      action: "SUPER_ADMIN_BOOTSTRAP_FAILED",
      targetType: "system",
      result: "DENIED",
      reason: "Invalid or unconfigured INITIAL_SUPER_ADMIN_TOKEN",
      requestId: getRequestId(req),
      ipAddress: resolveClientIp(req),
      details: "Rejected initial Super Admin bootstrap attempt due to invalid setup token."
    });
    return res.status(403).json({
      success: false,
      error: { code: "INVALID_BOOTSTRAP_TOKEN", message: "Invalid or disabled initial setup token." }
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match." }
    });
  }

  const cleanEmail = email.toLowerCase().trim();
  const existingUser = await findUserByEmail(cleanEmail);
  if (existingUser) {
    return res.status(409).json({
      success: false,
      error: { code: "EMAIL_EXISTS", message: "An account with this email already exists." }
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();
  const superAdmin: User = {
    id: generateUUID(),
    fullName: fullName.trim(),
    email: cleanEmail,
    phoneNumber: (phoneNumber || "+10000000000").trim(),
    passwordHash,
    profilePhoto: "/assets/avatar-admin.svg",
    role: "super_admin",
    provider: "local",
    emailVerified: true,
    accountStatus: "active",
    tokenVersion: 0,
    createdAt: now,
    updatedAt: now
  };

  await insertUser(superAdmin);
  await updatePlatformSettings({ initial_setup_completed: true }, superAdmin.id);

  await insertAuditLog({
    actorId: superAdmin.id,
    actorEmail: superAdmin.email,
    actorRole: "super_admin",
    action: "SUPER_ADMIN_BOOTSTRAPPED",
    targetType: "user",
    targetId: superAdmin.id,
    result: "SUCCESS",
    reason: "Initial controlled Super Admin provisioning",
    requestId: getRequestId(req),
    ipAddress: resolveClientIp(req),
    details: `Initial Super Admin ${superAdmin.email} provisioned; bootstrap locked.`
  });

  const safeUser = await buildSafeUserResponse(superAdmin);
  return res.status(201).json({
    success: true,
    message: "Initial Super Admin created. Setup endpoint is now permanently locked.",
    user: safeUser
  });
}

// 9. ADMIN INVITATION ACCEPTANCE (Single-use hashed invite token -> admin role)
export async function acceptAdminInvitationHandler(req: Request, res: Response) {
  const { token, fullName, phoneNumber, password, confirmPassword } = req.body;
  if (password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match." }
    });
  }

  const invitation = await findValidInvitationByTokenHash(hashToken(token));
  if (!invitation) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_INVITATION_TOKEN", message: "Invitation token is invalid, revoked, or expired." }
    });
  }

  const existingUser = await findUserByEmail(invitation.email);
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();
  let targetUser: User | null = null;

  if (existingUser) {
    await updateUserById(existingUser.id, {
      passwordHash,
      emailVerified: true,
      passwordResetRequired: false,
      ...(fullName ? { fullName: fullName.trim() } : {})
    });
    targetUser = await assignUserRole(existingUser.id, invitation.targetRole, invitation.invitedBy);
  } else {
    targetUser = await insertUser({
      id: generateUUID(),
      fullName: (fullName || invitation.email.split("@")[0]).trim(),
      email: invitation.email,
      phoneNumber: (phoneNumber || "+10000000000").trim(),
      passwordHash,
      profilePhoto: "/assets/avatar-admin.svg",
      role: invitation.targetRole,
      provider: "local",
      emailVerified: true,
      accountStatus: "active",
      tokenVersion: 0,
      createdAt: now,
      updatedAt: now
    });
  }

  if (!targetUser) {
    return res.status(500).json({
      success: false,
      error: { code: "INVITATION_FAILED", message: "Failed provisioning invited administrator account." }
    });
  }

  await markInvitationAccepted(invitation.id, targetUser.id);
  await insertAuditLog({
    actorId: targetUser.id,
    actorEmail: targetUser.email,
    actorRole: targetUser.role,
    action: "ADMIN_INVITATION_ACCEPTED",
    targetType: "invitation",
    targetId: invitation.id,
    result: "SUCCESS",
    reason: `Provisioned via invite from ${invitation.invitedByEmail}`,
    requestId: getRequestId(req),
    ipAddress: resolveClientIp(req),
    details: `${targetUser.email} accepted ${invitation.targetRole} invitation.`
  });

  const safeUser = await buildSafeUserResponse(targetUser);
  return res.status(200).json({
    success: true,
    message: `Administrator account activated with role ${ROLE_METADATA[targetUser.role].name}.`,
    user: safeUser
  });
}

// 10. GET ME / CURRENT USER
export async function getMeHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const user = await findUserById(req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found" } });
  }

  const safeUser = await buildSafeUserResponse(user);
  return res.status(200).json({
    success: true,
    user: safeUser
  });
}

/**
 * Handles direct browser GET visits to /api/login or /api/auth/login while returning 405 to API clients.
 */
export function loginGetFallbackHandler(req: Request, res: Response): void {
  if (typeof req.headers.accept === "string" && req.headers.accept.includes("text/html")) {
    res.redirect(302, "/");
    return;
  }
  res.setHeader("Allow", "POST");
  res.status(405).json({
    success: false,
    error: {
      code: "METHOD_NOT_ALLOWED",
      message: "Use POST with JSON credentials to sign in, or open / in a browser."
    }
  });
}
