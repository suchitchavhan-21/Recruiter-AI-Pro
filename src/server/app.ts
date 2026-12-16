import express from "express";
import cookieParser from "cookie-parser";
import { applySecurityHeaders, createRateLimiter, csrfProtectionMiddleware, ensureCsrfTokenCookie, resolveClientIp } from "./middleware/security";
import { requestObservabilityMiddleware } from "./middleware/observability";
import { enforceAiQuota } from "./middleware/aiQuota";
import { centralErrorHandler } from "./middleware/errorHandler";
import { ENV } from "./config/env";
import { getDatabase } from "./db/sqlite";
import { getPlatformSettings } from "./db/repository";
import { isSmtpConfigured } from "./services/email.service";
import { createAuthRouter } from "./routes/auth.routes";
import { profileRouter } from "./routes/profile.routes";
import { createInterviewRouter } from "./routes/interview.routes";
import { createResumeRouter } from "./routes/resume.routes";
import { jobsRouter } from "./routes/jobs.routes";
import { analyticsRouter } from "./routes/analytics.routes";
import { adminRouter } from "./routes/admin.routes";
import { createRagRouter } from "./routes/rag.routes";
import { createLearnRouter } from "./routes/learn.routes";

// Import legacy handler bridges for 100% backward compatibility with all client components
import {
  registerHandler,
  loginHandler,
  loginGetFallbackHandler,
  verifyMfaLoginHandler,
  logoutHandler,
  refreshTokenHandler,
  verifyEmailHandler,
  forgotPasswordHandler,
  verifyResetOtpHandler,
  resetPasswordHandler,
  getBootstrapStatusHandler,
  bootstrapSuperAdminHandler,
  acceptAdminInvitationHandler,
  getMeHandler,
  registerSchema,
  loginSchema,
  mfaVerifyLoginSchema,
  bootstrapSuperAdminSchema,
  acceptInvitationSchema,
  forgotPasswordSchema,
  verifyResetOtpSchema,
  resetPasswordSchema
} from "./controllers/auth.controller";
import { 
  analyzeJdHandler, 
  evaluateInterviewHandler, 
  generateDraftAnswerHandler, 
  evaluateStarHandler, 
  generateFollowUpHandler,
  generateStudyTopicsHandler,
  issueLiveVoiceTokenHandler,
  listInterviewsHandler,
  getInterviewByIdHandler,
  deleteInterviewHandler,
  clearInterviewsHandler,
  listStarStoriesHandler, 
  saveStarStoryHandler, 
  deleteStarStoryHandler,
  analyzeJdSchema,
  evaluateInterviewSchema,
  generateDraftAnswerSchema,
  evaluateStarSchema,
  followUpSchema,
  studyTopicsSchema,
  liveVoiceTokenSchema,
  saveStarSchema
} from "./controllers/interview.controller";
import { 
  uploadAndScanResumeHandler, 
  listResumesHandler, 
  updateResumeScoreHandler,
  deleteResumeHandler, 
  resumeUploadMiddleware,
  updateResumeSchema
} from "./controllers/resume.controller";
import { 
  submitApplicationHandler, 
  listApplicationsHandler, 
  updateStatusHandler,
  deleteApplicationHandler,
  applyJobSchema,
  updateStatusSchema
} from "./controllers/jobs.controller";
import { getDashboardAnalyticsHandler } from "./controllers/analytics.controller";
import { 
  getProfileHandler, 
  updateProfileHandler, 
  deleteAccountHandler, 
  getActivityHandler, 
  getSessionsHandler, 
  revokeSessionHandler,
  updateProfileSchema
} from "./controllers/profile.controller";
import { requireAuth, type AuthenticatedRequest } from "./middleware/auth";
import { validateBody } from "./middleware/validate";

export function createExpressApp(): express.Application {
  const app = express();
  app.disable("x-powered-by");

  app.set("trust proxy", ENV.TRUST_PROXY);

  // Request Correlation & Observability
  app.use(requestObservabilityMiddleware);

  // Basic Body Parsers & Cookie Parser (route-scope 16MB base64 payloads strictly to resume upload/scan paths; 2MB everywhere else)
  const resumeUploadJsonParser = express.json({ limit: "16mb" });
  const standardJsonParser = express.json({ limit: "2mb" });
  const resumeBase64UploadPaths = new Set([
    "/api/scan-resume",
    "/api/resumes",
    "/api/resumes/scan",
    "/api/resumes/upload"
  ]);
  app.use((req, res, next) => {
    if (resumeBase64UploadPaths.has(req.path)) {
      return resumeUploadJsonParser(req, res, next);
    }
    return standardJsonParser(req, res, next);
  });
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  // Security Headers Middleware
  app.use(applySecurityHeaders);

  // Sliding-window rate limiters for API endpoints (including direct bridge routes)
  const generalLimiter = createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_GENERAL,
    message: "Too many API requests. Please slow down and try again shortly."
  });
  const authLimiter = createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AUTH,
    message: "Too many authentication attempts. Please wait 1 minute before trying again."
  });
  const aiLimiter = createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AI,
    message: "AI rate limit reached. Please wait a moment before sending additional requests.",
    keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
  });

  app.use("/api", generalLimiter);
  app.use("/api", csrfProtectionMiddleware);

  // Enforce platform maintenance_mode on non-admin API routes while keeping auth/health/admin active
  app.use("/api", async (req, res, next) => {
    const p = req.path || "";
    if (
      p === "/health" ||
      p === "/csrf-token" ||
      p.startsWith("/bootstrap") ||
      p.startsWith("/auth") ||
      p === "/login" ||
      p === "/logout" ||
      p === "/verify-email" ||
      p === "/refresh-token" ||
      p === "/profile" ||
      p === "/me" ||
      p.startsWith("/admin")
    ) {
      return next();
    }
    try {
      const settings = await getPlatformSettings();
      if (settings.maintenance_mode) {
        return res.status(503).json({
          success: false,
          error: {
            code: "MAINTENANCE_MODE",
            message: "Recruiter AI Pro is undergoing scheduled maintenance. Please check back shortly."
          }
        });
      }
    } catch {
      // Allow traffic cleanly if settings table is not yet initialized
    }
    return next();
  });

  // CSRF Token Bootstrap Endpoint
  app.get("/api/csrf-token", (req, res) => {
    const csrfToken = ensureCsrfTokenCookie(req, res);
    res.status(200).json({ success: true, csrfToken });
  });

  // Health Check Endpoint (validates SQLite database connectivity and AI readiness)
  app.get("/api/health", (req, res) => {
    let dbOk = false;
    try {
      const row = getDatabase().prepare("SELECT 1 AS ok").get() as { ok?: number } | undefined;
      dbOk = row?.ok === 1;
    } catch {
      dbOk = false;
    }

    const geminiConfigured = Boolean(
      ENV.GEMINI_API_KEY &&
      ENV.GEMINI_API_KEY.trim().length > 10 &&
      !ENV.GEMINI_API_KEY.startsWith("mock_")
    );
    const smtpConfigured = isSmtpConfigured();

    const status = dbOk ? "ok" : "degraded";
    res.status(dbOk ? 200 : 503).json({
      status,
      timestamp: new Date().toISOString(),
      service: "Recruiter AI Pro Engine",
      checks: {
        database: dbOk ? "ok" : "error",
        geminiConfigured,
        smtpConfigured
      }
    });
  });

  // ----------------------------------------------------
  // PRIMARY MODULAR ROUTERS
  // ----------------------------------------------------
  app.use("/api/auth", createAuthRouter(authLimiter));
  app.use("/api/profile", profileRouter);
  app.use("/api/interviews", createInterviewRouter(aiLimiter));
  app.use("/api/resumes", createResumeRouter(aiLimiter));
  app.use("/api/applications", jobsRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/rag", createRagRouter(aiLimiter));
  app.use("/api/learn", createLearnRouter(aiLimiter));

  // ----------------------------------------------------
  // DIRECT BACKWARD-COMPATIBLE API BRIDGES
  // (Guarantees every frontend button & fetch url continues working instantly)
  // ----------------------------------------------------
  // Auth & Controlled Bootstrap Bridges
  app.get("/api/bootstrap/status", getBootstrapStatusHandler);
  app.post("/api/bootstrap/super-admin", authLimiter, validateBody(bootstrapSuperAdminSchema), bootstrapSuperAdminHandler);
  app.post("/api/register", authLimiter, validateBody(registerSchema), registerHandler);
  app.get("/api/login", loginGetFallbackHandler);
  app.post("/api/login", authLimiter, validateBody(loginSchema), loginHandler);
  app.post("/api/auth/mfa/verify", authLimiter, validateBody(mfaVerifyLoginSchema), verifyMfaLoginHandler);
  app.post("/api/auth/accept-invitation", authLimiter, validateBody(acceptInvitationSchema), acceptAdminInvitationHandler);
  app.post("/api/logout", logoutHandler);
  app.post("/api/refresh-token", authLimiter, refreshTokenHandler);
  app.get("/api/verify-email", authLimiter, verifyEmailHandler);
  app.post("/api/forgot-password", authLimiter, validateBody(forgotPasswordSchema), forgotPasswordHandler);
  app.post("/api/verify-reset-otp", authLimiter, validateBody(verifyResetOtpSchema), verifyResetOtpHandler);
  app.post("/api/reset-password", authLimiter, validateBody(resetPasswordSchema), resetPasswordHandler);
  app.get("/api/me", requireAuth, getMeHandler);

  // Profile Bridges
  app.get("/api/profile", requireAuth, getProfileHandler);
  app.put("/api/profile", requireAuth, validateBody(updateProfileSchema), updateProfileHandler);
  app.delete("/api/account", requireAuth, deleteAccountHandler);
  app.get("/api/activity", requireAuth, getActivityHandler);
  app.get("/api/sessions", requireAuth, getSessionsHandler);
  app.delete("/api/sessions/:id", requireAuth, revokeSessionHandler);

  // Interview & AI Bridges
  app.get("/api/interviews", requireAuth, listInterviewsHandler);
  app.delete("/api/interviews", requireAuth, clearInterviewsHandler);
  app.get("/api/interviews/history", requireAuth, listInterviewsHandler);
  app.get("/api/interviews/:id", requireAuth, getInterviewByIdHandler);
  app.delete("/api/interviews/:id", requireAuth, deleteInterviewHandler);
  app.post("/api/analyze-jd", requireAuth, aiLimiter, enforceAiQuota("analyze_jd"), validateBody(analyzeJdSchema), analyzeJdHandler);
  app.post("/api/study-topics", requireAuth, aiLimiter, enforceAiQuota("study_plan"), validateBody(studyTopicsSchema), generateStudyTopicsHandler);
  app.post("/api/evaluate-interview", requireAuth, aiLimiter, enforceAiQuota("evaluate_interview"), validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
  app.post("/api/generate-draft-answer", requireAuth, aiLimiter, enforceAiQuota("generate_draft"), validateBody(generateDraftAnswerSchema), generateDraftAnswerHandler);
  app.post("/api/evaluate-star", requireAuth, aiLimiter, enforceAiQuota("evaluate_star"), validateBody(evaluateStarSchema), evaluateStarHandler);
  app.post("/api/follow-up-question", requireAuth, aiLimiter, enforceAiQuota("follow_up_probe"), validateBody(followUpSchema), generateFollowUpHandler);
  app.post("/api/live-token", requireAuth, aiLimiter, enforceAiQuota("live_voice_session"), validateBody(liveVoiceTokenSchema), issueLiveVoiceTokenHandler);
  app.get("/api/star-stories", requireAuth, listStarStoriesHandler);
  app.post("/api/star-stories", requireAuth, validateBody(saveStarSchema), saveStarStoryHandler);
  app.delete("/api/star-stories/:id", requireAuth, deleteStarStoryHandler);

  // Resume Bridges
  app.post("/api/scan-resume", requireAuth, aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
  app.post("/api/resumes", requireAuth, aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
  app.get("/api/resumes", requireAuth, listResumesHandler);
  app.patch("/api/resumes/:id", requireAuth, validateBody(updateResumeSchema), updateResumeScoreHandler);
  app.delete("/api/resumes/:id", requireAuth, deleteResumeHandler);

  // Job Application Bridges
  app.post("/api/applications", requireAuth, validateBody(applyJobSchema), submitApplicationHandler);
  app.get("/api/applications", requireAuth, listApplicationsHandler);
  app.patch("/api/applications/:id/status", requireAuth, validateBody(updateStatusSchema), updateStatusHandler);
  app.delete("/api/applications/:id", requireAuth, deleteApplicationHandler);

  // Analytics Bridges
  app.get("/api/dashboard", requireAuth, getDashboardAnalyticsHandler);

  // Return clean JSON 404 for unknown API endpoints instead of falling through to SPA HTML
  app.use("/api", (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: `API endpoint not found: ${req.method} ${req.originalUrl}`
      }
    });
  });

  // Centralized Error Handling Middleware
  app.use(centralErrorHandler);

  return app;
}
