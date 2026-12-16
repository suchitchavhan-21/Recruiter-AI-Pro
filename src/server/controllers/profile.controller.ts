import { Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { 
  findUserById, 
  updateUserById, 
  deleteUserById, 
  incrementUserTokenVersion,
  insertSession,
  findSessionById,
  hashToken,
  generateUUID,
  revokeAllUserSessions,
  listActivitiesByUserId, 
  countActivitiesByUserId,
  listActiveSessionsByUserId, 
  revokeSessionByIdForUser, 
  insertActivity,
  countActiveSuperAdmins,
  getUserMfa,
  upsertUserMfa
} from "../db/repository";
import { 
  AuthenticatedRequest, 
  clearAuthCookies, 
  setAuthCookies, 
  signAccessToken, 
  signRefreshToken 
} from "../middleware/auth";
import { parsePaginationQuery, safeProfilePhotoSchema, strongPasswordSchema } from "../middleware/validate";
import { parseClientAgent } from "./auth.controller";
import { getPermissionsForRole } from "../db/repository";
import { ROLE_METADATA, isAdminRole } from "../security/rbac";
import { decryptMfaSecret, hashRecoveryCode, verifyTotpCode } from "../security/mfa";
import { sendPasswordChangedNotificationEmail } from "../services/email.service";
import { ENV } from "../config/env";

export const updateProfileSchema = z.object({
  fullName: z.string().min(1, "Full name must not be empty").optional().nullable(),
  phoneNumber: z.string().optional().nullable(),
  profilePhoto: safeProfilePhotoSchema.optional().nullable(),
  currentPassword: z.string().optional().nullable(),
  newPassword: strongPasswordSchema.optional().nullable(),
  mfaCode: z.string().optional().nullable()
});

export async function getProfileHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const user = await findUserById(req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found." } });
  }

  const meta = ROLE_METADATA[user.role];
  const permissions = isAdminRole(user.role) ? await getPermissionsForRole(user.role) : [];

  const userObj = {
    id: user.id,
    fullName: user.fullName,
    name: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber || "",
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

  return res.status(200).json({
    success: true,
    user: userObj,
    ...userObj
  });
}

export async function updateProfileHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const user = await findUserById(req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found." } });
  }

  const { fullName, phoneNumber, profilePhoto, currentPassword, newPassword, mfaCode } = req.body;
  const updates: Partial<typeof user> = {};

  if (typeof fullName === "string" && fullName.trim().length > 0) {
    updates.fullName = fullName.trim();
  }
  if (typeof phoneNumber === "string") {
    updates.phoneNumber = phoneNumber.trim();
  }
  if (typeof profilePhoto === "string" && profilePhoto.trim().length > 0) {
    updates.profilePhoto = profilePhoto.trim();
  }

  let passwordUpdated = false;
  if (newPassword && typeof newPassword === "string" && newPassword.trim().length > 0) {
    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        error: { code: "PASSWORD_REQUIRED", message: "Current password is required to change password." }
      });
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_CURRENT_PASSWORD", message: "Current password is incorrect." }
      });
    }

    if (user.mfaEnabled) {
      const mfa = await getUserMfa(user.id);
      if (mfa?.enabled) {
        const cleanMfa = typeof mfaCode === "string" ? mfaCode.trim() : "";
        let mfaOk = false;
        if (cleanMfa) {
          try {
            const secret = decryptMfaSecret(mfa.secretEncrypted);
            if (verifyTotpCode(secret, cleanMfa)) {
              mfaOk = true;
            }
          } catch {
            // Fall through to recovery code check
          }
          if (!mfaOk && cleanMfa.includes("-")) {
            const candidateHash = hashRecoveryCode(cleanMfa);
            const idx = mfa.recoveryCodesHash.indexOf(candidateHash);
            if (idx >= 0) {
              const remaining = mfa.recoveryCodesHash.filter((_, i) => i !== idx);
              await upsertUserMfa({
                ...mfa,
                recoveryCodesHash: remaining,
                updatedAt: new Date().toISOString()
              });
              mfaOk = true;
            }
          }
        }
        if (!mfaOk) {
          return res.status(403).json({
            success: false,
            error: {
              code: "MFA_CODE_REQUIRED",
              message: "Valid 6-digit authenticator code (or recovery code) is required to change password."
            }
          });
        }
      }
    }

    updates.passwordHash = await bcrypt.hash(newPassword.trim(), 10);
    passwordUpdated = true;
  }

  const currentSession = req.user.sessionId ? await findSessionById(req.user.sessionId) : null;
  const updatedUser = await updateUserById(user.id, updates);

  if (passwordUpdated) {
    const preservedRememberMe = currentSession ? currentSession.rememberMe !== false : true;
    const preservedMfaVerified = currentSession ? Boolean(currentSession.mfaVerified) : Boolean(req.user.mfaVerified);
    const freshAuthTime = Math.floor(Date.now() / 1000);
    const defaultLifetimeMs = preservedRememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const nowIso = new Date().toISOString();
    const preservedExpiresAt =
      currentSession?.expiresAt && currentSession.expiresAt > nowIso
        ? currentSession.expiresAt
        : new Date(Date.now() + defaultLifetimeMs).toISOString();

    const nextTokenVersion = await incrementUserTokenVersion(user.id);
    await revokeAllUserSessions(user.id, "PASSWORD_CHANGED");
    const freshSessionId = generateUUID();
    const freshAccess = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      sid: freshSessionId,
      tokenVersion: nextTokenVersion,
      mfaVerified: preservedMfaVerified,
      authTime: freshAuthTime
    });
    const freshRefresh = signRefreshToken({ userId: user.id, rememberMe: preservedRememberMe });
    const clientInfo = parseClientAgent(req);
    await insertSession({
      id: freshSessionId,
      userId: user.id,
      device: clientInfo.device,
      browser: clientInfo.browser,
      operatingSystem: clientInfo.operatingSystem,
      ipAddress: clientInfo.ipAddress,
      country: "US",
      loginTime: nowIso,
      refreshTokenHash: hashToken(freshRefresh),
      mfaVerified: preservedMfaVerified,
      authTime: freshAuthTime,
      rememberMe: preservedRememberMe,
      isActive: true,
      expiresAt: preservedExpiresAt,
      lastActivityAt: nowIso
    });
    setAuthCookies(res, freshAccess, freshRefresh, req, preservedRememberMe);
    void sendPasswordChangedNotificationEmail(user.email, ENV.APP_URL).catch((err) => {
      console.warn("[MAIL WARNING] Failed sending password changed notification:", (err as Error)?.message || err);
    });
  }

  await insertActivity({
    userId: user.id,
    activityType: "PROFILE_UPDATED",
    activityName: "Profile Update",
    description: passwordUpdated ? "User profile and password updated." : "User profile settings updated."
  });

  const finalUser = updatedUser || user;
  const meta = ROLE_METADATA[finalUser.role];
  const permissions = isAdminRole(finalUser.role) ? await getPermissionsForRole(finalUser.role) : [];
  const userObj = {
    id: finalUser.id,
    fullName: finalUser.fullName,
    name: finalUser.fullName,
    email: finalUser.email,
    phoneNumber: finalUser.phoneNumber || "",
    profilePhoto: finalUser.profilePhoto,
    role: finalUser.role,
    roleTitle: meta.name,
    isAdmin: meta.isAdmin,
    permissions,
    mfaEnabled: Boolean(finalUser.mfaEnabled),
    emailVerified: finalUser.emailVerified,
    updatedAt: finalUser.updatedAt
  };

  return res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    user: userObj,
    ...userObj
  });
}

export async function deleteAccountHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const userId = req.user.userId;
  if (req.user.role === "super_admin") {
    const activeSupers = await countActiveSuperAdmins();
    if (activeSupers <= 1) {
      return res.status(409).json({
        success: false,
        error: {
          code: "LAST_SUPER_ADMIN_PROTECTED",
          message: "Cannot delete the last active Super Admin account."
        }
      });
    }
  }

  if (isAdminRole(req.user.role)) {
    const nowSec = Math.floor(Date.now() / 1000);
    const authAgeSec = req.user.authTime ? nowSec - req.user.authTime : Infinity;
    if (authAgeSec > 15 * 60) {
      return res.status(403).json({
        success: false,
        error: {
          code: "STEP_UP_REQUIRED",
          message: "Recent authentication is required before deleting an administrative account."
        }
      });
    }
  }

  await deleteUserById(userId);
  clearAuthCookies(res, req);

  return res.status(200).json({
    success: true,
    message: "Account and associated data deleted successfully."
  });
}

export async function getActivityHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { limit, offset } = parsePaginationQuery(req.query, 50);
  const [activities, total] = await Promise.all([
    listActivitiesByUserId(req.user.userId, { limit, offset }),
    countActivitiesByUserId(req.user.userId)
  ]);
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    hasMore: offset + activities.length < total,
    activities
  });
}

export async function getSessionsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const sessions = await listActiveSessionsByUserId(req.user.userId);
  return res.status(200).json({
    success: true,
    sessions: sessions.map(s => ({
      id: s.id,
      device: s.device,
      browser: s.browser,
      operatingSystem: s.operatingSystem,
      ipAddress: s.ipAddress,
      loginTime: s.loginTime,
      lastActivityAt: s.lastActivityAt,
      expiresAt: s.expiresAt,
      isActive: s.isActive,
      isCurrent: Boolean(req.user?.sessionId && s.id === req.user.sessionId)
    }))
  });
}

export async function revokeSessionHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const sessionId = req.params.id;
  if (!sessionId) {
    return res.status(400).json({ success: false, error: { code: "INVALID_ID", message: "Session ID is required." } });
  }

  const revoked = await revokeSessionByIdForUser(sessionId, req.user.userId);
  if (!revoked) {
    return res.status(404).json({ success: false, error: { code: "SESSION_NOT_FOUND", message: "Session not found." } });
  }
  const revokedCurrentSession = Boolean(req.user.sessionId && sessionId === req.user.sessionId);
  if (revokedCurrentSession) {
    clearAuthCookies(res, req);
  }
  return res.status(200).json({
    success: true,
    message: "Session revoked.",
    revokedCurrentSession
  });
}
