import { Request, Response } from "express";
import { 
  checkPythonServiceHealth, 
  callPythonRAGSearch, 
  callPythonRAGIngest, 
  callPythonRAGListDocuments, 
  callPythonRAGDeleteDocument, 
  callPythonRAGStats 
} from "../services/pythonService";
import multer from "multer";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB limit
});

export const ragUploadMiddleware = upload.single("file");

export async function getRAGStatusHandler(req: Request, res: Response) {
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
    message: "Python microservice running in background or using local Node.js Gemini pipeline."
  });
}

export async function ragSearchHandler(req: Request, res: Response) {
  try {
    const { query, top_k } = req.body;
    if (!query || typeof query !== "string") {
      return res.status(400).json({ error: "Missing required query string." });
    }
    const results = await callPythonRAGSearch(query, top_k || 4);
    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to search knowledge base." });
  }
}

export async function listRAGDocumentsHandler(req: Request, res: Response) {
  try {
    const data = await callPythonRAGListDocuments();
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to list knowledge documents." });
  }
}

export async function ingestRAGDocumentHandler(req: Request, res: Response) {
  try {
    const { title, content, metadata } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: "Title and content are required." });
    }
    const result = await callPythonRAGIngest(title, content, metadata || {});
    return res.status(201).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to ingest document." });
  }
}

export async function uploadRAGFileHandler(req: Request, res: Response) {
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

    const response = await fetch("http://127.0.0.1:8000/api/v1/documents/upload", {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `File upload failed: ${errText}` });
    }

    const data = await response.json();
    return res.status(201).json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to upload file to RAG service." });
  }
}

export async function deleteRAGDocumentHandler(req: Request, res: Response) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: "Missing document id." });
    }
    const result = await callPythonRAGDeleteDocument(id);
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to delete document." });
  }
}
