import { Router, type RequestHandler } from "express";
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
} from "../controllers/interview.controller";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { enforceAiQuota } from "../middleware/aiQuota";
import { ENV } from "../config/env";

function createDefaultAiLimiter(): RequestHandler {
  return createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AI,
    message: "AI rate limit reached. Please wait a moment before sending additional requests.",
    keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
  });
}

export function createInterviewRouter(sharedAiLimiter?: RequestHandler): Router {
  const router = Router();
  const aiLimiter = sharedAiLimiter || createDefaultAiLimiter();

  router.use(requireAuth);

  router.post("/analyze-jd", aiLimiter, enforceAiQuota("analyze_jd"), validateBody(analyzeJdSchema), analyzeJdHandler);
  router.post("/study-topics", aiLimiter, enforceAiQuota("study_plan"), validateBody(studyTopicsSchema), generateStudyTopicsHandler);
  router.post("/evaluate", aiLimiter, enforceAiQuota("evaluate_interview"), validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
  router.post("/evaluate-interview", aiLimiter, enforceAiQuota("evaluate_interview"), validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
  router.post("/generate-draft-answer", aiLimiter, enforceAiQuota("generate_draft"), validateBody(generateDraftAnswerSchema), generateDraftAnswerHandler);
  router.post("/evaluate-star", aiLimiter, enforceAiQuota("evaluate_star"), validateBody(evaluateStarSchema), evaluateStarHandler);
  router.post("/follow-up", aiLimiter, enforceAiQuota("follow_up_probe"), validateBody(followUpSchema), generateFollowUpHandler);
  router.post("/live-token", aiLimiter, enforceAiQuota("live_voice_session"), validateBody(liveVoiceTokenSchema), issueLiveVoiceTokenHandler);

  router.get("/", listInterviewsHandler);
  router.delete("/", clearInterviewsHandler);
  router.get("/history", listInterviewsHandler);
  router.get("/history/:id", getInterviewByIdHandler);
  router.get("/star-stories", listStarStoriesHandler);
  router.post("/star-stories", validateBody(saveStarSchema), saveStarStoryHandler);
  router.delete("/star-stories/:id", deleteStarStoryHandler);
  router.get("/:id", getInterviewByIdHandler);
  router.delete("/:id", deleteInterviewHandler);

  return router;
}

export const interviewRouter = createInterviewRouter();
