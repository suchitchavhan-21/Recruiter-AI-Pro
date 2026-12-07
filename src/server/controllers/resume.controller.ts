import { Response } from "express";
import multer from "multer";
import { z } from "zod";
import { extractDocumentText, sanitizeUploadFilename } from "../services/fileParser.service";
import { scanResumeContent } from "../services/gemini.service";
import { extractDeterministicATSMetrics } from "../services/atsParser.service";
import { recordAIServiceUsage } from "../middleware/aiQuota";
import {
  insertResume,
  listResumesByUserId,
  countResumesByUserId,
  updateResumeForUser,
  deleteResumeById,
  insertActivity,
  generateUUID
} from "../db/repository";
import { ResumeRecord } from "../db/schema";
import { AuthenticatedRequest } from "../middleware/auth";
import { ENV } from "../config/env";
import { parsePaginationQuery } from "../middleware/validate";

function isAcceptedResumeFile(mimeType: string, fileName: string): boolean {
  const lower = (fileName || "").toLowerCase();
  const mime = (mimeType || "").toLowerCase();
  const hasAllowedExt = /\.(pdf|docx|doc|txt)$/i.test(lower);
  const hasAllowedMime = ENV.ALLOWED_MIME_TYPES.includes(mime);
  if (hasAllowedExt && (!mime || mime === "application/octet-stream" || hasAllowedMime)) {
    return true;
  }
  return hasAllowedMime && (!lower.includes(".") || hasAllowedExt);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: ENV.MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (isAcceptedResumeFile(file.mimetype, file.originalname)) {
      cb(null, true);
    } else {
      const uploadErr = new Error("Invalid file format. Only PDF, DOCX, DOC, and TXT files are accepted.") as Error & {
        statusCode?: number;
        code?: string;
      };
      uploadErr.statusCode = 400;
      uploadErr.code = "INVALID_FILE_FORMAT";
      cb(uploadErr);
    }
  }
});

export const resumeUploadMiddleware = upload.single("resume");

export const updateResumeSchema = z.object({
  atsScore: z.number().min(0).max(100),
  matchScore: z.number().min(0).max(100).optional()
});

// 1. UPLOAD & SCAN RESUME (supports multipart file, JSON base64Data, or plain resumeText)
export async function uploadAndScanResumeHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  let resumeText = "";
  let fileName = "Uploaded_Resume.pdf";
  let fileSize = 0;
  let mimeType = "application/pdf";
  const targetRole = req.body?.targetRole || "Senior Software Engineer";
  const rawJobDescription =
    typeof req.body?.jobDescription === "string"
      ? req.body.jobDescription
      : typeof req.body?.jd === "string"
      ? req.body.jd
      : "";
  const jobDescription = rawJobDescription.trim().slice(0, 15000);

  if (req.file) {
    fileName = sanitizeUploadFilename(req.file.originalname, "Uploaded_Resume.pdf");
    fileSize = req.file.size;
    mimeType = req.file.mimetype;

    try {
      const extracted = await extractDocumentText(req.file.buffer, mimeType, fileName);
      resumeText = extracted.text;
    } catch (parseErr: any) {
      return res.status(400).json({
        success: false,
        error: { code: "PARSING_FAILED", message: parseErr.message || "Failed to extract text from document." }
      });
    }
  } else if (
    typeof req.body?.base64Data === "string" &&
    (req.body.base64Data.trim().length > 0 || !(typeof req.body?.resumeText === "string" && req.body.resumeText.trim().length > 0))
  ) {
    if (req.body.base64Data.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: "EMPTY_FILE", message: "Uploaded file payload is empty." }
      });
    }
    fileName = sanitizeUploadFilename(req.body.fileName, "Uploaded_Resume.pdf");
    mimeType = req.body.fileType || "application/pdf";

    if (!isAcceptedResumeFile(mimeType, fileName)) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_FILE_FORMAT", message: "Invalid file format. Only PDF, DOCX, and TXT files are accepted." }
      });
    }

    const base64Payload = req.body.base64Data.includes(",")
      ? req.body.base64Data.split(",")[1]
      : req.body.base64Data;
    const buffer = Buffer.from(base64Payload, "base64");
    fileSize = buffer.length;

    if (fileSize === 0) {
      return res.status(400).json({
        success: false,
        error: { code: "EMPTY_FILE", message: "Uploaded file payload is empty." }
      });
    }
    if (fileSize > ENV.MAX_FILE_SIZE_BYTES) {
      return res.status(413).json({
        success: false,
        error: { code: "FILE_TOO_LARGE", message: "Resume file exceeds maximum 10MB limit." }
      });
    }

    try {
      const extracted = await extractDocumentText(buffer, mimeType, fileName);
      resumeText = extracted.text;
    } catch (parseErr: any) {
      return res.status(400).json({
        success: false,
        error: { code: "PARSING_FAILED", message: parseErr.message || "Failed to extract text from document." }
      });
    }
  } else if (typeof req.body?.resumeText === "string" && req.body.resumeText.trim().length > 0) {
    resumeText = req.body.resumeText;
    fileName = sanitizeUploadFilename(req.body.fileName, "Pasted_Resume.txt");
    fileSize = Buffer.byteLength(resumeText, "utf8");
    mimeType = "text/plain";
  } else {
    return res.status(400).json({
      success: false,
      error: { code: "NO_FILE_PROVIDED", message: "Please upload a resume file (PDF/DOCX) or paste resume text." }
    });
  }

  if (resumeText.trim().length < 50) {
    return res.status(400).json({
      success: false,
      error: { code: "INSUFFICIENT_TEXT", message: "Extracted document text was too short to perform an ATS evaluation." }
    });
  }

  try {
    const deterministic = extractDeterministicATSMetrics(resumeText, targetRole, jobDescription);
    const analysis = await scanResumeContent({
      resumeText,
      targetRole,
      jobDescription,
      deterministicSummary: deterministic
    });
    await recordAIServiceUsage(req.user.userId, "resume_scan", analysis.modelUsed || "gemini-2.5-flash", Math.round(resumeText.length / 4));

    const enrichedAnalysis = {
      ...analysis,
      deterministicMetrics: deterministic
    };

    const resumeRecord: ResumeRecord = {
      id: generateUUID(),
      userId: req.user.userId,
      resumeName: fileName,
      fileSize,
      fileMimeType: mimeType,
      atsScore: analysis.atsScore,
      matchScore: analysis.atsMatch,
      targetRole,
      parsedContent: resumeText.substring(0, 12000),
      analysis: enrichedAnalysis,
      suggestions: analysis.suggestions,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await insertResume(resumeRecord);

    await insertActivity({
      userId: req.user.userId,
      activityType: "RESUME_SCANNED",
      activityName: "ATS Resume Scan",
      description: `Scanned ${fileName} against ${targetRole}. ATS Score: ${analysis.atsScore}%.`,
      metadata: { atsScore: analysis.atsScore, fileName }
    });

    const roadmapRecommendations = (analysis.suggestions || []).map((s, idx) => ({
      id: s.id || `r-${idx + 1}`,
      priority: s.points >= 6 ? "High Priority" : s.points >= 4 ? "Medium Priority" : "Low Priority",
      issue: s.title,
      explanation: s.short,
      current: s.before,
      suggested: s.after,
      atsGain: `+${s.points}%`,
      recruiterBenefit: s.short
    }));

    return res.status(200).json({
      success: true,
      resumeId: resumeRecord.id,
      atsScore: analysis.atsScore,
      atsMatch: analysis.atsMatch,
      parsedText: resumeText,
      recruiterExecutiveSummary: analysis.summary,
      grammarIssues: analysis.grammarIssues || [],
      optimizedResumeText: analysis.optimizedResumeText || "",
      deterministicMetrics: deterministic,
      roadmapRecommendations,
      roleAlignment: {
        targetRoleAlignmentScore: analysis.atsMatch,
        detectedCurrentRole: analysis.targetRole || targetRole,
        targetRoleAlignmentFeedback: analysis.summary,
        presentTechSkills: analysis.sections?.skills?.found || deterministic.matchedRoleKeywords,
        missingTechSkills: analysis.sections?.skills?.missing || deterministic.missingRoleKeywords
      },
      resume: resumeRecord,
      analysis: enrichedAnalysis
    });
  } catch (err: any) {
    console.error("[RESUME SCAN ERROR]:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "SCAN_FAILED", message: err.message || "Failed to audit resume." }
    });
  }
}

// 2. LIST USER RESUMES (Paginated)
export async function listResumesHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { limit, offset } = parsePaginationQuery(req.query, 50);
  const [resumes, total] = await Promise.all([
    listResumesByUserId(req.user.userId, { limit, offset }),
    countResumesByUserId(req.user.userId)
  ]);
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    hasMore: offset + resumes.length < total,
    resumes
  });
}

// 3. UPDATE RESUME SCORE (after applying optimizations)
export async function updateResumeScoreHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { id } = req.params;
  const { atsScore, matchScore } = req.body;

  const updated = await updateResumeForUser(id, req.user.userId, {
    atsScore: Math.round(atsScore),
    ...(typeof matchScore === "number" ? { matchScore: Math.round(matchScore) } : {})
  });

  if (!updated) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  return res.status(200).json({
    success: true,
    resume: updated
  });
}

// 4. DELETE RESUME
export async function deleteResumeHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const deleted = await deleteResumeById(id, req.user.userId);
  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume not found or unauthorized." }
    });
  }

  return res.status(200).json({
    success: true,
    message: "Resume removed."
  });
}
