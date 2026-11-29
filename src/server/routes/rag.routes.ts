import { Router } from "express";
import { 
  getRAGStatusHandler, 
  ragSearchHandler, 
  listRAGDocumentsHandler, 
  ingestRAGDocumentHandler, 
  uploadRAGFileHandler, 
  deleteRAGDocumentHandler,
  ragUploadMiddleware
} from "../controllers/rag.controller";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { ENV } from "../config/env";

const ragLimiter = createRateLimiter({
  windowMs: ENV.RATE_LIMIT_WINDOW_MS,
  max: ENV.RATE_LIMIT_MAX_AI,
  message: "RAG rate limit reached. Please wait a moment before sending additional requests.",
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
});

export const ragRouter = Router();

// All RAG Knowledge Base and Search endpoints require authentication
ragRouter.use(requireAuth);

ragRouter.get("/status", getRAGStatusHandler);
ragRouter.post("/search", ragLimiter, ragSearchHandler);
ragRouter.get("/documents", listRAGDocumentsHandler);
ragRouter.post("/ingest", ragLimiter, ingestRAGDocumentHandler);
ragRouter.post("/upload", ragLimiter, ragUploadMiddleware, uploadRAGFileHandler);
ragRouter.delete("/documents/:id", deleteRAGDocumentHandler);
