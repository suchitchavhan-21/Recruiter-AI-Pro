import { Response } from "express";
import bcrypt from "bcryptjs";
import { 
  listAllUsers, 
  countAllUsers,
  findUserById, 
  updateUserById, 
  deleteUserById, 
  incrementUserTokenVersion,
  revokeAllUserSessions,
  listAllActivities, 
  countAllActivities,
  resetDatabaseState, 
  insertAuditLog 
} from "../db/repository";
import { AuthenticatedRequest, verifyAdminPasscodeSafe } from "../middleware/auth";
import { resolveClientIp } from "../middleware/security";
import { strongPasswordSchema } from "../middleware/validate";
import { ENV } from "../config/env";

// 1. LIST ALL USERS (Paginated)
export async function adminListUsersHandler(req: AuthenticatedRequest, res: Response) {
  const limitRaw = parseInt(String(req.query.limit || "50"), 10);
  const offsetRaw = parseInt(String(req.query.offset || "0"), 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 50;
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

  const [users, total] = await Promise.all([
    listAllUsers({ limit, offset }),
    countAllUsers()
  ]);

  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    users: users.map(u => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phoneNumber: u.phoneNumber,
      profilePhoto: u.profilePhoto,
      role: u.role,
      emailVerified: u.emailVerified,
      accountStatus: u.accountStatus,
      createdAt: u.createdAt,
      lastLogin: u.lastLogin
    }))
  });
}

// 2. TOGGLE USER STATUS (DEACTIVATE / ACTIVATE)
export async function adminToggleUserStatusHandler(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const rawStatus = req.body?.status; // "active" | "inactive" | "blocked"
  const allowedStatuses = ["active", "inactive", "blocked"] as const;

  if (typeof rawStatus !== "string" || !allowedStatuses.includes(rawStatus as any)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_STATUS", message: "Status must be explicitly provided as one of: active, inactive, blocked." }
    });
  }
  const targetStatus = rawStatus as (typeof allowedStatuses)[number];

  const user = await findUserById(id);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found." } });
  }

  // Prevent admin self-deactivation
  if (user.id === req.user?.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_DEACTIVATE_SELF", message: "You cannot deactivate your own administrative account." }
    });
  }

  const updated = await updateUserById(id, { accountStatus: targetStatus });
  if (targetStatus !== "active") {
    await incrementUserTokenVersion(id);
    await revokeAllUserSessions(id);
  }

  await insertAuditLog({
    adminUserId: req.user!.userId,
    adminEmail: req.user!.email,
    action: "USER_STATUS_CHANGE",
    targetUserId: id,
    details: `Changed account status of ${user.email} to ${targetStatus}.`,
    ipAddress: resolveClientIp(req)
  });

  return res.status(200).json({
    success: true,
    message: `Account status updated to ${targetStatus}.`,
    user: updated ? {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      role: updated.role,
      accountStatus: updated.accountStatus,
      updatedAt: updated.updatedAt
    } : null
  });
}

// 3. ADMIN RESET USER PASSWORD
export async function adminResetUserPasswordHandler(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  const { newPassword } = req.body;
  const parsedPassword = strongPasswordSchema.safeParse(newPassword);

  if (!parsedPassword.success) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PASSWORD",
        message: parsedPassword.error.issues[0]?.message || "New password does not meet security complexity requirements."
      }
    });
  }

  const user = await findUserById(id);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found." } });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await updateUserById(id, { passwordHash });
  await incrementUserTokenVersion(id);
  await revokeAllUserSessions(id);

  await insertAuditLog({
    adminUserId: req.user!.userId,
    adminEmail: req.user!.email,
    action: "ADMIN_RESET_PASSWORD",
    targetUserId: id,
    details: `Admin reset password for ${user.email}.`,
    ipAddress: resolveClientIp(req)
  });

  return res.status(200).json({
    success: true,
    message: `Password reset successfully for ${user.email}.`
  });
}

// 4. ADMIN DELETE USER
export async function adminDeleteUserHandler(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;

  if (id === req.user?.userId) {
    return res.status(400).json({
      success: false,
      error: { code: "CANNOT_DELETE_SELF", message: "You cannot delete your own administrative account." }
    });
  }

  const user = await findUserById(id);
  if (!user) {
    return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found." } });
  }

  await deleteUserById(id);

  await insertAuditLog({
    adminUserId: req.user!.userId,
    adminEmail: req.user!.email,
    action: "ADMIN_DELETE_USER",
    targetUserId: id,
    details: `Deleted user ${user.email} (${user.id}).`,
    ipAddress: resolveClientIp(req)
  });

  return res.status(200).json({
    success: true,
    message: `User ${user.email} has been permanently deleted.`
  });
}

// 5. LIST SYSTEM AUDIT LOGS & ACTIVITIES (Paginated)
export async function adminListActivitiesHandler(req: AuthenticatedRequest, res: Response) {
  const limitRaw = parseInt(String(req.query.limit || "100"), 10);
  const offsetRaw = parseInt(String(req.query.offset || "0"), 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 100;
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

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

// 6. RESET DEMO DATABASE
export async function adminResetDatabaseHandler(req: AuthenticatedRequest, res: Response) {
  if (req.body?.confirm !== "RESET_DATABASE") {
    return res.status(400).json({
      success: false,
      error: {
        code: "CONFIRMATION_REQUIRED",
        message: "Explicit confirmation required: send { \"confirm\": \"RESET_DATABASE\" } to proceed."
      }
    });
  }

  if (!ENV.ALLOW_ADMIN_DB_RESET) {
    return res.status(403).json({
      success: false,
      error: {
        code: ENV.NODE_ENV === "production" ? "PRODUCTION_RESET_DISABLED" : "ADMIN_RESET_DISABLED",
        message: "Database reset is disabled unless ALLOW_ADMIN_DB_RESET=true."
      }
    });
  }

  await resetDatabaseState(req.user?.userId);

  await insertAuditLog({
    adminUserId: req.user!.userId,
    adminEmail: req.user!.email,
    action: "DATABASE_RESET",
    details: "Admin triggered confirmed database reset.",
    ipAddress: resolveClientIp(req)
  });

  return res.status(200).json({
    success: true,
    message: "Test database reset successfully. Active admin account preserved."
  });
}

// 7. VERIFY ADMIN PASSCODE
export async function verifyAdminPasscodeHandler(req: AuthenticatedRequest, res: Response) {
  const { passcode } = req.body;
  if (!passcode || typeof passcode !== "string" || !ENV.ADMIN_PASSCODE || ENV.ADMIN_PASSCODE.trim().length < 8) {
    return res.status(400).json({
      success: false,
      error: { code: "PASSCODE_UNAVAILABLE", message: "Administrator passcode verification is not configured or passcode is missing." }
    });
  }

  if (verifyAdminPasscodeSafe(passcode)) {
    if (req.user?.userId) {
      await updateUserById(req.user.userId, { role: "admin" });
      await insertAuditLog({
        adminUserId: req.user.userId,
        adminEmail: req.user.email,
        action: "ADMIN_ROLE_ELEVATED",
        targetUserId: req.user.userId,
        details: `User ${req.user.email} elevated to admin via passcode.`,
        ipAddress: resolveClientIp(req)
      });
    }
    return res.status(200).json({ success: true, message: "Administrative authorization confirmed." });
  }

  if (req.user?.userId) {
    await insertAuditLog({
      adminUserId: req.user.userId,
      adminEmail: req.user.email,
      action: "ADMIN_PASSCODE_FAILED",
      targetUserId: req.user.userId,
      details: `Failed admin passcode elevation attempt by ${req.user.email}.`,
      ipAddress: resolveClientIp(req)
    });
  }

  return res.status(403).json({ success: false, error: { code: "INVALID_PASSCODE", message: "Invalid administrator passcode." } });
}
