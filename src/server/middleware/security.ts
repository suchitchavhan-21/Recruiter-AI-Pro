import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { ENV } from "../config/env";

export const CSRF_COOKIE_NAME = "csrf_token";
export const CSRF_HEADER_NAME = "x-csrf-token";

const CSRF_EXEMPT_PATHS = new Set([
  "/login",
  "/register",
  "/auth/login",
  "/auth/register",
  "/auth/mfa/verify",
  "/auth/accept-invitation",
  "/bootstrap/super-admin",
  "/forgot-password",
  "/auth/forgot-password",
  "/verify-reset-otp",
  "/auth/verify-reset-otp",
  "/reset-password",
  "/auth/reset-password",
  "/csrf-token"
]);

export function isHttpsRequest(req?: Request): boolean {
  if (!req) {
    return ENV.APP_URL.startsWith("https://");
  }
  const forwardedProto = req.headers["x-forwarded-proto"];
  const protoVal = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  const proxyHttps =
    Boolean(ENV.TRUST_PROXY) &&
    typeof protoVal === "string" &&
    protoVal.split(",")[0].trim().toLowerCase() === "https";
  return req.secure || proxyHttps || ENV.APP_URL.startsWith("https://");
}

function isLoopbackHost(host: string): boolean {
  const normalized = host.split(":")[0].trim().toLowerCase();
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "[::1]";
}

function isTrustedRequestOrigin(req: Request): boolean {
  const rawOrigin = req.get("origin");
  const rawReferer = req.get("referer");
  const candidate = rawOrigin || rawReferer;
  if (!candidate) {
    return true;
  }
  if (candidate.trim().toLowerCase() === "null") {
    return false;
  }

  let parsedCandidate: URL;
  try {
    parsedCandidate = new URL(candidate);
  } catch {
    return false;
  }

  const configuredOrigins = new Set<string>([ENV.APP_URL]);
  for (const extra of (process.env.ALLOWED_ORIGINS || "").split(",")) {
    const trimmed = extra.trim();
    if (!trimmed) continue;
    try {
      configuredOrigins.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed entry
    }
  }

  if (configuredOrigins.has(parsedCandidate.origin)) {
    return true;
  }

  // Allow local loopback ports when running local/ephemeral tests without a remote APP_URL
  const reqHost = (req.get("host") || "").trim();
  const appUrlIsLoopback = (() => {
    try {
      return isLoopbackHost(new URL(ENV.APP_URL).host);
    } catch {
      return true;
    }
  })();

  if (
    parsedCandidate.host === reqHost &&
    (isLoopbackHost(reqHost) || (!ENV.APP_URL_CONFIGURED && ENV.NODE_ENV !== "production")) &&
    appUrlIsLoopback
  ) {
    return true;
  }

  return false;
}

export function resolveClientIp(req: Request): string {
  // Rely exclusively on Express req.ip (respecting app.set('trust proxy', ...)) rather than spoofable raw X-Forwarded-For headers
  return req.ip || req.socket.remoteAddress || "unknown_ip";
}

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const digestA = crypto.createHash("sha256").update(a).digest();
  const digestB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Issues (or reuses) a double-submit CSRF cookie readable by same-origin JS.
 */
export function ensureCsrfTokenCookie(req: Request, res: Response): string {
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  if (typeof existing === "string" && existing.length >= 32) {
    return existing;
  }

  const token = crypto.randomBytes(32).toString("hex");
  const isHttps = isHttpsRequest(req);
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/"
  });
  return token;
}

/**
 * Enforces double-submit cookie CSRF protection on state-changing requests
 * whenever cookie-based credentials (access_token or refresh_token) are present.
 * Pure Bearer-token API clients without cookies are unaffected.
 */
export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    ensureCsrfTokenCookie(req, res);
    return next();
  }

  // Enforce Origin/Referer allowlist whenever browser origin metadata is present
  if (!isTrustedRequestOrigin(req)) {
    return res.status(403).json({
      success: false,
      error: {
        code: "CSRF_ORIGIN_INVALID",
        message: "Cross-origin state-changing request rejected."
      }
    });
  }

  // Normalize path relative to /api mount or full path
  const normalizedPath = req.path.replace(/^\/api/, "") || "/";
  if (CSRF_EXEMPT_PATHS.has(normalizedPath)) {
    return next();
  }

  const hasAuthCookie = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
  if (!hasAuthCookie) {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get(CSRF_HEADER_NAME);

  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    !timingSafeMatch(cookieToken, headerToken)
  ) {
    return res.status(403).json({
      success: false,
      error: {
        code: "CSRF_TOKEN_INVALID",
        message: "Invalid or missing CSRF verification token."
      }
    });
  }

  return next();
}

interface RateLimitRecord {
  timestamps: number[];
}

interface LimiterBucket {
  store: Map<string, RateLimitRecord>;
  windowMs: number;
}

const registeredLimiterBuckets: LimiterBucket[] = [];

// Clean up stale rate limit entries every 5 minutes across all limiter buckets (unref so tests/CLI exit cleanly)
const rateLimitCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const bucket of registeredLimiterBuckets) {
    const retentionMs = Math.max(300000, bucket.windowMs);
    for (const [ip, record] of bucket.store.entries()) {
      const validTimestamps = record.timestamps.filter(t => now - t < retentionMs);
      if (validTimestamps.length === 0) {
        bucket.store.delete(ip);
      } else {
        record.timestamps = validTimestamps;
      }
    }
  }
}, 300000);
rateLimitCleanupTimer.unref();

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  message: string;
  keyGenerator?: (req: Request) => string;
}

export function createRateLimiter(options: RateLimitOptions) {
  // Dedicated per-limiter store so general API calls don't consume auth/passcode/AI quotas
  const store = new Map<string, RateLimitRecord>();
  registeredLimiterBuckets.push({ store, windowMs: options.windowMs });

  return (req: Request, res: Response, next: NextFunction) => {
    const key = options.keyGenerator ? options.keyGenerator(req) : resolveClientIp(req);

    const now = Date.now();
    let record = store.get(key);

    if (!record) {
      record = { timestamps: [] };
      store.set(key, record);
    }

    record.timestamps = record.timestamps.filter(t => now - t < options.windowMs);

    if (record.timestamps.length >= options.max) {
      const oldestTimestamp = record.timestamps[0];
      const resetTime = oldestTimestamp + options.windowMs;
      const retryAfterSeconds = Math.ceil((resetTime - now) / 1000);

      res.setHeader("Retry-After", retryAfterSeconds);
      res.setHeader("X-RateLimit-Limit", options.max);
      res.setHeader("X-RateLimit-Remaining", 0);
      res.setHeader("X-RateLimit-Reset", Math.ceil(resetTime / 1000));

      return res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: options.message,
          retryAfter: retryAfterSeconds,
          resetTime: new Date(resetTime).toISOString()
        }
      });
    }

    record.timestamps.push(now);

    const remaining = options.max - record.timestamps.length;
    res.setHeader("X-RateLimit-Limit", options.max);
    res.setHeader("X-RateLimit-Remaining", remaining);
    res.setHeader("X-RateLimit-Reset", Math.ceil((now + options.windowMs) / 1000));

    next();
  };
}

export function applySecurityHeaders(req: Request, res: Response, next: NextFunction) {
  // Prevent browsers from MIME sniffing
  res.setHeader("X-Content-Type-Options", "nosniff");

  // Clickjacking protection compatible with preview environment
  res.setHeader("X-Frame-Options", "SAMEORIGIN");

  // Disable legacy XSS auditor (deprecated; modern protection comes from CSP)
  res.setHeader("X-XSS-Protection", "0");

  // Content Security Policy (CSP)
  const isDev = ENV.NODE_ENV !== "production";
  const scriptSrc = isDev ? "'self' 'unsafe-inline'" : "'self'";
  const connectSrc = isDev
    ? "'self' ws: wss: https://generativelanguage.googleapis.com"
    : "'self' https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com";
  const cspDirectives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    `connect-src ${connectSrc}`,
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join("; ");
  res.setHeader("Content-Security-Policy", cspDirectives);

  // Referrer policy
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // Permissions policy for camera & microphone access
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), display-capture=(self)");

  // Cross-Origin isolation / resource boundaries
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");

  // Prevent caching of sensitive authenticated API payloads on browsers/proxies
  if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }

  // HSTS only when served over HTTPS
  if (ENV.NODE_ENV === "production" && isHttpsRequest(req)) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  next();
}
