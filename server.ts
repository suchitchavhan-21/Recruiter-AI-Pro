import express from "express";
import path from "path";
import fs from "fs";
import { createExpressApp } from "./src/server/app";
import { ENV } from "./src/server/config/env";
import { runDatabaseSeed } from "./src/server/db/seed";
import { startPythonAIService } from "./src/server/services/pythonService";

const PORT = ENV.PORT || 3000;

async function startServer() {
  // Optionally start the Python FastAPI RAG microservice in the background if explicitly enabled
  if (ENV.START_AI_SERVICE) {
    try {
      startPythonAIService();
    } catch (pyErr) {
      console.warn("[INIT] Python AI Service start note (non-blocking):", pyErr);
    }
  } else {
    console.log("[INIT] Python AI Service auto-start is disabled (default). RAG will connect to AI_SERVICE_URL when available or gracefully use Node/Gemini fallback.");
  }

  // Initialize default database seeding if empty
  try {
    await runDatabaseSeed({ force: false });
  } catch (seedErr) {
    console.warn("[INIT] Database auto-seed check:", seedErr);
  }

  const app = createExpressApp();

  if (ENV.NODE_ENV !== "production") {
    console.log("🚀 Starting server in DEVELOPMENT mode with Vite Middleware on port", PORT);
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    let finalDistPath = path.join(process.cwd(), "dist");
    if (__dirname.endsWith("dist") || fs.existsSync(path.join(__dirname, "index.html"))) {
      finalDistPath = __dirname;
    }

    console.log(`🚀 Starting server in PRODUCTION mode serving static assets from: ${finalDistPath}`);
    app.use(express.static(finalDistPath));
    app.all("/api/*", (_req, res) => {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "API endpoint not found." }
      });
    });
    app.get("*", (req, res) => {
      res.sendFile(path.join(finalDistPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ Recruiter AI Pro Server is actively running on http://localhost:${PORT} (bound to 0.0.0.0:${PORT})`);
  });
}

startServer().catch((err) => {
  console.error("❌ Fatal server startup error:", err);
  process.exit(1);
});
