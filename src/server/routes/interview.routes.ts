import { Router } from "express";
import { 
  analyzeJdHandler, 
  evaluateInterviewHandler, 
  generateDraftAnswerHandler, 
  evaluateStarHandler, 
  generateFollowUpHandler,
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
  saveStarSchema
} from "../controllers/interview.controller";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { enforceAiQuota } from "../middleware/aiQuota";
import { ENV } from "../config/env";

const aiLimiter = createRateLimiter({
  windowMs: ENV.RATE_LIMIT_WINDOW_MS,
  max: ENV.RATE_LIMIT_MAX_AI,
  message: "AI rate limit reached. Please wait a moment before sending additional requests.",
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
});

export const interviewRouter = Router();

interviewRouter.use(requireAuth);

interviewRouter.post("/analyze-jd", aiLimiter, enforceAiQuota("analyze_jd"), validateBody(analyzeJdSchema), analyzeJdHandler);
interviewRouter.post("/evaluate", aiLimiter, enforceAiQuota("evaluate_interview"), validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
interviewRouter.post("/evaluate-interview", aiLimiter, enforceAiQuota("evaluate_interview"), validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
interviewRouter.post("/generate-draft-answer", aiLimiter, enforceAiQuota("generate_draft"), validateBody(generateDraftAnswerSchema), generateDraftAnswerHandler);
interviewRouter.post("/evaluate-star", aiLimiter, enforceAiQuota("evaluate_star"), validateBody(evaluateStarSchema), evaluateStarHandler);
interviewRouter.post("/follow-up", aiLimiter, enforceAiQuota("follow_up_probe"), validateBody(followUpSchema), generateFollowUpHandler);

interviewRouter.get("/", listInterviewsHandler);
interviewRouter.delete("/", clearInterviewsHandler);
interviewRouter.get("/history", listInterviewsHandler);
interviewRouter.get("/history/:id", getInterviewByIdHandler);
interviewRouter.get("/star-stories", listStarStoriesHandler);
interviewRouter.post("/star-stories", validateBody(saveStarSchema), saveStarStoryHandler);
interviewRouter.delete("/star-stories/:id", deleteStarStoryHandler);
interviewRouter.get("/:id", getInterviewByIdHandler);
interviewRouter.delete("/:id", deleteInterviewHandler);
