import express from "express";
import path from "path";
import fs from "fs";
import { createExpressApp } from "./src/server/app";
import { ENV } from "./src/server/config/env";
import { closeDatabase } from "./src/server/db/sqlite";
import { runDatabaseSeed } from "./src/server/db/seed";
import { startPythonAIService } from "./src/server/services/pythonService";

const PORT = ENV.PORT ?? 3000;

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
  let viteServer: { close: () => Promise<void> } | null = null;

  if (ENV.NODE_ENV !== "production") {
    console.log("🚀 Starting server in DEVELOPMENT mode with Vite Middleware on port", PORT);
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    let finalDistPath = path.join(process.cwd(), "dist");
    if (!fs.existsSync(path.join(finalDistPath, "index.html")) && fs.existsSync(path.join(__dirname, "../dist/index.html"))) {
      finalDistPath = path.resolve(__dirname, "../dist");
    }

    console.log(`🚀 Starting server in PRODUCTION mode serving static assets from: ${finalDistPath}`);
    app.use((req, res, next) => {
      const lowerPath = req.path.toLowerCase();
      if (lowerPath.endsWith(".map") || lowerPath.endsWith(".cjs") || lowerPath.includes("server.cjs")) {
        return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Not found." } });
      }
      return next();
    });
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

  const bindHost = process.env.HOST || (ENV.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
  const server = app.listen(PORT, bindHost, () => {
    console.log(`✅ Recruiter AI Pro Server is actively running on http://localhost:${PORT} (bound to ${bindHost}:${PORT})`);
  });

  server.on("error", async (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`❌ Port ${PORT} is already in use. Stop the existing server on port ${PORT} or set PORT in .env.`);
    } else {
      console.error("❌ Server listen error:", err);
    }
    try {
      await viteServer?.close();
    } catch {
      // Ignore Vite close error on failed startup
    }
    closeDatabase();
    process.exit(1);
  });

  let isShuttingDown = false;
  const shutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n🛑 Received ${signal}. Shutting down Recruiter AI Pro Server cleanly...`);

    const forceExitTimer = setTimeout(() => {
      closeDatabase();
      process.exit(1);
    }, 5000);
    forceExitTimer.unref();

    server.close(async () => {
      try {
        await viteServer?.close();
      } catch {
        // Ignore Vite close error during shutdown
      }
      closeDatabase();
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((err) => {
  console.error("❌ Fatal server startup error:", err);
  closeDatabase();
  process.exit(1);
});
