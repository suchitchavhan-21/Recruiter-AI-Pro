import { Router, type RequestHandler } from "express";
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

function createDefaultResumeLimiter(): RequestHandler {
  return createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AI,
    message: "Resume scan rate limit reached. Please wait a moment before trying again.",
    keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
  });
}

export function createResumeRouter(sharedAiLimiter?: RequestHandler): Router {
  const router = Router();
  const aiLimiter = sharedAiLimiter || createDefaultResumeLimiter();

  router.use(requireAuth);

  router.post("/scan", aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
  router.post("/upload", aiLimiter, enforceAiQuota("resume_scan"), resumeUploadMiddleware, uploadAndScanResumeHandler);
  router.get("/", listResumesHandler);
  router.patch("/:id", validateBody(updateResumeSchema), updateResumeScoreHandler);
  router.delete("/:id", deleteResumeHandler);

  return router;
}

export const resumeRouter = createResumeRouter();
