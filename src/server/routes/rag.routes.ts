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

export const ragRouter = Router();

// RAG Knowledge Base and Search endpoints
ragRouter.get("/status", getRAGStatusHandler);
ragRouter.post("/search", ragSearchHandler);
ragRouter.get("/documents", listRAGDocumentsHandler);
ragRouter.post("/ingest", ingestRAGDocumentHandler);
ragRouter.post("/upload", ragUploadMiddleware, uploadRAGFileHandler);
ragRouter.delete("/documents/:id", deleteRAGDocumentHandler);
