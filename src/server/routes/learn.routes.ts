import { Router, type RequestHandler } from "express";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { enforceAiQuota } from "../middleware/aiQuota";
import { ENV } from "../config/env";
import {
  askLessonTutorHandler,
  createLearningPathHandler,
  createLearningPathSchema,
  deleteLearningPathHandler,
  generateOrLoadModuleLessonHandler,
  getLearningPathByIdHandler,
  gradeLearningAttemptHandler,
  gradeLearningAttemptSchema,
  listLearningPathsHandler,
  tutorChatSchema
} from "../controllers/learn.controller";

function createDefaultLearnAiLimiter(): RequestHandler {
  return createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AI,
    message: "AI rate limit reached. Please wait a moment before sending additional learning requests.",
    keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
  });
}

export function createLearnRouter(sharedAiLimiter?: RequestHandler): Router {
  const router = Router();
  const aiLimiter = sharedAiLimiter || createDefaultLearnAiLimiter();

  router.use(requireAuth);

  router.get("/paths", listLearningPathsHandler);
  router.post(
    "/paths",
    aiLimiter,
    enforceAiQuota("learn_curriculum"),
    validateBody(createLearningPathSchema),
    createLearningPathHandler
  );
  router.get("/paths/:pathId", getLearningPathByIdHandler);
  router.delete("/paths/:pathId", deleteLearningPathHandler);

  // Lazy-load (DB cached) or regenerate one module lesson
  router.post(
    "/paths/:pathId/modules/:moduleIndex/generate",
    aiLimiter,
    enforceAiQuota("learn_lesson"),
    generateOrLoadModuleLessonHandler
  );

  // Socratic grading & tutor Q&A
  router.post(
    "/lessons/:lessonId/attempt",
    aiLimiter,
    enforceAiQuota("learn_grade"),
    validateBody(gradeLearningAttemptSchema),
    gradeLearningAttemptHandler
  );
  router.post(
    "/lessons/:lessonId/tutor",
    aiLimiter,
    enforceAiQuota("learn_tutor"),
    validateBody(tutorChatSchema),
    askLessonTutorHandler
  );

  return router;
}
