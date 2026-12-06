import { Router, type RequestHandler } from "express";
import { 
  getRAGStatusHandler, 
  ragSearchHandler, 
  listRAGDocumentsHandler, 
  ingestRAGDocumentHandler, 
  uploadRAGFileHandler, 
  deleteRAGDocumentHandler,
  ragUploadMiddleware,
  ragSearchSchema,
  ragIngestSchema
} from "../controllers/rag.controller";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth";
import { createRateLimiter, resolveClientIp } from "../middleware/security";
import { validateBody } from "../middleware/validate";
import { enforceAiQuota } from "../middleware/aiQuota";
import { ENV } from "../config/env";

function createDefaultRagLimiter(): RequestHandler {
  return createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AI,
    message: "RAG rate limit reached. Please wait a moment before sending additional requests.",
    keyGenerator: (req) => (req as AuthenticatedRequest).user?.userId || resolveClientIp(req)
  });
}

export function createRagRouter(sharedAiLimiter?: RequestHandler): Router {
  const router = Router();
  const ragLimiter = sharedAiLimiter || createDefaultRagLimiter();

  // All RAG Knowledge Base and Search endpoints require authentication
  router.use(requireAuth);

  router.get("/status", getRAGStatusHandler);
  router.post("/search", ragLimiter, enforceAiQuota("rag_search"), validateBody(ragSearchSchema), ragSearchHandler);
  router.get("/documents", listRAGDocumentsHandler);
  router.post("/ingest", ragLimiter, enforceAiQuota("rag_ingest"), validateBody(ragIngestSchema), ingestRAGDocumentHandler);
  router.post("/upload", ragLimiter, enforceAiQuota("rag_upload"), ragUploadMiddleware, uploadRAGFileHandler);
  router.delete("/documents/:id", deleteRAGDocumentHandler);

  return router;
}

export const ragRouter = createRagRouter();
