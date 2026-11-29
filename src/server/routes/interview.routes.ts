import { Router } from "express";
import { 
  analyzeJdHandler, 
  evaluateInterviewHandler, 
  generateDraftAnswerHandler, 
  evaluateStarHandler, 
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
  saveStarSchema
} from "../controllers/interview.controller";
import { requireAuth } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter } from "../middleware/security";
import { ENV } from "../config/env";

const aiLimiter = createRateLimiter({
  windowMs: ENV.RATE_LIMIT_WINDOW_MS,
  max: ENV.RATE_LIMIT_MAX_AI,
  message: "AI rate limit reached. Please wait a moment before sending additional requests."
});

export const interviewRouter = Router();

interviewRouter.use(requireAuth);

interviewRouter.post("/analyze-jd", aiLimiter, validateBody(analyzeJdSchema), analyzeJdHandler);
interviewRouter.post("/evaluate", aiLimiter, validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
interviewRouter.post("/evaluate-interview", aiLimiter, validateBody(evaluateInterviewSchema), evaluateInterviewHandler);
interviewRouter.post("/generate-draft-answer", aiLimiter, validateBody(generateDraftAnswerSchema), generateDraftAnswerHandler);
interviewRouter.post("/evaluate-star", aiLimiter, validateBody(evaluateStarSchema), evaluateStarHandler);

interviewRouter.get("/", listInterviewsHandler);
interviewRouter.delete("/", clearInterviewsHandler);
interviewRouter.get("/history", listInterviewsHandler);
interviewRouter.get("/history/:id", getInterviewByIdHandler);
interviewRouter.get("/star-stories", listStarStoriesHandler);
interviewRouter.post("/star-stories", validateBody(saveStarSchema), saveStarStoryHandler);
interviewRouter.delete("/star-stories/:id", deleteStarStoryHandler);
interviewRouter.get("/:id", getInterviewByIdHandler);
interviewRouter.delete("/:id", deleteInterviewHandler);
