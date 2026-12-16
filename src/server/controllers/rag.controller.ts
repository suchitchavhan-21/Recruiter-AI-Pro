import { Response } from "express";
import { z } from "zod";
import { 
  checkPythonServiceHealth, 
  callPythonRAGSearch, 
  callPythonRAGIngest, 
  callPythonRAGUploadFile,
  callPythonRAGListDocuments, 
  callPythonRAGDeleteDocument, 
  callPythonRAGStats,
  PythonServiceHttpError
} from "../services/pythonService";
import { extractDocumentText, sanitizeUploadFilename } from "../services/fileParser.service";
import {
  getLocalRAGStats,
  ingestLocalRAGDocument,
  listLocalRAGDocuments,
  searchLocalRAG,
  deleteLocalRAGDocument
} from "../services/ragLocal.service";
import { AuthenticatedRequest } from "../middleware/auth";
import { recordAIServiceUsage } from "../middleware/aiQuota";
import { ENV } from "../config/env";
import multer from "multer";

export const ragSearchSchema = z.object({
  query: z.string().trim().min(2, "Search query must be at least 2 characters.").max(1000, "Search query must not exceed 1000 characters."),
  top_k: z.number().int().min(1).max(20).optional()
});

export const ragIngestSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(200, "Title must not exceed 200 characters."),
  content: z.string().trim().min(10, "Content must be at least 10 characters.").max(100000, "Content exceeds maximum 100,000 character limit."),
  metadata: z.record(z.string(), z.any()).optional()
});

function sendRagProxyError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof PythonServiceHttpError) {
    const safeClientMessage =
      ENV.NODE_ENV === "production" && error.statusCode >= 500
        ? fallbackMessage
        : error.message;
    return res.status(error.statusCode).json({
      success: false,
      error: safeClientMessage
    });
  }
  const safeMsg = ENV.NODE_ENV === "production" ? fallbackMessage : (error as any)?.message || fallbackMessage;
  return res.status(503).json({
    success: false,
    error: safeMsg
  });
}

const ALLOWED_RAG_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "text/markdown"
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    const hasExt = /\.(pdf|docx|doc|txt|md)$/i.test(lower);
    const hasMime = ALLOWED_RAG_MIMES.has(mime);
    if (hasExt && (!mime || mime === "application/octet-stream" || hasMime)) {
      cb(null, true);
    } else {
      const err = new Error("Unsupported RAG document type. Upload PDF, DOCX, DOC, TXT, or MD files.") as Error & {
        statusCode?: number;
        code?: string;
      };
      err.statusCode = 400;
      err.code = "INVALID_FILE_FORMAT";
      cb(err);
    }
  }
});

export const ragUploadMiddleware = upload.single("file");

export async function getRAGStatusHandler(req: AuthenticatedRequest, res: Response) {
  const health = await checkPythonServiceHealth();
  if (health.ready) {
    try {
      const stats = await callPythonRAGStats();
      return res.json({
        success: true,
        status: "active",
        service: "FastAPI FAISS RAG Service",
        stats
      });
    } catch {
      return res.json({
        success: true,
        status: "active",
        health: health.stats
      });
    }
  }

  const localStats = getLocalRAGStats(req.user?.userId);
  return res.json({
    success: true,
    status: "fallback",
    service: "SQLite Local RAG Fallback",
    message: "Python microservice offline; utilizing SQLite local knowledge store & Node Gemini pipeline.",
    stats: localStats
  });
}

export async function ragSearchHandler(req: AuthenticatedRequest, res: Response) {
  const { query, top_k } = req.body;
  try {
    const results = await callPythonRAGSearch(query, top_k || 4, req.user?.userId);
    await recordAIServiceUsage(req.user?.userId, "rag_search", "gemini-embedding-001", Math.round(query.length / 4));
    return res.json(results);
  } catch (error: any) {
    if (error instanceof PythonServiceHttpError) {
      return sendRagProxyError(res, error, "RAG knowledge search failed.");
    }
    const localResults = searchLocalRAG(query, top_k || 4, req.user?.userId);
    await recordAIServiceUsage(req.user?.userId, "rag_search", "sqlite-lexical-fallback", Math.round(query.length / 4));
    return res.json(localResults);
  }
}

export async function listRAGDocumentsHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const data = await callPythonRAGListDocuments(req.user?.userId);
    return res.json(data);
  } catch (error: any) {
    if (error instanceof PythonServiceHttpError) {
      return sendRagProxyError(res, error, "RAG document listing failed.");
    }
    return res.json(listLocalRAGDocuments(req.user?.userId));
  }
}

export async function ingestRAGDocumentHandler(req: AuthenticatedRequest, res: Response) {
  const { title, content, metadata } = req.body;
  try {
    const result = await callPythonRAGIngest(title, content, metadata || {}, req.user?.userId);
    await recordAIServiceUsage(req.user?.userId, "rag_ingest", "gemini-embedding-001", Math.round(content.length / 4));
    return res.status(201).json(result);
  } catch (error: any) {
    if (error instanceof PythonServiceHttpError) {
      return sendRagProxyError(res, error, "RAG document ingestion failed.");
    }
    if (!req.user?.userId) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }
    const localRes = ingestLocalRAGDocument({
      ownerId: req.user.userId,
      title,
      content,
      metadata: metadata || {}
    });
    await recordAIServiceUsage(req.user.userId, "rag_ingest", "sqlite-lexical-fallback", Math.round(content.length / 4));
    return res.status(201).json(localRes);
  }
}

export async function uploadRAGFileHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  const safeFileName = sanitizeUploadFilename(req.file.originalname, "uploaded-doc.txt");
  const cleanTitle = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 200) : "";
  const cleanRole = typeof req.body?.role === "string" ? req.body.role.trim().slice(0, 100) : "";
  const cleanTech = typeof req.body?.technology === "string" ? req.body.technology.trim().slice(0, 100) : "";

  let extractedText = "";
  try {
    const extracted = await extractDocumentText(req.file.buffer, req.file.mimetype, safeFileName);
    extractedText = extracted.text.trim();
  } catch (parseErr: any) {
    return res.status(400).json({
      success: false,
      error: parseErr?.message || "Invalid or unreadable RAG document."
    });
  }

  if (extractedText.length < 10) {
    return res.status(400).json({
      success: false,
      error: "Extracted document text is too short (minimum 10 characters)."
    });
  }

  try {
    const isLegacyDoc = /\.doc$/i.test(safeFileName);
    let data: any;
    if (isLegacyDoc) {
      data = await callPythonRAGIngest(
        cleanTitle || safeFileName.replace(/\.doc$/i, ""),
        extractedText.slice(0, 100_000),
        {
          role: cleanRole || "General",
          technology: cleanTech || "General",
          source_type: "upload",
          filename: safeFileName,
          scope: "private"
        },
        req.user?.userId
      );
    } else {
      const formData = new FormData();
      const blob = new Blob([req.file.buffer], { type: req.file.mimetype || "application/octet-stream" });
      formData.append("file", blob, safeFileName);
      if (cleanTitle) formData.append("title", cleanTitle);
      if (cleanRole) formData.append("role", cleanRole);
      if (cleanTech) formData.append("technology", cleanTech);
      if (req.user?.userId) formData.append("owner_id", req.user.userId);
      data = await callPythonRAGUploadFile(formData);
    }
    await recordAIServiceUsage(req.user?.userId, "rag_upload", "gemini-embedding-001", Math.round(req.file.size / 8));
    return res.status(201).json(data);
  } catch (error: any) {
    if (error instanceof PythonServiceHttpError) {
      return sendRagProxyError(res, error, "RAG service is currently unavailable.");
    }
    if (!req.user?.userId) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }
    try {
      const localTitle = cleanTitle || safeFileName || "Uploaded Document";
      const localRes = ingestLocalRAGDocument({
        ownerId: req.user.userId,
        title: localTitle,
        content: extractedText.slice(0, 100_000),
        metadata: {
          filename: safeFileName,
          role: cleanRole || "General",
          technology: cleanTech || "General",
          source_type: "upload"
        }
      });
      await recordAIServiceUsage(req.user.userId, "rag_upload", "sqlite-lexical-fallback", Math.round(req.file.size / 8));
      return res.status(201).json(localRes);
    } catch (parseErr: any) {
      return res.status(400).json({
        success: false,
        error: parseErr?.message || "Failed to extract text from uploaded RAG file."
      });
    }
  }
}

export async function deleteRAGDocumentHandler(req: AuthenticatedRequest, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ success: false, error: "Missing document id." });
  }
  try {
    const result = await callPythonRAGDeleteDocument(id, req.user?.userId);
    return res.json(result);
  } catch (error: any) {
    if (error instanceof PythonServiceHttpError) {
      return sendRagProxyError(res, error, "Failed to delete document from RAG service.");
    }
    const del = deleteLocalRAGDocument(id, req.user?.userId);
    if (del.status !== 200) {
      return res.status(del.status).json({ success: false, error: del.message });
    }
    return res.json({ success: true, message: del.message });
  }
}
