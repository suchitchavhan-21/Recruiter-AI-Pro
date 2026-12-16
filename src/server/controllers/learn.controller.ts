import { Response } from "express";
import { z } from "zod";
import { AuthenticatedRequest } from "../middleware/auth";
import { recordAIServiceUsage } from "../middleware/aiQuota";
import {
  deleteLearningPathForUser,
  findLearningLessonByIdForUser,
  findLearningLessonByPathAndIndexForUser,
  findLearningPathWithLessonsForUser,
  insertActivity,
  insertLearningPathWithModules,
  listLearningAttemptsByLessonForUser,
  listLearningPathsByUserId,
  recordLearningAttemptAndProgress,
  saveGeneratedLessonContentForUser
} from "../db/repository";
import {
  askLessonTutor,
  generateLearningCurriculum,
  generateLessonModuleContent,
  gradeLearningAttempt
} from "../services/gemini.service";

export const createLearningPathSchema = z.object({
  topic: z.string().trim().min(2, "Enter a topic to learn (e.g., C++ from zero, SQL, System Design).").max(200),
  startingLevel: z.enum(["absolute_beginner", "some_basics", "intermediate"]).default("absolute_beginner"),
  goal: z.string().trim().max(400).optional()
});

export const gradeLearningAttemptSchema = z.object({
  promptIndex: z.number().int().min(0).max(20).default(0),
  promptText: z.string().trim().min(3, "Exercise prompt is required.").max(1000),
  expectedFocus: z.string().trim().max(500).optional(),
  userAnswer: z.string().trim().min(1, "Enter an answer or explanation to check.").max(6000)
});

export const tutorChatSchema = z.object({
  question: z.string().trim().min(2, "Enter a question for your tutor.").max(1500)
});

export async function listLearningPathsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const paths = await listLearningPathsByUserId(req.user.userId);
  return res.status(200).json({ success: true, paths });
}

export async function createLearningPathHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const { topic, startingLevel, goal } = req.body;

  try {
    const generated = await generateLearningCurriculum({
      topic,
      startingLevel,
      goal,
      ownerId: req.user.userId
    });

    await recordAIServiceUsage(
      req.user.userId,
      "learn_curriculum",
      generated.modelUsed || "gemini-2.5-flash",
      Math.max(400, Math.round(generated.summary.length / 3))
    );

    const saved = await insertLearningPathWithModules({
      userId: req.user.userId,
      topic: generated.topic,
      startingLevel,
      goal: goal || "",
      summary: generated.summary,
      modulesOutline: generated.modules
    });

    await insertActivity({
      userId: req.user.userId,
      activityType: "LEARNING_PATH_CREATED",
      activityName: "Created Study Path",
      description: `Started learning "${generated.topic}" (${startingLevel.replace(/_/g, " ")}) across ${generated.modules.length} modules.`,
      metadata: { pathId: saved.path.id, topic: generated.topic, modulesCount: generated.modules.length }
    });

    return res.status(201).json({
      success: true,
      path: saved.path,
      lessons: saved.lessons
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "LEARN_CURRICULUM_ERROR",
        message: err?.message || "Failed to create learning curriculum."
      }
    });
  }
}

export async function getLearningPathByIdHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const data = await findLearningPathWithLessonsForUser(String(req.params.pathId || ""), req.user.userId);
  if (!data) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Learning path not found." }
    });
  }
  return res.status(200).json({ success: true, path: data.path, lessons: data.lessons });
}

export async function deleteLearningPathHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const deleted = await deleteLearningPathForUser(String(req.params.pathId || ""), req.user.userId);
  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Learning path not found." }
    });
  }
  return res.status(200).json({ success: true });
}

export async function generateOrLoadModuleLessonHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const pathId = String(req.params.pathId || "");
  const moduleIndex = Number.parseInt(String(req.params.moduleIndex ?? "-1"), 10);
  if (!Number.isInteger(moduleIndex) || moduleIndex < 0) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_MODULE_INDEX", message: "Module index must be a non-negative integer." }
    });
  }

  const pathData = await findLearningPathWithLessonsForUser(pathId, req.user.userId);
  if (!pathData) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Learning path not found." }
    });
  }

  const lesson = await findLearningLessonByPathAndIndexForUser(pathId, moduleIndex, req.user.userId);
  if (!lesson) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Lesson module not found." }
    });
  }

  const forceRegenerate = req.query?.regenerate === "true" || req.body?.regenerate === true;
  if (lesson.lessonContent && !forceRegenerate) {
    const attempts = await listLearningAttemptsByLessonForUser(lesson.id, req.user.userId);
    return res.status(200).json({
      success: true,
      cached: true,
      lesson,
      attempts
    });
  }

  const moduleOutline =
    pathData.path.modulesOutline.find((m) => m.moduleIndex === moduleIndex) ||
    ({
      moduleIndex,
      title: lesson.title,
      objective: `Master ${lesson.title} concepts step-by-step.`,
      prerequisites: [],
      keyConcepts: [],
      estimatedMinutes: 25
    });

  try {
    const content = await generateLessonModuleContent({
      topic: pathData.path.topic,
      startingLevel: pathData.path.startingLevel,
      moduleTitle: moduleOutline.title,
      objective: moduleOutline.objective,
      keyConcepts: moduleOutline.keyConcepts,
      ownerId: req.user.userId
    });

    await recordAIServiceUsage(
      req.user.userId,
      "learn_lesson",
      content.modelUsed || "gemini-2.5-flash",
      900
    );

    const updatedLesson = await saveGeneratedLessonContentForUser(lesson.id, req.user.userId, content);
    const attempts = await listLearningAttemptsByLessonForUser(lesson.id, req.user.userId);

    return res.status(200).json({
      success: true,
      cached: false,
      lesson: updatedLesson || { ...lesson, lessonContent: content },
      attempts
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "LEARN_LESSON_ERROR",
        message: err?.message || "Failed to generate lesson content."
      }
    });
  }
}

export async function gradeLearningAttemptHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const lessonId = String(req.params.lessonId || "");
  const lesson = await findLearningLessonByIdForUser(lessonId, req.user.userId);
  if (!lesson) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Lesson not found." }
    });
  }
  const pathData = await findLearningPathWithLessonsForUser(lesson.pathId, req.user.userId);
  if (!pathData) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Learning path not found." }
    });
  }

  const { promptIndex, promptText, expectedFocus, userAnswer } = req.body;
  try {
    const storedChecks = Array.isArray(lesson.lessonContent?.practiceChecks)
      ? lesson.lessonContent.practiceChecks
      : [];
    const authoritativeCheck =
      promptIndex >= 0 && promptIndex < storedChecks.length ? storedChecks[promptIndex] : undefined;
    const verifiedPromptText = authoritativeCheck?.prompt?.trim() || promptText;
    const verifiedExpectedFocus =
      authoritativeCheck?.expectedFocus?.trim() || "Core conceptual correctness and clarity";

    const priorAttempts = await listLearningAttemptsByLessonForUser(lesson.id, req.user.userId);
    const samePromptAttempts = priorAttempts.filter((a) => a.promptIndex === promptIndex).length;

    const feedback = await gradeLearningAttempt({
      topic: pathData.path.topic,
      moduleTitle: lesson.title,
      promptText: verifiedPromptText,
      expectedFocus: verifiedExpectedFocus,
      userAnswer,
      attemptNumber: samePromptAttempts + 1
    });

    await recordAIServiceUsage(
      req.user.userId,
      "learn_grade",
      feedback.modelUsed || "gemini-2.5-flash",
      500
    );

    const prevStatus = lesson.status;
    const saved = await recordLearningAttemptAndProgress({
      lessonId: lesson.id,
      pathId: lesson.pathId,
      userId: req.user.userId,
      promptIndex,
      promptText,
      userAnswer,
      feedback
    });

    if (prevStatus !== "mastered" && saved.lesson.status === "mastered") {
      await insertActivity({
        userId: req.user.userId,
        activityType: "LESSON_MASTERED",
        activityName: "Module Mastered",
        description: `Mastered "${lesson.title}" (${pathData.path.topic}) with ${saved.lesson.bestScore}%.`,
        metadata: { pathId: lesson.pathId, lessonId: lesson.id, score: saved.lesson.bestScore }
      });
    }

    return res.status(200).json({
      success: true,
      attempt: saved.attempt,
      lesson: saved.lesson,
      path: saved.path
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "LEARN_GRADE_ERROR",
        message: err?.message || "Failed to grade learning response."
      }
    });
  }
}

export async function askLessonTutorHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }
  const lessonId = String(req.params.lessonId || "");
  const lesson = await findLearningLessonByIdForUser(lessonId, req.user.userId);
  if (!lesson) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Lesson not found." }
    });
  }
  const pathData = await findLearningPathWithLessonsForUser(lesson.pathId, req.user.userId);
  if (!pathData) {
    return res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Learning path not found." }
    });
  }

  try {
    const summaryText = lesson.lessonContent
      ? `${lesson.lessonContent.plainIntuition}\n${lesson.lessonContent.coreBlocks.map((b) => `${b.heading}: ${b.explanation}`).join("\n")}`
      : lesson.title;

    const reply = await askLessonTutor({
      topic: pathData.path.topic,
      moduleTitle: lesson.title,
      lessonSummary: summaryText,
      question: req.body.question,
      ownerId: req.user.userId
    });

    await recordAIServiceUsage(
      req.user.userId,
      "learn_tutor",
      reply.modelUsed || "gemini-2.5-flash",
      450
    );

    return res.status(200).json({
      success: true,
      answer: reply.answer,
      modelUsed: reply.modelUsed
    });
  } catch (err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "LEARN_TUTOR_ERROR",
        message: err?.message || "Tutor failed to respond."
      }
    });
  }
}
