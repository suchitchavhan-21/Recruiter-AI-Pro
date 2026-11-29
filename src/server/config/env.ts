import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

// Ensure strong cryptographically random keys if not provided in environment
function getOrGenerateSecret(envVarName: string, fallbackName: string): string {
  const value = process.env[envVarName];
  if (value && value.trim().length >= 16) {
    return value.trim();
  }
  
  if (process.env.NODE_ENV === "production" && !value) {
    console.error(`[CRITICAL SECURITY WARNING] ${envVarName} is not configured in production! Generating ephemeral key — all active user sessions will be invalidated on restart/redeploy.`);
  }

  // Generates 256-bit cryptographic random key for this runtime instance
  return crypto.randomBytes(32).toString("hex");
}

export const ENV = {
  PORT: parseInt(process.env.PORT || "3000", 10),
  NODE_ENV: process.env.NODE_ENV || "development",
  APP_URL: process.env.APP_URL || "http://localhost:3000",
  DATABASE_PATH: process.env.DATABASE_PATH || path.join(process.cwd(), "data", "recruiter_ai.db"),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  
  // Python RAG Microservice Integration
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  START_AI_SERVICE: process.env.START_AI_SERVICE === "true",
  PYTHON_BIN: process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3"),

  // JWT & Security Secrets
  JWT_SECRET: getOrGenerateSecret("JWT_SECRET", "jwt_secret"),
  JWT_REFRESH_SECRET: getOrGenerateSecret("JWT_REFRESH_SECRET", "jwt_refresh_secret"),
  // Admin Dashboard Access Control
  ADMIN_PASSCODE: process.env.ADMIN_PASSCODE || "",
  ALLOW_ADMIN_DB_RESET: process.env.ALLOW_ADMIN_DB_RESET === "true",
  
  // SMTP Email Server (Optional)
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: parseInt(process.env.SMTP_PORT || "2525", 10),
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",

  // Rate Limiting Config
  RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 minute
  RATE_LIMIT_MAX_GENERAL: 300,
  RATE_LIMIT_MAX_AUTH: 30,
  RATE_LIMIT_MAX_AI: 50,
  
  // File Upload Config
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  ALLOWED_MIME_TYPES: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "text/plain"
  ]
};
