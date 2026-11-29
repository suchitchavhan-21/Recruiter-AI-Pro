import { Router } from "express";
import { 
  uploadAndScanResumeHandler, 
  listResumesHandler, 
  updateResumeScoreHandler,
  deleteResumeHandler, 
  resumeUploadMiddleware,
  updateResumeSchema
} from "../controllers/resume.controller";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { enforceAiQuota } from "../middleware/aiQuota";
import { ENV } from "../config/env";

const aiLimiter = createRateLimiter({
  windowMs: ENV.RATE_LIMIT_WINDOW_MS,
  max: ENV.RATE_LIMIT_MAX_AI,
  message: "Resume scan rate limit reached. Please wait a moment before trying again.",
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
});

export const resumeRouter = Router();

resumeRouter.use(requireAuth);

resumeRouter.post("/scan", aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
resumeRouter.post("/upload", aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
resumeRouter.get("/", listResumesHandler);
resumeRouter.patch("/:id", validateBody(updateResumeSchema), updateResumeScoreHandler);
resumeRouter.delete("/:id", deleteResumeHandler);
