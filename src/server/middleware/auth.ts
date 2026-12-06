import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ENV } from "../config/env";
import { findSessionById, findUserById } from "../db/repository";
import { isHttpsRequest } from "./security";

/**
 * Constant-time comparison for administrator passcodes using SHA-256 digests
 * to prevent timing side-channel leaks regardless of passcode length.
 */
export function verifyAdminPasscodeSafe(candidateKey?: string): boolean {
  const expected = ENV.ADMIN_PASSCODE.trim();
  const provided = (candidateKey || "").trim();
  if (!expected || !provided) {
    return false;
  }
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
    role: "candidate" | "admin";
    sessionId?: string;
  };
}

export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: "candidate" | "admin";
  sid?: string;
  tokenVersion?: number;
  iat?: number;
  exp?: number;
}

export function signAccessToken(payload: {
  userId: string;
  email: string;
  role: "candidate" | "admin";
  sid?: string;
  tokenVersion?: number;
}): string {
  return jwt.sign(
    {
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
      ...(payload.sid ? { sid: payload.sid } : {}),
      tokenVersion: payload.tokenVersion ?? 0
    },
    ENV.JWT_SECRET,
    { expiresIn: "15m" }
  );
}

export function signRefreshToken(payload: { userId: string }): string {
  return jwt.sign(payload, ENV.JWT_REFRESH_SECRET, {
    expiresIn: "7d",
    jwtid: crypto.randomUUID()
  });
}

export type VerifyTokenResult =
  | { ok: true; payload: AccessTokenPayload }
  | { ok: false; reason: "expired" | "invalid" };

export function verifyAccessTokenDetailed(token: string): VerifyTokenResult {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET) as AccessTokenPayload;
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
    return jwt.verify(token, ENV.JWT_REFRESH_SECRET) as { userId: string };
  } catch {
    return null;
  }
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string, req?: Request) {
  const isHttps = isHttpsRequest(req);
  const sameSite: "none" | "lax" = isHttps ? "none" : "lax";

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
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export function clearAuthCookies(res: Response, req?: Request) {
  const isHttps = isHttpsRequest(req);
  const sameSite: "none" | "lax" = isHttps ? "none" : "lax";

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

  // Header fallback for programmatic clients / iframe isolation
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

    if ((payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        error: {
          code: "TOKEN_REVOKED",
          message: "Your session has been invalidated. Please sign in again."
        }
      });
    }

    if (payload.sid) {
      const session = await findSessionById(payload.sid);
      if (!session || !session.isActive) {
        return res.status(401).json({
          success: false,
          error: {
            code: "SESSION_REVOKED",
            message: "This session has been signed out. Please sign in again."
          }
        });
      }
    }

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
      sessionId: payload.sid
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

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== "admin") {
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

