import { Response } from "express";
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
import { AuthenticatedRequest } from "../middleware/auth";
import multer from "multer";

function sendRagProxyError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof PythonServiceHttpError) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message
    });
  }
  return res.status(503).json({
    success: false,
    error: (error as any)?.message || fallbackMessage
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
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

  return res.json({
    success: true,
    status: "fallback",
    message: "Python microservice offline; utilizing Node.js Gemini pipeline."
  });
}

export async function ragSearchHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const { query, top_k } = req.body;
    if (!query || typeof query !== "string") {
      return res.status(400).json({ success: false, error: "Missing required query string." });
    }
    const results = await callPythonRAGSearch(query, top_k || 4, req.user?.userId);
    return res.json(results);
  } catch (error: any) {
    console.warn("[RAG SEARCH ERROR]", error?.message || error);
    return sendRagProxyError(res, error, "RAG knowledge search is currently unavailable.");
  }
}

export async function listRAGDocumentsHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const data = await callPythonRAGListDocuments(req.user?.userId);
    return res.json(data);
  } catch (error: any) {
    console.warn("[RAG LIST ERROR]", error?.message || error);
    return sendRagProxyError(res, error, "RAG document listing is currently unavailable.");
  }
}

export async function ingestRAGDocumentHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const { title, content, metadata } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, error: "Title and content are required." });
    }
    const result = await callPythonRAGIngest(title, content, metadata || {}, req.user?.userId);
    return res.status(201).json(result);
  } catch (error: any) {
    console.warn("[RAG INGEST ERROR]", error?.message || error);
    return sendRagProxyError(res, error, "RAG document ingestion is currently unavailable.");
  }
}

export async function uploadRAGFileHandler(req: AuthenticatedRequest, res: Response) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const formData = new FormData();
    const blob = new Blob([req.file.buffer], { type: req.file.mimetype || "application/octet-stream" });
    formData.append("file", blob, req.file.originalname);
    if (req.body.title) formData.append("title", req.body.title);
    if (req.body.role) formData.append("role", req.body.role);
    if (req.body.technology) formData.append("technology", req.body.technology);
    if (req.user?.userId) formData.append("owner_id", req.user.userId);

    const data = await callPythonRAGUploadFile(formData);
    return res.status(201).json(data);
  } catch (error: any) {
    console.warn("[RAG UPLOAD ERROR]", error);
    return sendRagProxyError(res, error, "RAG service is currently unavailable.");
  }
}

export async function deleteRAGDocumentHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, error: "Missing document id." });
    }
    const result = await callPythonRAGDeleteDocument(id, req.user?.userId);
    return res.json(result);
  } catch (error: any) {
    console.warn("[RAG DELETE ERROR]", error?.message || error);
    return sendRagProxyError(res, error, "Failed to delete document from RAG service.");
  }
}
