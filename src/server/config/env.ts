import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const DEFAULT_LOCAL_APP_URL = "http://localhost:3000";

// Require configured secret (>= 16 chars) in strict production unless ALLOW_EPHEMERAL_SECRETS=true is explicitly set.
function getOrGenerateSecret(envVarName: string): string {
  const value = process.env[envVarName];
  if (value && value.trim().length >= 16) {
    return value.trim();
  }

  if (process.env.NODE_ENV === "production") {
    if (process.env.ALLOW_EPHEMERAL_SECRETS === "true") {
      console.warn(
        `[SECURITY WARN] ${envVarName} is missing or <16 chars with ALLOW_EPHEMERAL_SECRETS=true; using ephemeral signing key.`
      );
    } else {
      throw new Error(
        `[SECURITY FATAL] ${envVarName} must be set to at least 16 characters when NODE_ENV=production.`
      );
    }
  }

  // Generates 256-bit cryptographic random key in memory
  return crypto.randomBytes(32).toString("hex");
}

function parseTrustProxy(raw?: string): boolean | number | string {
  if (!raw) return process.env.NODE_ENV === "production" ? 1 : false;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "true") return true;
  if (trimmed === "false" || trimmed === "0") return false;
  const numeric = Number(trimmed);
  if (Number.isInteger(numeric) && numeric >= 0) return numeric;
  return raw.trim();
}

export function normalizeSafeAppUrl(raw?: string): string {
  if (!raw || !raw.trim()) return DEFAULT_LOCAL_APP_URL;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Ignore malformed URL and fall back safely
  }
  return DEFAULT_LOCAL_APP_URL;
}

const rawAppUrlConfigured = Boolean(process.env.APP_URL && process.env.APP_URL.trim());

export const ENV = {
  PORT: parseInt(process.env.PORT || "3000", 10),
  NODE_ENV: process.env.NODE_ENV || "development",
  APP_URL: normalizeSafeAppUrl(process.env.APP_URL),
  APP_URL_CONFIGURED: rawAppUrlConfigured,
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  DATABASE_PATH: process.env.DATABASE_PATH || path.join(process.cwd(), "data", "recruiter_ai.db"),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",

  // Python RAG Microservice Integration
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  AI_SERVICE_SECRET: (() => {
    const raw = (process.env.AI_SERVICE_SECRET || "").trim();
    if (process.env.NODE_ENV === "production" && raw && raw.length < 16) {
      throw new Error("[SECURITY FATAL] AI_SERVICE_SECRET must be at least 16 characters when configured in production.");
    }
    return raw;
  })(),
  START_AI_SERVICE: process.env.START_AI_SERVICE === "true",
  PYTHON_BIN: process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3"),

  // JWT & Security Secrets
  JWT_SECRET: getOrGenerateSecret("JWT_SECRET"),
  JWT_REFRESH_SECRET: (() => {
    const refresh = getOrGenerateSecret("JWT_REFRESH_SECRET");
    const access = getOrGenerateSecret("JWT_SECRET");
    if (process.env.NODE_ENV === "production" && refresh === access) {
      throw new Error("[SECURITY FATAL] JWT_SECRET and JWT_REFRESH_SECRET must be distinct in production.");
    }
    return refresh;
  })(),
  SESSION_IDLE_TIMEOUT_MINUTES: Math.max(0, parseInt(process.env.SESSION_IDLE_TIMEOUT_MINUTES || "60", 10) || 60),
  ADMIN_SESSION_IDLE_TIMEOUT_MINUTES: Math.max(
    0,
    parseInt(process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES || "30", 10) || 30
  ),
  OTP_HMAC_SECRET: (() => {
    const raw = process.env.OTP_HMAC_SECRET;
    if (raw && raw.trim().length >= 16) return raw.trim();
    return getOrGenerateSecret("JWT_SECRET");
  })(),
  // One-time Super Admin Bootstrap & Security Policy Config
  INITIAL_SUPER_ADMIN_TOKEN: (process.env.INITIAL_SUPER_ADMIN_TOKEN || "").trim(),
  ALLOW_LEGACY_JSON_IMPORT: process.env.ALLOW_LEGACY_JSON_IMPORT === "true",
  REQUIRE_ADMIN_MFA: process.env.REQUIRE_ADMIN_MFA === "true",
  ALLOW_ADMIN_DB_RESET: process.env.ALLOW_ADMIN_DB_RESET === "true",

  // External Append-Only Audit Log Sink (Cloud Logging stdout JSON & optional webhook forwarder)
  AUDIT_LOG_STDOUT_JSON: process.env.AUDIT_LOG_STDOUT_JSON === "true",
  AUDIT_LOG_SINK_URL: (process.env.AUDIT_LOG_SINK_URL || "").trim(),
  AUDIT_LOG_SINK_TOKEN: (process.env.AUDIT_LOG_SINK_TOKEN || "").trim(),

  // Email Provider Configuration (Google Gmail HTTP API / Resend HTTP API primary; Gmail/SMTP adapter supported)
  EMAIL_PROVIDER: (
    process.env.EMAIL_PROVIDER ||
    (process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN
      ? "gmail_api"
      : process.env.GMAIL_APP_PASSWORD
      ? "gmail_smtp"
      : process.env.EMAIL_API_KEY
      ? "resend"
      : process.env.SMTP_HOST
      ? "smtp"
      : "console")
  )
    .trim()
    .toLowerCase(),
  EMAIL_API_KEY: (process.env.EMAIL_API_KEY || "").trim(),
  EMAIL_FROM: (process.env.EMAIL_FROM || process.env.SMTP_USER || "noreply@recruiter-ai-pro.local").trim(),
  EMAIL_FROM_NAME: (process.env.EMAIL_FROM_NAME || "Recruiter AI Pro").trim(),

  // Google Gmail HTTP API (OAuth2 HTTPS REST) & Gmail App Password Config
  GMAIL_CLIENT_ID: (process.env.GMAIL_CLIENT_ID || "").trim(),
  GMAIL_CLIENT_SECRET: (process.env.GMAIL_CLIENT_SECRET || "").trim(),
  GMAIL_REFRESH_TOKEN: (process.env.GMAIL_REFRESH_TOKEN || "").trim(),
  GMAIL_APP_PASSWORD: (process.env.GMAIL_APP_PASSWORD || "").trim(),

  // SMTP Email Server (Optional adapter)
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "2525", 10),
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",

  // Rate Limiting & Per-User Quota Config
  RATE_LIMIT_WINDOW_MS: 60 * 1000,
  RATE_LIMIT_MAX_GENERAL: parseInt(process.env.RATE_LIMIT_MAX_GENERAL || "300", 10),
  RATE_LIMIT_MAX_AUTH: parseInt(process.env.RATE_LIMIT_MAX_AUTH || "30", 10),
  RATE_LIMIT_MAX_AI: 50,
  AI_DAILY_USER_LIMIT: parseInt(process.env.AI_DAILY_USER_LIMIT || "100", 10),

  // File Upload Config
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,
  ALLOWED_MIME_TYPES: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/rtf",
    "text/rtf",
    "text/plain",
    "text/markdown"
  ]
};
