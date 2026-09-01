import { spawn, ChildProcess } from "child_process";
import path from "path";
import { ENV } from "../config/env";

let pythonProcess: ChildProcess | null = null;
let isPythonServiceReady = false;

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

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
    pythonProcess = spawn("python3", ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], {
      cwd: aiServiceDir,
      env: {
        ...process.env,
        PYTHONPATH: aiServiceDir,
        GEMINI_API_KEY: ENV.GEMINI_API_KEY || "",
        GEMINI_MODEL: "gemini-2.5-flash",
        EMBEDDING_MODEL: "text-embedding-004"
      },
      stdio: ["ignore", "pipe", "pipe"]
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
        const res = await fetch(`${AI_SERVICE_URL}/health`);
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
    const res = await fetch(`${AI_SERVICE_URL}/health`, { signal: AbortSignal.timeout(3000) });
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
}): Promise<any | null> {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/api/v1/rag/generate-interview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        job_description: params.jd,
        role: params.role || "Software Engineer",
        company_name: params.companyName || "Technology Firm",
        persona: params.persona || "mentor",
        interviewer_count: params.interviewerCount || 1,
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
export async function callPythonRAGSearch(query: string, topK: number = 4): Promise<any> {
  const res = await fetch(`${AI_SERVICE_URL}/api/v1/rag/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, top_k: topK }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    throw new Error(`RAG search failed: ${res.statusText}`);
  }
  return await res.json();
}

/**
 * Ingests a text document into the RAG knowledge base.
 */
export async function callPythonRAGIngest(title: string, content: string, metadata: any = {}): Promise<any> {
  const res = await fetch(`${AI_SERVICE_URL}/api/v1/documents/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, content, metadata }),
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) {
    throw new Error(`RAG ingestion failed: ${res.statusText}`);
  }
  return await res.json();
}

/**
 * Lists all indexed documents in the RAG knowledge base.
 */
export async function callPythonRAGListDocuments(): Promise<any> {
  const res = await fetch(`${AI_SERVICE_URL}/api/v1/documents`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) {
    throw new Error(`RAG list documents failed: ${res.statusText}`);
  }
  return await res.json();
}

/**
 * Deletes a document from the RAG knowledge base.
 */
export async function callPythonRAGDeleteDocument(documentId: string): Promise<any> {
  const res = await fetch(`${AI_SERVICE_URL}/api/v1/documents/${documentId}`, {
    method: "DELETE",
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) {
    throw new Error(`RAG delete document failed: ${res.statusText}`);
  }
  return await res.json();
}

/**
 * Fetches RAG pipeline stats.
 */
export async function callPythonRAGStats(): Promise<any> {
  const res = await fetch(`${AI_SERVICE_URL}/api/v1/rag/stats`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) {
    throw new Error(`RAG stats failed: ${res.statusText}`);
  }
  return await res.json();
}
