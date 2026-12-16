import { Response } from "express";
import multer from "multer";
import { z } from "zod";
import {
  detectResumeFormat,
  extractDocumentText,
  sanitizeUploadFilename
} from "../services/fileParser.service";
import {
  exportResumeDocument,
  htmlToPlainText,
  sanitizeEditorHtml,
  structuredTextToEditorHtml
} from "../services/resumeDocument.service";
import {
  deletePrivateResumeDirectory,
  hasPrivateResumeFile,
  readPrivateResumeFile,
  saveEditedResumeFile,
  saveOriginalResumeFile
} from "../services/resumeStorage.service";
import { scanResumeContent } from "../services/gemini.service";
import { extractDeterministicATSMetrics } from "../services/atsParser.service";
import { normalizeSeniorityLevel } from "../../data/targetRoles";
import { recordAIServiceUsage } from "../middleware/aiQuota";
import {
  insertResume,
  listResumesByUserId,
  countResumesByUserId,
  findResumeByIdForUser,
  updateResumeForUser,
  deleteResumeById,
  getNextResumeRevisionNumber,
  insertResumeRevision,
  listResumeRevisions,
  findResumeRevisionById,
  insertActivity,
  generateUUID
} from "../db/repository";
import type { ResumeDocumentFormat, ResumeRecord, ResumeSuggestionState } from "../db/schema";
import { AuthenticatedRequest } from "../middleware/auth";
import { ENV } from "../config/env";
import { parsePaginationQuery } from "../middleware/validate";

function isAcceptedResumeFile(mimeType: string, fileName: string): boolean {
  const lower = (fileName || "").toLowerCase();
  const mime = (mimeType || "").toLowerCase();
  const hasAllowedExt = /\.(pdf|docx|doc|rtf|txt|md)$/i.test(lower);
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
      const uploadErr = new Error("Invalid file format. Only PDF, DOCX, DOC, RTF, TXT, and MD files are accepted.") as Error & {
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

const suggestionStateEntrySchema = z.object({
  status: z.enum(["pending", "accepted", "rejected"]),
  customSuggested: z.string().max(4000).optional(),
  targetSection: z.string().max(120).optional(),
  updatedAt: z.string().max(64).optional()
});

export const saveResumeDocumentSchema = z.object({
  editorHtml: z.string().min(1).max(200000),
  suggestionStates: z.record(z.string().max(64), suggestionStateEntrySchema).optional(),
  saveLabel: z.string().trim().min(1).max(80).optional(),
  createRevision: z.boolean().optional()
});

export const reanalyzeResumeSchema = z.object({
  editorHtml: z.string().max(200000).optional(),
  suggestionStates: z.record(z.string().max(64), suggestionStateEntrySchema).optional(),
  targetRole: z.string().trim().max(150).optional(),
  seniorityLevel: z.string().trim().max(60).optional(),
  jobDescription: z.string().max(15000).optional()
});

function buildRoadmapFromAnalysis(analysis: any) {
  return (analysis?.suggestions || []).map((s: any, idx: number) => ({
    id: s.id || `r-${idx + 1}`,
    priority: s.points >= 6 ? "High Priority" : s.points >= 4 ? "Medium Priority" : "Low Priority",
    issue: s.title,
    explanation: s.short,
    current: s.before,
    suggested: s.after,
    atsGain: `+${s.points}%`,
    recruiterBenefit: s.short
  }));
}

function resolveDefaultExportMeta(originalFormat?: ResumeDocumentFormat) {
  const fmt: ResumeDocumentFormat = originalFormat || "txt";
  if (fmt === "doc") {
    return {
      defaultExportFormat: "docx" as ResumeDocumentFormat,
      convertedFromFormat: "doc" as ResumeDocumentFormat
    };
  }
  return {
    defaultExportFormat: fmt,
    convertedFromFormat: undefined
  };
}

// 1. UPLOAD & SCAN RESUME (supports multipart file, JSON base64Data, or plain resumeText)
export async function uploadAndScanResumeHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  let resumeText = "";
  let editorHtml = "";
  let fileName = "Uploaded_Resume.pdf";
  let fileSize = 0;
  let mimeType = "application/pdf";
  let originalBuffer: Buffer | null = null;
  let detectedFormat: ResumeDocumentFormat = "txt";
  let detectedExtension = "txt";
  let pageCount = 1;
  let structureMetadata: Record<string, any> | undefined;
  let ocrUsed = false;

  const targetRole = req.body?.targetRole || "Senior Software Engineer";
  const seniorityLevel = normalizeSeniorityLevel(
    typeof req.body?.seniorityLevel === "string" ? req.body.seniorityLevel : undefined
  );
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
    originalBuffer = req.file.buffer;

    try {
      const extracted = await extractDocumentText(req.file.buffer, mimeType, fileName);
      resumeText = extracted.text;
      editorHtml = extracted.html;
      detectedFormat = extracted.format;
      detectedExtension = extracted.extension;
      pageCount = extracted.pageCount;
      structureMetadata = extracted.structureMetadata;
      ocrUsed = Boolean(extracted.ocrUsed);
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
        error: { code: "INVALID_FILE_FORMAT", message: "Invalid file format. Only PDF, DOCX, DOC, RTF, TXT, and MD files are accepted." }
      });
    }

    const commaIndex = req.body.base64Data.indexOf(",");
    const base64Payload = commaIndex !== -1 ? req.body.base64Data.slice(commaIndex + 1) : req.body.base64Data;
    const maxBase64Chars = Math.ceil((ENV.MAX_FILE_SIZE_BYTES * 4) / 3) + 1024;
    if (base64Payload.length > maxBase64Chars) {
      return res.status(413).json({
        success: false,
        error: { code: "FILE_TOO_LARGE", message: "Resume file exceeds maximum 10MB limit." }
      });
    }
    const buffer = Buffer.from(base64Payload, "base64");
    fileSize = buffer.length;
    originalBuffer = buffer;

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
      editorHtml = extracted.html;
      detectedFormat = extracted.format;
      detectedExtension = extracted.extension;
      pageCount = extracted.pageCount;
      structureMetadata = extracted.structureMetadata;
      ocrUsed = Boolean(extracted.ocrUsed);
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
    mimeType = /\.md$/i.test(fileName) ? "text/markdown" : "text/plain";
    const fmt = detectResumeFormat(mimeType, fileName);
    detectedFormat = fmt.format;
    detectedExtension = fmt.extension;
    editorHtml = structuredTextToEditorHtml(resumeText);
    originalBuffer = Buffer.from(resumeText, "utf8");
  } else {
    return res.status(400).json({
      success: false,
      error: { code: "NO_FILE_PROVIDED", message: "Please upload a resume file (PDF/DOCX/DOC/RTF/TXT/MD) or paste resume text." }
    });
  }

  if (resumeText.trim().length < 50) {
    return res.status(400).json({
      success: false,
      error: { code: "INSUFFICIENT_TEXT", message: "Extracted document text was too short to perform an ATS evaluation." }
    });
  }

  const resumeId = generateUUID();
  let originalStorageKey: string | undefined;

  try {
    if (originalBuffer && originalBuffer.length > 0) {
      originalStorageKey = await saveOriginalResumeFile(req.user.userId, resumeId, detectedExtension, originalBuffer);
    }

    const deterministic = extractDeterministicATSMetrics(resumeText, targetRole, jobDescription, seniorityLevel);
    const analysis = await scanResumeContent({
      resumeText,
      targetRole,
      seniorityLevel,
      jobDescription,
      deterministicSummary: deterministic
    });
    await recordAIServiceUsage(
      req.user.userId,
      "resume_scan",
      analysis.modelUsed || "gemini-2.5-flash",
      Math.round(resumeText.length / 4)
    );

    const sanitizedHtml = sanitizeEditorHtml(editorHtml || structuredTextToEditorHtml(resumeText));
    const initialEditorText = htmlToPlainText(sanitizedHtml) || resumeText;
    const now = new Date().toISOString();

    const enrichedAnalysis = {
      ...analysis,
      seniorityLevel,
      keywordSource: deterministic.keywordSource || "role_preset",
      ...(jobDescription ? { jobDescription } : {}),
      originalFormat: detectedFormat,
      pageCount,
      ocrUsed,
      ...(structureMetadata ? { structureMetadata } : {}),
      deterministicMetrics: deterministic
    };

    const resumeRecord: ResumeRecord = {
      id: resumeId,
      userId: req.user.userId,
      resumeName: fileName,
      fileSize,
      fileMimeType: mimeType,
      originalFormat: detectedFormat,
      originalExtension: detectedExtension,
      originalStorageKey,
      atsScore: analysis.atsScore,
      matchScore: analysis.atsMatch,
      baselineAtsScore: analysis.atsScore,
      baselineMatchScore: analysis.atsMatch,
      targetRole,
      parsedContent: resumeText.substring(0, 50000),
      editorHtml: sanitizedHtml,
      editorText: initialEditorText,
      suggestionStates: {},
      analysis: enrichedAnalysis,
      suggestions: analysis.suggestions,
      lastSavedAt: now,
      createdAt: now,
      updatedAt: now
    };

    await insertResume(resumeRecord);
    const initialRevision = await insertResumeRevision({
      id: generateUUID(),
      resumeId: resumeRecord.id,
      userId: req.user.userId,
      revisionNumber: 1,
      label: "Initial Import",
      editorHtml: sanitizedHtml,
      editorText: initialEditorText,
      suggestionStates: {},
      atsScore: analysis.atsScore,
      matchScore: analysis.atsMatch,
      createdAt: now
    });

    await insertActivity({
      userId: req.user.userId,
      activityType: "RESUME_SCANNED",
      activityName: "ATS Resume Scan",
      description: `Scanned ${fileName} against ${targetRole}. ATS Score: ${analysis.atsScore}%.`,
      metadata: { atsScore: analysis.atsScore, fileName, originalFormat: detectedFormat }
    });

    const exportMeta = resolveDefaultExportMeta(detectedFormat);
    const roadmapRecommendations = buildRoadmapFromAnalysis(analysis);

    return res.status(200).json({
      success: true,
      resumeId: resumeRecord.id,
      seniorityLevel,
      keywordSource: deterministic.keywordSource || "role_preset",
      ...(jobDescription ? { jobDescription } : {}),
      originalFormat: detectedFormat,
      originalExtension: detectedExtension,
      hasOriginalFile: Boolean(originalStorageKey),
      defaultExportFormat: exportMeta.defaultExportFormat,
      ...(exportMeta.convertedFromFormat ? { convertedFromFormat: exportMeta.convertedFromFormat } : {}),
      pageCount,
      ocrUsed,
      ...(structureMetadata ? { structureMetadata } : {}),
      atsScore: analysis.atsScore,
      atsMatch: analysis.atsMatch,
      baselineAtsScore: resumeRecord.baselineAtsScore,
      baselineMatchScore: resumeRecord.baselineMatchScore,
      parsedText: resumeText,
      editorHtml: sanitizedHtml,
      editorText: initialEditorText,
      suggestionStates: {},
      lastSavedAt: now,
      revisions: [initialRevision],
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
    await deletePrivateResumeDirectory(req.user.userId, resumeId);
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

// 3. GET SINGLE RESUME DOCUMENT, EDITOR STATE & REVISIONS (Owner-checked)
export async function getResumeDocumentHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const record = await findResumeByIdForUser(id, req.user.userId);
  if (!record) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const [revisions, hasOriginal] = await Promise.all([
    listResumeRevisions(record.id, req.user.userId),
    hasPrivateResumeFile(req.user.userId, record.originalStorageKey)
  ]);

  const fallbackFormat =
    record.originalFormat || detectResumeFormat(record.fileMimeType, record.resumeName).format;
  const exportMeta = resolveDefaultExportMeta(fallbackFormat);
  const resolvedHtml =
    record.editorHtml || structuredTextToEditorHtml(record.editorText || record.parsedContent || "");
  const resolvedEditorText =
    record.editorText || htmlToPlainText(resolvedHtml) || record.parsedContent || "";

  return res.status(200).json({
    success: true,
    resume: record,
    hasOriginalFile: hasOriginal,
    originalFormat: fallbackFormat,
    originalExtension: record.originalExtension || fallbackFormat,
    defaultExportFormat: exportMeta.defaultExportFormat,
    ...(exportMeta.convertedFromFormat ? { convertedFromFormat: exportMeta.convertedFromFormat } : {}),
    editorHtml: resolvedHtml,
    editorText: resolvedEditorText,
    suggestionStates: record.suggestionStates || {},
    revisions
  });
}

// 4. SAVE EDITABLE RESUME DOCUMENT & SUGGESTION STATES (+ optional revision checkpoint)
export async function saveResumeDocumentHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const sanitizedHtml = sanitizeEditorHtml(req.body.editorHtml);
  const extractedEditorText = htmlToPlainText(sanitizedHtml);
  if (extractedEditorText.trim().length < 10) {
    return res.status(400).json({
      success: false,
      error: { code: "EMPTY_DOCUMENT", message: "Edited document cannot be empty." }
    });
  }

  const now = new Date().toISOString();
  const nextSuggestionStates: Record<string, ResumeSuggestionState> = req.body.suggestionStates
    ? Object.fromEntries(
        Object.entries(req.body.suggestionStates as Record<string, any>).map(([k, v]) => [
          k,
          {
            status: v.status,
            ...(typeof v.customSuggested === "string" ? { customSuggested: v.customSuggested } : {}),
            ...(typeof v.targetSection === "string" ? { targetSection: v.targetSection } : {}),
            updatedAt: v.updatedAt || now
          }
        ])
      )
    : existing.suggestionStates || {};

  const updated = await updateResumeForUser(id, req.user.userId, {
    editorHtml: sanitizedHtml,
    editorText: extractedEditorText.substring(0, 50000),
    suggestionStates: nextSuggestionStates,
    lastSavedAt: now
  });

  let createdRevision = null;
  const shouldCreateRevision = req.body.createRevision !== false;
  if (shouldCreateRevision) {
    const existingRevisions = await listResumeRevisions(id, req.user.userId, 1);
    const latest = existingRevisions[0];
    const changedFromLatest =
      !latest ||
      latest.editorHtml !== sanitizedHtml ||
      JSON.stringify(latest.suggestionStates || {}) !== JSON.stringify(nextSuggestionStates);

    if (changedFromLatest) {
      const nextNum = await getNextResumeRevisionNumber(id, req.user.userId);
      createdRevision = await insertResumeRevision({
        id: generateUUID(),
        resumeId: id,
        userId: req.user.userId,
        revisionNumber: nextNum,
        label: req.body.saveLabel || "Manual Save",
        editorHtml: sanitizedHtml,
        editorText: extractedEditorText.substring(0, 50000),
        suggestionStates: nextSuggestionStates,
        atsScore: updated?.atsScore ?? existing.atsScore,
        matchScore: updated?.matchScore ?? existing.matchScore,
        createdAt: now
      });
    }
  }

  const revisions = await listResumeRevisions(id, req.user.userId);
  return res.status(200).json({
    success: true,
    resume: updated,
    editorHtml: sanitizedHtml,
    editorText: extractedEditorText,
    suggestionStates: nextSuggestionStates,
    lastSavedAt: now,
    createdRevision,
    revisions
  });
}

// 5. LIST REVISION HISTORY
export async function listResumeRevisionsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const revisions = await listResumeRevisions(id, req.user.userId);
  return res.status(200).json({ success: true, revisions });
}

// 6. RESTORE SPECIFIC REVISION
export async function restoreResumeRevisionHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { id, revisionId } = req.params;
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const targetRevision = await findResumeRevisionById(revisionId, id, req.user.userId);
  if (!targetRevision) {
    return res.status(404).json({
      success: false,
      error: { code: "REVISION_NOT_FOUND", message: "Revision checkpoint not found." }
    });
  }

  const now = new Date().toISOString();
  const updated = await updateResumeForUser(id, req.user.userId, {
    editorHtml: targetRevision.editorHtml,
    editorText: targetRevision.editorText,
    suggestionStates: targetRevision.suggestionStates || {},
    lastSavedAt: now
  });

  const nextNum = await getNextResumeRevisionNumber(id, req.user.userId);
  await insertResumeRevision({
    id: generateUUID(),
    resumeId: id,
    userId: req.user.userId,
    revisionNumber: nextNum,
    label: `Restored Rev #${targetRevision.revisionNumber}`,
    editorHtml: targetRevision.editorHtml,
    editorText: targetRevision.editorText,
    suggestionStates: targetRevision.suggestionStates || {},
    atsScore: updated?.atsScore ?? existing.atsScore,
    matchScore: updated?.matchScore ?? existing.matchScore,
    createdAt: now
  });

  const revisions = await listResumeRevisions(id, req.user.userId);
  return res.status(200).json({
    success: true,
    resume: updated,
    editorHtml: targetRevision.editorHtml,
    editorText: targetRevision.editorText,
    suggestionStates: targetRevision.suggestionStates || {},
    lastSavedAt: now,
    revisions
  });
}

// 7. REAL ATS RE-ANALYSIS ON ACTUAL SAVED EDITED DOCUMENT
export async function reanalyzeResumeDocumentHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  // If caller supplied unsaved edited html/suggestionStates alongside reanalyze, persist first
  let activeHtml = existing.editorHtml || structuredTextToEditorHtml(existing.editorText || existing.parsedContent || "");
  let activeSuggestionStates = existing.suggestionStates || {};
  if (typeof req.body?.editorHtml === "string" && req.body.editorHtml.trim().length > 0) {
    activeHtml = sanitizeEditorHtml(req.body.editorHtml);
  }
  if (req.body?.suggestionStates && typeof req.body.suggestionStates === "object") {
    activeSuggestionStates = req.body.suggestionStates;
  }

  const editedText = htmlToPlainText(activeHtml).trim();
  if (editedText.length < 50) {
    return res.status(400).json({
      success: false,
      error: { code: "INSUFFICIENT_TEXT", message: "Edited document text is too short (minimum 50 characters) for ATS re-analysis." }
    });
  }

  const targetRole =
    typeof req.body?.targetRole === "string" && req.body.targetRole.trim().length > 0
      ? req.body.targetRole.trim()
      : existing.targetRole || "Senior Software Engineer";
  const seniorityLevel = normalizeSeniorityLevel(
    typeof req.body?.seniorityLevel === "string"
      ? req.body.seniorityLevel
      : existing.analysis?.seniorityLevel
  );
  const jobDescription =
    typeof req.body?.jobDescription === "string"
      ? req.body.jobDescription.trim().slice(0, 15000)
      : typeof existing.analysis?.jobDescription === "string"
      ? existing.analysis.jobDescription
      : "";

  const previousMeasuredScore = existing.atsScore;
  const previousMeasuredMatch = existing.matchScore ?? existing.atsScore;
  const baselineAtsScore = existing.baselineAtsScore ?? existing.atsScore;
  const baselineMatchScore = existing.baselineMatchScore ?? existing.matchScore ?? existing.atsScore;

  try {
    const deterministic = extractDeterministicATSMetrics(editedText, targetRole, jobDescription, seniorityLevel);
    const analysis = await scanResumeContent({
      resumeText: editedText,
      targetRole,
      seniorityLevel,
      jobDescription,
      deterministicSummary: deterministic
    });
    await recordAIServiceUsage(
      req.user.userId,
      "resume_scan",
      analysis.modelUsed || "gemini-2.5-flash",
      Math.round(editedText.length / 4)
    );

    const now = new Date().toISOString();
    const enrichedAnalysis = {
      ...analysis,
      seniorityLevel,
      keywordSource: deterministic.keywordSource || "role_preset",
      ...(jobDescription ? { jobDescription } : {}),
      originalFormat: existing.originalFormat || "txt",
      reanalyzedAt: now,
      previousAtsScore: previousMeasuredScore,
      baselineAtsScore,
      baselineMatchScore,
      deterministicMetrics: deterministic
    };

    const updated = await updateResumeForUser(id, req.user.userId, {
      atsScore: analysis.atsScore,
      matchScore: analysis.atsMatch,
      targetRole,
      editorHtml: activeHtml,
      editorText: editedText.substring(0, 50000),
      suggestionStates: activeSuggestionStates,
      analysis: enrichedAnalysis,
      suggestions: analysis.suggestions,
      lastSavedAt: now
    });

    const nextNum = await getNextResumeRevisionNumber(id, req.user.userId);
    await insertResumeRevision({
      id: generateUUID(),
      resumeId: id,
      userId: req.user.userId,
      revisionNumber: nextNum,
      label: `Re-analyzed (${analysis.atsScore}%)`,
      editorHtml: activeHtml,
      editorText: editedText.substring(0, 50000),
      suggestionStates: activeSuggestionStates,
      atsScore: analysis.atsScore,
      matchScore: analysis.atsMatch,
      createdAt: now
    });

    const revisions = await listResumeRevisions(id, req.user.userId);
    const originalFormat = existing.originalFormat || "txt";
    const exportMeta = resolveDefaultExportMeta(originalFormat);
    const roadmapRecommendations = buildRoadmapFromAnalysis(analysis);

    return res.status(200).json({
      success: true,
      resumeId: id,
      seniorityLevel,
      keywordSource: deterministic.keywordSource || "role_preset",
      ...(jobDescription ? { jobDescription } : {}),
      originalFormat,
      originalExtension: existing.originalExtension || originalFormat,
      hasOriginalFile: await hasPrivateResumeFile(req.user.userId, existing.originalStorageKey),
      defaultExportFormat: exportMeta.defaultExportFormat,
      ...(exportMeta.convertedFromFormat ? { convertedFromFormat: exportMeta.convertedFromFormat } : {}),
      atsScore: analysis.atsScore,
      atsMatch: analysis.atsMatch,
      baselineAtsScore,
      baselineMatchScore,
      previousAtsScore: previousMeasuredScore,
      previousMatchScore: previousMeasuredMatch,
      scoreDelta: analysis.atsScore - previousMeasuredScore,
      baselineDelta: analysis.atsScore - baselineAtsScore,
      parsedText: existing.parsedContent || editedText,
      editorHtml: activeHtml,
      editorText: editedText,
      suggestionStates: activeSuggestionStates,
      lastSavedAt: now,
      revisions,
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
      resume: updated,
      analysis: enrichedAnalysis
    });
  } catch (err: any) {
    console.error("[RESUME REANALYZE ERROR]:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: { code: err?.code || "REANALYZE_FAILED", message: err.message || "Failed to re-analyze edited document." }
    });
  }
}

// 8. EXPORT ORIGINAL OR EDITED DOCUMENT IN SAME OR REQUESTED FORMAT (Owner-checked)
export async function exportResumeDocumentHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = req.params.id;
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  const variantParam = String(req.query.variant || "edited").toLowerCase();
  const variant: "original" | "edited" = variantParam === "original" ? "original" : "edited";
  const formatParam = String(req.query.format || "same").toLowerCase();
  const allowedFormats = new Set(["same", "pdf", "docx", "rtf", "txt", "md"]);
  if (!allowedFormats.has(formatParam)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_EXPORT_FORMAT", message: "Requested export format must be one of: same, pdf, docx, rtf, txt, md." }
    });
  }

  const originalFormat =
    existing.originalFormat ||
    (() => {
      try {
        return detectResumeFormat(existing.fileMimeType, existing.resumeName).format;
      } catch {
        return "txt" as ResumeDocumentFormat;
      }
    })();

  const originalBuffer = await readPrivateResumeFile(req.user.userId, existing.originalStorageKey);
  const editorHtml =
    existing.editorHtml || structuredTextToEditorHtml(existing.editorText || existing.parsedContent || "");

  // Collect ONLY accepted suggestions so rejected suggestions are strictly excluded
  const states = existing.suggestionStates || {};
  const suggestionsMap = new Map<string, { before: string; after: string }>();
  for (const s of existing.suggestions || []) {
    if (s?.id && s?.before && s?.after) {
      suggestionsMap.set(String(s.id), { before: String(s.before), after: String(s.after) });
    }
  }
  const grammarList = Array.isArray(existing.analysis?.grammarIssues) ? existing.analysis.grammarIssues : [];
  for (const g of grammarList) {
    const gId = String(g?.id || "");
    const before = String(g?.current || g?.original || "");
    const after = String(g?.suggested || g?.corrected || "");
    if (gId && before && after) {
      suggestionsMap.set(gId, { before, after });
    }
  }

  const acceptedReplacements: Array<{ before: string; after: string }> = [];
  for (const [sugId, state] of Object.entries(states)) {
    if (state?.status !== "accepted") continue;
    const origSug = suggestionsMap.get(sugId);
    if (!origSug) continue;
    acceptedReplacements.push({
      before: origSug.before,
      after: state.customSuggested?.trim() || origSug.after
    });
  }

  try {
    const exported = await exportResumeDocument({
      variant,
      requestedFormat: formatParam as "same" | "pdf" | "docx" | "rtf" | "txt" | "md",
      originalFormat,
      originalExtension: existing.originalExtension || originalFormat,
      originalMimeType: existing.fileMimeType,
      originalFileName: existing.resumeName,
      originalBuffer,
      editorHtml,
      baselineText: existing.parsedContent,
      suggestionReplacements: acceptedReplacements
    });

    if (variant === "edited") {
      const editedKey = await saveEditedResumeFile(req.user.userId, existing.id, exported.extension, exported.buffer);
      await updateResumeForUser(id, req.user.userId, {
        editedStorageKey: editedKey,
        lastExportFormat: exported.format,
        lastExportedAt: new Date().toISOString()
      });
    }

    res.setHeader("Content-Type", exported.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${exported.fileName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Export-Format", exported.format);
    res.setHeader("X-Export-Layout-Mode", exported.layoutMode);
    if (exported.convertedFromFormat) {
      res.setHeader("X-Export-Converted-From", exported.convertedFromFormat);
    }
    if (exported.warnings.length > 0) {
      res.setHeader("X-Export-Notices", encodeURIComponent(JSON.stringify(exported.warnings)));
    }
    return res.status(200).send(exported.buffer);
  } catch (err: any) {
    const status = /not available/i.test(err?.message || "") ? 404 : 500;
    return res.status(status).json({
      success: false,
      error: { code: "EXPORT_FAILED", message: err.message || "Failed to export resume document." }
    });
  }
}

// 9. BLOCK DIRECT SCORE TAMPERING (Legacy PATCH endpoint refuses manual score overrides)
export async function updateResumeScoreHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const id = String(req.params.id || "");
  const existing = await findResumeByIdForUser(id, req.user.userId);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: { code: "RESUME_NOT_FOUND", message: "Resume record not found." }
    });
  }

  return res.status(403).json({
    success: false,
    error: {
      code: "SCORE_MODIFICATION_FORBIDDEN",
      message:
        "Measured ATS scores cannot be modified directly. Save document edits and run /api/resumes/:id/reanalyze to compute a verified score."
    }
  });
}

// 10. DELETE RESUME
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
