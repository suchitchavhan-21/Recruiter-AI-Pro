import { spawn, ChildProcess } from "child_process";
import path from "path";
import { ENV } from "../config/env";

let pythonProcess: ChildProcess | null = null;
let isPythonServiceReady = false;

export const AI_SERVICE_URL = ENV.AI_SERVICE_URL;

function getAiServiceUrl(): string {
  return ENV.AI_SERVICE_URL || process.env.AI_SERVICE_URL || AI_SERVICE_URL;
}

export class PythonServiceHttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "PythonServiceHttpError";
    this.statusCode = statusCode;
  }
}

function buildPythonServiceHeaders(extraHeaders?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  if (ENV.AI_SERVICE_SECRET && ENV.AI_SERVICE_SECRET.trim().length > 0) {
    headers["X-Internal-Service-Key"] = ENV.AI_SERVICE_SECRET.trim();
  }
  return headers;
}

function formatPythonErrorDetail(parsed: any, fallback: string): string {
  const raw = parsed?.detail ?? parsed?.error?.message ?? parsed?.error ?? parsed?.message;
  if (typeof raw === "string" && raw.trim()) {
    return raw;
  }
  if (Array.isArray(raw)) {
    const parts = raw.map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const loc = Array.isArray(item.loc)
          ? item.loc.filter((part: unknown) => part !== "body").join(".")
          : "";
        const msg = typeof item.msg === "string" ? item.msg : JSON.stringify(item);
        return loc ? `${loc}: ${msg}` : msg;
      }
      return String(item);
    });
    return parts.filter(Boolean).join("; ") || fallback;
  }
  if (raw && typeof raw === "object") {
    if (typeof raw.message === "string") return raw.message;
    try {
      return JSON.stringify(raw);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

async function fetchPythonJson(
  url: string,
  init: RequestInit | undefined,
  actionName: string,
  timeoutMs: number
): Promise<any> {
  const mergedHeaders = {
    ...buildPythonServiceHeaders(),
    ...((init?.headers as Record<string, string>) || {})
  };
  const res = await fetch(url, {
    ...init,
    headers: mergedHeaders,
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    let detail = res.statusText;
    if (bodyText) {
      try {
        const parsed = JSON.parse(bodyText);
        detail = formatPythonErrorDetail(parsed, bodyText);
      } catch {
        detail = bodyText;
      }
    }
    throw new PythonServiceHttpError(res.status, `${actionName} failed: ${detail}`);
  }

  return await res.json();
}

/**
 * Boots the Python FastAPI RAG microservice as a managed child process.
 */
export function startPythonAIService(): void {
  if (pythonProcess) {
    return;
  }

  const aiServiceDir = path.join(process.cwd(), "ai-service");
  console.log(`[PYTHON AI SERVICE] Spawning FastAPI microservice from: ${aiServiceDir}`);

  try {
    pythonProcess = spawn(ENV.PYTHON_BIN, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], {
      cwd: aiServiceDir,
      env: {
        PATH: process.env.PATH || "",
        SystemRoot: process.env.SystemRoot || "",
        COMSPEC: process.env.COMSPEC || "",
        TEMP: process.env.TEMP || "",
        TMP: process.env.TMP || "",
        NODE_ENV: ENV.NODE_ENV,
        PYTHONPATH: aiServiceDir,
        GEMINI_API_KEY: ENV.GEMINI_API_KEY || "",
        GEMINI_MODEL: "gemini-3.5-flash",
        EMBEDDING_MODEL: "gemini-embedding-001",
        AI_SERVICE_SECRET: ENV.AI_SERVICE_SECRET || ""
      },
      stdio: ["ignore", "pipe", "pipe"]
    });

    pythonProcess.on("error", (err) => {
      console.warn(`[PYTHON AI SERVICE] Failed to spawn '${ENV.PYTHON_BIN}':`, err.message);
      pythonProcess = null;
      isPythonServiceReady = false;
    });

    pythonProcess.stdout?.on("data", (data) => {
      const msg = data.toString().trim();
      if (msg.includes("Application startup complete") || msg.includes("Uvicorn running")) {
        isPythonServiceReady = true;
        console.log("✅ [PYTHON AI SERVICE] FastAPI RAG microservice is READY on port 8000.");
      }
    });

    pythonProcess.stderr?.on("data", (data) => {
      const msg = data.toString().trim();
      if (msg.includes("Uvicorn running") || msg.includes("Application startup complete")) {
        isPythonServiceReady = true;
        console.log("✅ [PYTHON AI SERVICE] FastAPI RAG microservice is READY on port 8000.");
      }
    });

    pythonProcess.on("exit", (code, signal) => {
      console.warn(`[PYTHON AI SERVICE] Process exited with code ${code}, signal ${signal}.`);
      pythonProcess = null;
      isPythonServiceReady = false;
    });

    // Run health check ping
    setTimeout(async () => {
      try {
        const res = await fetch(`${getAiServiceUrl()}/health`);
        if (res.ok) {
          isPythonServiceReady = true;
          console.log("✅ [PYTHON AI SERVICE] Health check passed.");
        }
      } catch {
        // Will retry on first request
      }
    }, 2000);

  } catch (err) {
    console.warn("[PYTHON AI SERVICE] Warning: Could not spawn Python AI microservice:", err);
  }
}

/**
 * Checks if the Python AI microservice is responsive.
 */
export async function checkPythonServiceHealth(): Promise<{ ready: boolean; stats?: any }> {
  try {
    const res = await fetch(`${getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      isPythonServiceReady = true;
      return { ready: true, stats: data };
    }
  } catch (e) {
    isPythonServiceReady = false;
  }
  return { ready: false };
}

/**
 * Invokes RAG-grounded interview generation via Python AI Service.
 */
export async function callPythonRAGGenerateInterview(params: {
  jd: string;
  role?: string;
  companyName?: string;
  persona?: string;
  interviewerCount?: number;
  ownerId?: string;
}): Promise<any | null> {
  try {
    const res = await fetch(`${getAiServiceUrl()}/api/v1/rag/generate-interview`, {
      method: "POST",
      headers: buildPythonServiceHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        job_description: params.jd,
        role: params.role || "Software Engineer",
        company_name: params.companyName || "Technology Firm",
        persona: params.persona || "mentor",
        interviewer_count: params.interviewerCount || 1,
        owner_id: params.ownerId,
        include_retrieved_context: true
      }),
      signal: AbortSignal.timeout(20000)
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch (err) {
    console.warn("[PYTHON RAG CALL] AI service call timed out or failed, utilizing Node.js Gemini fallback:", err);
  }
  return null;
}

/**
 * Searches the RAG Vector Knowledge Base.
 */
export async function callPythonRAGSearch(query: string, topK: number = 4, ownerId?: string): Promise<any> {
  return fetchPythonJson(
    `${getAiServiceUrl()}/api/v1/rag/search`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, top_k: topK, owner_id: ownerId })
    },
    "RAG search",
    8000
  );
}

/**
 * Ingests a text document into the RAG knowledge base.
 */
export async function callPythonRAGIngest(
  title: string,
  content: string,
  metadata: any = {},
  ownerId?: string,
  documentId?: string
): Promise<any> {
  return fetchPythonJson(
    `${getAiServiceUrl()}/api/v1/documents/ingest`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(documentId ? { document_id: documentId } : {}),
        title,
        content,
        metadata: {
          ...metadata,
          ...(ownerId
            ? { owner_id: ownerId, scope: metadata?.scope === "global" ? "global" : "private" }
            : {})
        }
      })
    },
    "RAG ingestion",
    10000
  );
}

/**
 * Uploads and ingests a document file into the RAG knowledge base.
 */
export async function callPythonRAGUploadFile(formData: FormData): Promise<any> {
  return fetchPythonJson(
    `${getAiServiceUrl()}/api/v1/documents/upload`,
    {
      method: "POST",
      body: formData
    },
    "File upload",
    15000
  );
}

/**
 * Lists all indexed documents visible to the caller in the RAG knowledge base.
 */
export async function callPythonRAGListDocuments(ownerId?: string, includePrivate = false): Promise<any> {
  const params = new URLSearchParams();
  if (ownerId) params.set("owner_id", ownerId);
  if (includePrivate) params.set("include_private", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return fetchPythonJson(`${getAiServiceUrl()}/api/v1/documents${qs}`, undefined, "RAG list documents", 5000);
}

/**
 * Deletes a document from the RAG knowledge base.
 */
export async function callPythonRAGDeleteDocument(
  documentId: string,
  ownerId?: string,
  adminOverride = false
): Promise<any> {
  const params = new URLSearchParams();
  if (ownerId) params.set("owner_id", ownerId);
  if (adminOverride) params.set("admin_override", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return fetchPythonJson(
    `${getAiServiceUrl()}/api/v1/documents/${encodeURIComponent(documentId)}${qs}`,
    { method: "DELETE" },
    "RAG delete document",
    5000
  );
}

/**
 * Triggers vector store re-embedding / FAISS index rebuild on Python service.
 */
export async function callPythonRAGReindex(): Promise<any> {
  return fetchPythonJson(
    `${getAiServiceUrl()}/api/v1/rag/reindex`,
    { method: "POST" },
    "RAG reindex",
    20000
  );
}

/**
 * Fetches RAG pipeline stats.
 */
export async function callPythonRAGStats(): Promise<any> {
  return fetchPythonJson(`${getAiServiceUrl()}/api/v1/rag/stats`, undefined, "RAG stats", 5000);
}
