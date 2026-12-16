import { Response } from "express";
import { z } from "zod";
import { 
  analyzeJobDescription, 
  evaluateInterviewSession, 
  evaluateSTARStory, 
  generateDraftAnswer,
  generateFollowUpQuestion,
  generateJDStudyPlan,
  createLiveInterviewToken
} from "../services/gemini.service";
import { recordAIServiceUsage } from "../middleware/aiQuota";
import { 
  insertInterview, 
  listInterviewsByUserId, 
  countInterviewsByUserId,
  findInterviewById, 
  deleteInterviewById,
  deleteAllInterviewsByUserId,
  insertSTARStory, 
  listSTARStoriesByUserId, 
  countSTARStoriesByUserId,
  deleteSTARStoryById, 
  insertActivity, 
  generateUUID 
} from "../db/repository";
import { InterviewSessionRecord, SavedSTARStoryRecord } from "../db/schema";
import { AuthenticatedRequest } from "../middleware/auth";
import { parsePaginationQuery } from "../middleware/validate";

export const analyzeJdSchema = z.object({
  jd: z.string().min(10, "Job description must be at least 10 characters long.").max(20000, "Job description exceeds maximum length of 20,000 characters."),
  role: z.string().max(200).optional(),
  companyName: z.string().max(200).optional(),
  style: z.enum(["technical", "behavioral", "system_design", "coding", "leadership", "hybrid", "custom"]).optional(),
  customStyleFocus: z.string().max(400).optional(),
  difficulty: z.enum(["Entry", "Mid", "Senior", "Expert"]).optional(),
  seniorityLevel: z.string().max(30).optional(),
  persona: z.enum(["mentor", "architect", "product_leader"]).optional(),
  interviewerCount: z.union([z.number(), z.string()]).optional(),
  useRagContext: z.boolean().optional(),
  resumeContext: z.string().max(4000).optional(),
  resumeGaps: z.array(z.string().max(100)).max(12).optional()
});

export const studyTopicsSchema = z.object({
  jd: z.string().min(10, "Job description must be at least 10 characters long.").max(20000),
  role: z.string().max(200).optional(),
  seniorityLevel: z.string().max(30).optional()
});

export const liveVoiceTokenSchema = z.object({
  role: z.string().max(200).optional(),
  companyName: z.string().max(200).optional(),
  questionText: z.string().max(2000).optional(),
  expectedFocus: z.string().max(500).optional(),
  persona: z.string().max(50).optional(),
  interviewerCount: z.union([z.number(), z.string()]).optional(),
  speakerName: z.string().max(120).optional(),
  speakerRole: z.string().max(160).optional(),
  speakerFocus: z.string().max(200).optional(),
  voiceName: z.enum(["Aoede", "Charon", "Puck"]).optional(),
  resumeGaps: z.array(z.string().max(100)).max(12).optional()
});

export const generateDraftAnswerSchema = z.object({
  questionText: z.string().min(1, "Question text is required.").max(2000),
  questionType: z.string().max(50).optional(),
  role: z.string().max(200).optional(),
  roleName: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  companyName: z.string().max(200).optional()
});

export const followUpSchema = z.object({
  questionText: z.string().min(5, "Question text is required.").max(2000),
  answerText: z.string().min(10, "Candidate answer text is required for follow-up probing.").max(8000),
  role: z.string().max(200).optional(),
  expectedFocus: z.string().max(500).optional(),
  persona: z.string().max(50).optional(),
  resumeGaps: z.array(z.string().max(100)).max(12).optional()
});

const qaItemInputSchema = z.object({
  questionId: z.number().int().min(1).max(100).optional(),
  id: z.number().int().min(1).max(100).optional(),
  questionText: z.string().max(2000).optional(),
  question: z.string().max(2000).optional(),
  type: z.string().max(60).optional(),
  answerText: z.string().max(10000).optional(),
  answer: z.string().max(10000).optional(),
  followUpQuestion: z.string().max(2000).optional(),
  followUpGap: z.string().max(500).optional()
});

export const evaluateInterviewSchema = z.object({
  role: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  companyName: z.string().max(200).optional(),
  jd: z.string().max(20000).optional(),
  difficulty: z.string().max(60).optional(),
  persona: z.string().max(60).optional(),
  interviewerCount: z.union([z.number().int().min(1).max(3), z.string().max(8)]).optional(),
  qaPairs: z.array(qaItemInputSchema).max(50).optional(),
  qaList: z.array(qaItemInputSchema).max(50).optional(),
  answers: z.array(z.union([qaItemInputSchema, z.string().max(10000)])).max(50).optional(),
  timeTaken: z.string().max(40).optional()
});

export const evaluateStarSchema = z.object({
  role: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  situation: z.string().min(5, "Situation coordinate is required.").max(5000),
  task: z.string().min(5, "Task coordinate is required.").max(5000),
  action: z.string().min(5, "Action coordinate is required.").max(5000),
  result: z.string().min(5, "Result coordinate is required.").max(5000)
});

export const saveStarSchema = z.object({
  role: z.string().min(1).max(200),
  company: z.string().max(200).default("Self Drafted Story"),
  situation: z.string().min(1).max(5000),
  task: z.string().max(5000).default(""),
  action: z.string().max(5000).default(""),
  result: z.string().max(5000).default(""),
  expertStory: z.string().max(12000).default(""),
  title: z.string().max(200).optional()
});

// 1. ANALYZE JD
export async function analyzeJdHandler(req: AuthenticatedRequest, res: Response) {
  const { jd, role, companyName, style, customStyleFocus, difficulty, seniorityLevel, persona, interviewerCount, useRagContext, resumeContext, resumeGaps } = req.body;
  const count = parseInt(String(interviewerCount || "1"), 10);

  const startedAt = Date.now();
  try {
    const analysis = await analyzeJobDescription({
      jd,
      role,
      companyName,
      style,
      customStyleFocus,
      difficulty,
      seniorityLevel,
      persona: persona || "mentor",
      interviewerCount: count,
      ownerId: req.user?.userId,
      useRagContext,
      resumeContext,
      resumeGaps
    });

    if (req.user?.userId) {
      await recordAIServiceUsage(
        req.user.userId,
        "analyze_jd",
        analysis.modelUsed || "rag-pipeline",
        Math.round(jd.length / 4),
        { status: "success", latencyMs: Date.now() - startedAt, inputTokens: Math.round(jd.length / 4) }
      );
      await insertActivity({
        userId: req.user.userId,
        activityType: "JD_ANALYZED",
        activityName: "Job Description Analysis",
        description: `Analyzed JD for ${companyName || "Target Role"} with ${count} interviewer(s).`,
        metadata: { difficulty: analysis.difficulty, skillsCount: analysis.skills.length }
      });
    }

    return res.status(200).json(analysis);
  } catch (err: any) {
    if (req.user?.userId) {
      await recordAIServiceUsage(req.user.userId, "analyze_jd", "gemini-pipeline", 0, {
        status: "failure",
        latencyMs: Date.now() - startedAt,
        errorCode: err?.code || "AI_GENERATION_ERROR"
      });
    }
    console.error("[INTERVIEW ERROR] analyzeJdHandler failed:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "AI_GENERATION_ERROR", message: err.message || "Failed to analyze job description." }
    });
  }
}

// 1B. GENERATE JD TOPIC STUDY ROADMAP
export async function generateStudyTopicsHandler(req: AuthenticatedRequest, res: Response) {
  const { jd, role, seniorityLevel } = req.body;
  try {
    const studyPlan = await generateJDStudyPlan({
      jd,
      role,
      seniorityLevel,
      ownerId: req.user?.userId
    });
    if (req.user?.userId) {
      await recordAIServiceUsage(
        req.user.userId,
        "study_plan",
        studyPlan.modelUsed || "gemini-2.5-flash",
        Math.round(jd.length / 4)
      );
    }
    return res.status(200).json({ success: true, studyPlan });
  } catch (err: any) {
    console.error("[STUDY PLAN ERROR] generateStudyTopicsHandler failed:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "AI_GENERATION_ERROR", message: err.message || "Failed to generate JD study plan." }
    });
  }
}

// 2. EVALUATE COMPLETE INTERVIEW
export async function evaluateInterviewHandler(req: AuthenticatedRequest, res: Response) {
  const { 
    role, 
    company, 
    companyName, 
    jd, 
    difficulty, 
    interviewerCount, 
    qaPairs, 
    qaList, 
    answers, 
    timeTaken 
  } = req.body;

  const targetRole = role || jd || "Software Engineer";
  const targetCompany = company || companyName || "Target Company";
  const count = Math.max(1, Math.min(3, parseInt(String(interviewerCount || "1"), 10) || 1));
  const rawPairs = qaPairs || qaList || answers || [];
  if (!Array.isArray(rawPairs) || rawPairs.length === 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: "EMPTY_INTERVIEW_TRANSCRIPT",
        message: "At least one interview question/response pair is required for evaluation."
      }
    });
  }

  type QuestionKind = "technical" | "behavioral" | "coding" | "system-design" | "leadership" | "situational";
  const normalizedQAPairs: Array<{
    questionId: number;
    questionText: string;
    type: QuestionKind;
    answerText: string;
    followUpQuestion?: string;
    followUpGap?: string;
  }> = rawPairs.map((q: any, idx: number) => {
    const rawType = String(q.type || "technical").toLowerCase().trim();
    const safeType = (["behavioral", "technical", "coding", "system-design", "leadership", "situational"].includes(rawType)
      ? rawType
      : "technical") as QuestionKind;
    return {
      questionId: typeof q.questionId === "number" ? q.questionId : (idx + 1),
      questionText: q.questionText || q.text || `Question ${idx + 1}`,
      type: safeType,
      answerText: q.answerText || q.answer || "(No answer provided)",
      ...(typeof q.followUpQuestion === "string" && q.followUpQuestion.trim()
        ? { followUpQuestion: q.followUpQuestion.trim().slice(0, 1000) }
        : {}),
      ...(typeof q.followUpGap === "string" && q.followUpGap.trim()
        ? { followUpGap: q.followUpGap.trim().slice(0, 500) }
        : {})
    };
  });

  const startedAt = Date.now();
  try {
    const evaluation = await evaluateInterviewSession({
      role: targetRole,
      company: targetCompany,
      difficulty: difficulty || "Senior",
      interviewerCount: count,
      persona: typeof req.body?.persona === "string" ? req.body.persona : "mentor",
      qaPairs: normalizedQAPairs
    });

    // Authoritative Interview Record Persistence
    let interviewRecord: InterviewSessionRecord | undefined;
    if (req.user?.userId) {
      await recordAIServiceUsage(
        req.user.userId,
        "evaluate_interview",
        evaluation.modelUsed || "gemini-3.5-flash-lite",
        1500,
        { status: "success", latencyMs: Date.now() - startedAt, inputTokens: 900, outputTokens: 600 }
      );
      const recordToSave: InterviewSessionRecord = {
        id: generateUUID(),
        userId: req.user.userId,
        company: targetCompany,
        role: targetRole,
        difficulty: (difficulty as any) || "Senior",
        interviewerCount: count,
        persona: req.body?.persona || "mentor",
        state: "COMPLETED",
        score: evaluation.score,
        timeTaken: timeTaken || "15m",
        questions: normalizedQAPairs.map((q) => ({
          id: q.questionId,
          text: q.questionText,
          type: q.type
        })),
        answers: normalizedQAPairs,
        evaluation,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await insertInterview(recordToSave);
      interviewRecord = recordToSave;

      await insertActivity({
        userId: req.user.userId,
        activityType: "INTERVIEW_COMPLETED",
        activityName: "Mock Interview Completed",
        description: `Completed ${targetRole} mock interview for ${targetCompany}. Score: ${evaluation.score}%.`,
        metadata: { score: evaluation.score, rating: evaluation.overallRating }
      });
    }

    return res.status(200).json({
      ...evaluation,
      id: interviewRecord?.id,
      interview: interviewRecord
    });
  } catch (err: any) {
    if (req.user?.userId) {
      await recordAIServiceUsage(req.user.userId, "evaluate_interview", "gemini-pipeline", 0, {
        status: "failure",
        latencyMs: Date.now() - startedAt,
        errorCode: err?.code || "EVALUATION_FAILED"
      });
    }
    console.error("[INTERVIEW ERROR] evaluateInterviewHandler failed:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "EVALUATION_FAILED", message: err.message || "Failed to evaluate interview transcript." }
    });
  }
}

// 3. GENERATE DRAFT ANSWER
export async function generateDraftAnswerHandler(req: AuthenticatedRequest, res: Response) {
  const { questionText, questionType, role, company, roleName, companyName } = req.body;
  if (!questionText) {
    return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "Question text is required." } });
  }

  const targetRole = role || roleName || "Senior Engineer";
  const targetCompany = company || companyName || "Tier-1 technology firm";

  try {
    const draftAnswer = await generateDraftAnswer({
      questionText,
      questionType,
      role: targetRole,
      company: targetCompany
    });
    await recordAIServiceUsage(req.user?.userId, "generate_draft", "gemini-3.5-flash-lite", 400);

    return res.status(200).json({
      success: true,
      draftAnswer
    });
  } catch (err: any) {
    console.warn("[AI WARN] generateDraftAnswerHandler encountered error:", err?.message || err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 503;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "AI_SERVICE_UNAVAILABLE",
        message: err?.message || "Draft answer generation is temporarily unavailable. Please retry."
      }
    });
  }
}

// 4. EVALUATE STAR STORY
export async function evaluateStarHandler(req: AuthenticatedRequest, res: Response) {
  const { role, company, situation, task, action, result } = req.body;

  try {
    const evaluation = await evaluateSTARStory({
      role,
      company,
      situation,
      task,
      action,
      result
    });
    await recordAIServiceUsage(req.user?.userId, "evaluate_star", evaluation.modelUsed || "gemini-2.5-flash", 600);

    return res.status(200).json(evaluation);
  } catch (err: any) {
    console.error("[STAR ERROR] evaluateStarHandler failed:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "STAR_EVALUATION_FAILED", message: err.message || "Failed to evaluate STAR narrative." }
    });
  }
}

// 4b. ADAPTIVE FOLLOW-UP PROBE
export async function generateFollowUpHandler(req: AuthenticatedRequest, res: Response) {
  const { questionText, answerText, role, expectedFocus, persona, resumeGaps } = req.body;

  try {
    const probe = await generateFollowUpQuestion({
      questionText,
      answerText,
      role: role || "Software Engineer",
      expectedFocus,
      persona,
      resumeGaps
    });
    await recordAIServiceUsage(req.user?.userId, "follow_up_probe", probe.modelUsed || "gemini-3.5-flash-lite", 350);

    return res.status(200).json({
      success: true,
      ...probe
    });
  } catch (err: any) {
    console.warn("[AI WARN] generateFollowUpHandler failed:", err?.message || err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 503;
    return res.status(status).json({
      success: false,
      error: {
        code: err?.code || "AI_SERVICE_UNAVAILABLE",
        message: err?.message || "Live follow-up probe is temporarily unavailable."
      }
    });
  }
}

// 5. LIST USER INTERVIEW SESSIONS (Paginated)
export async function listInterviewsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { limit, offset } = parsePaginationQuery(req.query, 50);
  const [interviews, total] = await Promise.all([
    listInterviewsByUserId(req.user.userId, { limit, offset }),
    countInterviewsByUserId(req.user.userId)
  ]);
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    hasMore: offset + interviews.length < total,
    interviews
  });
}

// 6. GET SINGLE INTERVIEW
export async function getInterviewByIdHandler(req: AuthenticatedRequest, res: Response) {
  const id = req.params.id;
  const interview = await findInterviewById(id);

  if (!interview || interview.userId !== req.user?.userId) {
    return res.status(404).json({ success: false, error: { code: "INTERVIEW_NOT_FOUND", message: "Interview session not found." } });
  }

  return res.status(200).json({
    success: true,
    interview
  });
}

// 6b. DELETE SINGLE INTERVIEW & CLEAR ALL USER INTERVIEWS
export async function deleteInterviewHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const deleted = await deleteInterviewById(req.params.id, req.user.userId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: { code: "INTERVIEW_NOT_FOUND", message: "Interview session not found." } });
  }

  return res.status(200).json({
    success: true,
    message: "Interview session deleted."
  });
}

export async function clearInterviewsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const deletedCount = await deleteAllInterviewsByUserId(req.user.userId);
  return res.status(200).json({
    success: true,
    deletedCount,
    message: "Interview history cleared."
  });
}

// 7. STAR STORIES CRUD
export async function listStarStoriesHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { limit, offset } = parsePaginationQuery(req.query, 50);
  const [stories, total] = await Promise.all([
    listSTARStoriesByUserId(req.user.userId, { limit, offset }),
    countSTARStoriesByUserId(req.user.userId)
  ]);
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    hasMore: offset + stories.length < total,
    stories
  });
}

export async function saveStarStoryHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { role, company, situation, task, action, result, expertStory, title } = req.body;

  const newStory: SavedSTARStoryRecord = {
    id: generateUUID(),
    userId: req.user.userId,
    role,
    company,
    situation,
    task,
    action,
    result,
    expertStory,
    title: title || `${role} at ${company}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await insertSTARStory(newStory);

  await insertActivity({
    userId: req.user.userId,
    activityType: "STAR_STORY_SAVED",
    activityName: "STAR Narrative Saved",
    description: `Saved STAR behavioral narrative for ${newStory.title}.`
  });

  return res.status(201).json({
    success: true,
    message: "STAR story saved to answer bank.",
    story: newStory
  });
}

export async function deleteStarStoryHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const deleted = await deleteSTARStoryById(id, req.user.userId);
  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: { code: "STAR_STORY_NOT_FOUND", message: "STAR story not found or unauthorized." }
    });
  }

  return res.status(200).json({
    success: true,
    message: "STAR story deleted."
  });
}

export async function issueLiveVoiceTokenHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  try {
    const {
      role,
      companyName,
      questionText,
      expectedFocus,
      persona,
      interviewerCount,
      speakerName,
      speakerRole,
      speakerFocus,
      voiceName,
      resumeGaps
    } = req.body || {};
    const tokenPayload = await createLiveInterviewToken({
      role,
      companyName,
      questionText,
      expectedFocus,
      persona,
      interviewerCount: interviewerCount ? Number(interviewerCount) : undefined,
      speakerName,
      speakerRole,
      speakerFocus,
      voiceName,
      resumeGaps
    });
    await recordAIServiceUsage(req.user.userId, "live_voice_session", tokenPayload.model, 250);
    return res.status(200).json({
      success: true,
      ...tokenPayload
    });
  } catch (err: any) {
    const statusCode = err?.statusCode || 503;
    return res.status(statusCode).json({
      success: false,
      error: {
        code: err?.code || "AI_SERVICE_UNAVAILABLE",
        message: err?.message || "Gemini Live voice session could not be created."
      }
    });
  }
}
