import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import express from "express";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.DATABASE_PATH = ":memory:";
process.env.JWT_SECRET = "e2e-jwt-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "e2e-refresh-secret-key-at-least-32-chars";
process.env.GEMINI_API_KEY = "";
process.env.INITIAL_SUPER_ADMIN_TOKEN = "E2E-Super-Admin-Token-2026!";

function findChromiumBinary(): string | null {
  const envBin = (process.env.CHROME_BIN || process.env.CHROMIUM_PATH || "").trim();
  if (envBin && fs.existsSync(envBin)) {
    return envBin;
  }
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
        ]
      : [
          "/usr/bin/google-chrome",
          "/usr/bin/google-chrome-stable",
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
        ];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

class CDPClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private closedError: Error | null = null;
  public runtimeExceptions: string[] = [];
  public consoleErrors: string[] = [];

  private rejectAllPending(err: Error): void {
    if (!this.closedError) {
      this.closedError = err;
    }
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
      entry.reject(err);
    }
  }

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("close", () => {
      this.rejectAllPending(new Error("CDP WebSocket closed unexpectedly"));
    });
    ws.addEventListener("error", () => {
      this.rejectAllPending(new Error("CDP WebSocket errored"));
    });
    ws.addEventListener("message", (event) => {
      const payload = JSON.parse(String(event.data));
      if (payload.method === "Runtime.consoleAPICalled" && payload.params?.type === "error") {
        const text = (payload.params?.args || []).map((a: any) => a.value ?? a.description ?? "").join(" ").trim();
        if (text) this.consoleErrors.push(text);
      }
      if (payload.method === "Runtime.exceptionThrown") {
        const desc =
          payload.params?.exceptionDetails?.exception?.description ||
          payload.params?.exceptionDetails?.text ||
          "Unknown runtime exception";
        this.runtimeExceptions.push(desc);
      }
      if (typeof payload.id === "number") {
        const entry = this.pending.get(payload.id);
        if (entry) {
          clearTimeout(entry.timer);
          this.pending.delete(payload.id);
          if (payload.error) {
            entry.reject(new Error(payload.error.message || "CDP command failed"));
          } else {
            entry.resolve(payload.result);
          }
        }
      }
    });
  }

  static async connect(wsUrl: string): Promise<CDPClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("CDP WebSocket connect timeout")), 8000);
      ws.addEventListener("open", () => {
        clearTimeout(timeout);
        resolve();
      });
      ws.addEventListener("error", () => {
        clearTimeout(timeout);
        reject(new Error("CDP WebSocket connection error"));
      });
    });
    const client = new CDPClient(ws);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    return client;
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    if (this.closedError) {
      return Promise.reject(this.closedError);
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`CDP command '${method}' timed out after 15000ms`));
        }
      }, 15000);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate<T = any>(expression: string): Promise<T> {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res?.result?.value as T;
  }

  async waitFor(predicateJs: string, timeoutMs = 10000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.evaluate<boolean>(`Boolean(${predicateJs})`);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error(`Timed out waiting for condition: ${predicateJs}`);
  }

  close(): void {
    this.rejectAllPending(new Error("CDP client closed"));
    try {
      this.ws.close();
    } catch {
      // Ignore close error
    }
  }
}

async function killBrowserProcess(proc: ChildProcess | null): Promise<void> {
  if (!proc) return;
  const terminateGroup = (signal: NodeJS.Signals) => {
    try {
      if (process.platform !== "win32" && proc.pid) {
        process.kill(-proc.pid, signal);
      }
    } catch {
      // Ignore process group signal errors
    }
    try {
      proc.kill(signal);
    } catch {
      // Ignore direct kill errors
    }
  };

  if (proc.exitCode === null && proc.signalCode === null) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(killTimer);
        clearTimeout(giveUpTimer);
        resolve();
      };
      const killTimer = setTimeout(() => terminateGroup("SIGKILL"), 1200);
      const giveUpTimer = setTimeout(done, 2500);
      killTimer.unref?.();
      giveUpTimer.unref?.();
      proc.once("exit", done);
      terminateGroup("SIGTERM");
    });
  }

  proc.stdout?.destroy();
  proc.stderr?.destroy();
  proc.unref();
}

async function waitForCdpPageTarget(debugPort: number, timeoutMs = 8000): Promise<{ webSocketDebuggerUrl: string }> {
  const start = Date.now();
  let lastErr = "No page targets returned yet";
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const targets = (await res.json()) as any[];
        const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl) || targets[0];
        if (pageTarget?.webSocketDebuggerUrl) {
          return pageTarget;
        }
        lastErr = `Targets count=${targets.length}`;
      } else {
        lastErr = `HTTP ${res.status}`;
      }
    } catch (err: any) {
      lastErr = err?.message || "Connection refused";
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for CDP page target on port ${debugPort}: ${lastErr}`);
}

async function launchHeadlessBrowserAttempt(binaryPath: string) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "recruiter-e2e-profile-"));
  const proc = spawn(
    binaryPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-crash-reporter",
      "--mute-audio",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    {
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32"
    }
  );

  try {
    const devToolsPortFile = path.join(userDataDir, "DevToolsActivePort");
    const debugPort = await new Promise<number>((resolve, reject) => {
      let buffer = "";
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        clearInterval(portFilePoller);
        proc.stderr?.off("data", onData);
        proc.stdout?.off("data", onData);
        proc.stderr?.resume();
        proc.stdout?.resume();
        proc.off("exit", onExit);
      };
      const finish = (port: number) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(port);
      };
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };
      const timer = setTimeout(() => {
        fail(new Error(`DevTools port timeout: ${buffer}`));
      }, 10000);
      const portFilePoller = setInterval(() => {
        if (!fs.existsSync(devToolsPortFile)) return;
        const firstLine = fs.readFileSync(devToolsPortFile, "utf8").split(/\r?\n/)[0]?.trim();
        const port = Number(firstLine);
        if (Number.isInteger(port) && port > 0) {
          finish(port);
        }
      }, 100);
      const onData = (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        const match = buffer.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
        if (match) {
          finish(Number(match[1]));
        }
      };
      const onExit = (code: number | null) => {
        // Windows Edge/Chrome launcher may exit 0 while handing off to a child browser process that writes DevToolsActivePort.
        if (code === 0) return;
        fail(new Error(`Browser exited prematurely with code ${code}: ${buffer.slice(-400)}`));
      };
      proc.stderr?.on("data", onData);
      proc.stdout?.on("data", onData);
      proc.once("exit", onExit);
    });

    const pageTarget = await waitForCdpPageTarget(debugPort);
    const cdp = await CDPClient.connect(pageTarget.webSocketDebuggerUrl);
    return { proc, cdp, userDataDir };
  } catch (err) {
    await killBrowserProcess(proc);
    fs.rmSync(userDataDir, { recursive: true, force: true });
    throw err;
  }
}

async function launchHeadlessBrowser(binaryPath: string) {
  try {
    return await launchHeadlessBrowserAttempt(binaryPath);
  } catch {
    return await launchHeadlessBrowserAttempt(binaryPath);
  }
}

describe("Real Chromium Browser E2E Suite (CDP + Live Express/SQLite)", () => {
  let server: http.Server;
  let baseUrl = "";
  let closeDatabase: (() => void) | null = null;
  let browserProc: ChildProcess | null = null;
  let cdp: CDPClient | null = null;
  let userDataDir = "";
  const browserBinary = findChromiumBinary();

  before(async () => {
    const [{ createExpressApp }, sqlite] = await Promise.all([
      import("../server/app"),
      import("../server/db/sqlite")
    ]);
    closeDatabase = sqlite.closeDatabase;

    const app = createExpressApp();
    const distDir = path.join(process.cwd(), "dist");
    if (fs.existsSync(path.join(distDir, "index.html"))) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => res.sendFile(path.join(distDir, "index.html")));
    } else {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
      app.use(vite.middlewares);
    }

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        assert.ok(addr && typeof addr === "object");
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (cdp) {
      await cdp.send("Browser.close").catch(() => {});
      cdp.close();
    }
    await killBrowserProcess(browserProc);
    if (userDataDir) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
      } catch {
        // Ignore transient Windows profile handle locks in temp directory cleanup
      }
    }
    if (server) {
      await new Promise<void>((resolve) => {
        const fallback = setTimeout(resolve, 2000);
        fallback.unref?.();
        server.closeAllConnections?.();
        server.close(() => {
          clearTimeout(fallback);
          resolve();
        });
      });
    }
    closeDatabase?.();
  });

  it("authenticates in real Chromium, persists Tracker CRM + dialog Escape a11y + theme + reload session", async (t) => {
    if (!browserBinary) {
      t.skip("No Chromium/Edge binary available in this environment");
      return;
    }

    const launched = await launchHeadlessBrowser(browserBinary);
    browserProc = launched.proc;
    cdp = launched.cdp;
    userDataDir = launched.userDataDir;

    // Seed verified user via real backend API first
    const email = "e2e-browser-" + Date.now() + "@example.com";
    const password = "StrongBrowserPass123!";
    const regRes = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Browser Tester",
        email,
        phoneNumber: "+1 555-777-8888",
        password,
        confirmPassword: password,
        agreeTerms: true
      })
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as any;
    const verifyUrl = new URL(regJson.verificationLink);
    await fetch(`${baseUrl}${verifyUrl.pathname}${verifyUrl.search}`, { redirect: "manual" });

    // 1. Navigate to real SPA in headless browser
    await cdp.send("Page.navigate", { url: `${baseUrl}/` });
    await cdp.waitFor('document.querySelector("#login-email") !== null');

    // 2. Fill login form via React input descriptors and click Sign in
    await cdp.evaluate(`(() => {
      const setVal = (sel, v) => {
        const el = document.querySelector(sel);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      setVal("#login-email", ${JSON.stringify(email)});
      setVal("#login-password", ${JSON.stringify(password)});
      const btn = Array.from(document.querySelectorAll("button[type='submit']")).find(b => b.textContent.includes("Sign in"));
      btn.click();
    })()`);

    // 3. Wait for authenticated workspace header
    await cdp.waitFor('document.body.innerText.includes("Candidate: Browser Tester")');

    // 4. Verify unified Neural Obsidian dark theme is active across workspace (no broken light toggle)
    await cdp.waitFor('document.querySelector(".theme-cosmic-dark") !== null');
    const lightToggleCount = await cdp.evaluate(`document.querySelectorAll('button[aria-label="Switch to Light Mode"]').length`);
    assert.equal(lightToggleCount, 0);

    // 5. Navigate to Roles & Applications, test Escape closing dialog, then log real application
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Roles & Applications")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Practice Role Templates & Application Tracker")');

    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Log Application")).click()`);
    await cdp.waitFor('document.querySelector("[role=dialog]") !== null');

    // Escape closes dialog
    await cdp.evaluate(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await cdp.waitFor('document.querySelector("[role=dialog]") === null');

    // Re-open dialog and submit real Datadog application
    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Log Application")).click()`);
    await cdp.waitFor('document.querySelector("[role=dialog]") !== null');
    await cdp.evaluate(`(() => {
      const setVal = (ph, v) => {
        const el = document.querySelector('input[placeholder="' + ph + '"]');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      setVal("e.g. Stripe", "Datadog");
      setVal("e.g. Senior Backend Engineer", "Systems Engineer");
      Array.from(document.querySelectorAll("button[type='submit']")).find(b => b.textContent.includes("Save to Tracker")).click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("Systems Engineer") && document.body.innerText.includes("Datadog")');

    // 6. Delete tracked Datadog application and verify removal persists across reload
    await cdp.evaluate(`document.querySelector('button[aria-label="Delete application for Systems Engineer"]').click()`);
    await cdp.waitFor('document.body.innerText.includes("No Applications Logged Yet")');

    // 7. Navigate through EVERY remaining workspace route to verify real rendering & zero runtime errors:
    // Overview -> Interview Studio -> RAG Knowledge Base (live SQLite fallback ingest/search/delete) -> Resume Intelligence -> Learning Hub -> Profile & Settings -> Performance Analytics
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.trim() === "Overview").click()`);
    await cdp.waitFor('document.body.innerText.includes("Your next interview, engineered for success.") && document.body.innerText.includes("No sessions yet")');
    const homeOverflow = await cdp.evaluate(`document.documentElement.scrollWidth > window.innerWidth`);
    assert.equal(homeOverflow, false, "Expected zero horizontal overflow on Home Dashboard");

    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Interview Studio")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Step 1 of")');

    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("RAG Knowledge Base")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Knowledge Base & Retrieval Index") && document.body.innerText.includes("SQLite Local")');

    // Exercise actual RAGKnowledgeHub React UI in Chromium against standalone SQLite RAG backend
    await cdp.evaluate(`(() => {
      const setNative = (el, v) => {
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const titleInput = document.querySelector('input[placeholder="Distributed consensus rubric"]');
      const forms = Array.from(document.querySelectorAll("form"));
      const textForm = forms.find(f => f.contains(titleInput));
      const area = textForm.querySelector("textarea");
      setNative(titleInput, "E2E Architecture Guide");
      setNative(area, "# Caching Strategy\\nUse Redis write-through caching with TTL jitter to avoid thundering herds.");
      textForm.querySelector('button[type="submit"]').click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("E2E Architecture Guide")');

    await cdp.evaluate(`(() => {
      const searchInput = document.querySelector('input[placeholder*="Search passages"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(searchInput, "Redis thundering herds TTL");
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Run semantic search"));
      btn.click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("Redis write-through caching")');

    await cdp.waitFor('document.querySelector(\'button[aria-label="Delete E2E Architecture Guide"]\') !== null');
    await cdp.evaluate(`document.querySelector('button[aria-label="Delete E2E Architecture Guide"]').click()`);
    await cdp.waitFor('Array.from(document.querySelectorAll("button")).some(b => b.textContent.trim() === "Confirm")');
    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Confirm").click()`);
    await cdp.waitFor('document.querySelector(\'button[aria-label="Delete E2E Architecture Guide"]\') === null');

    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Resume Intelligence")).click()`);
    await cdp.waitFor('document.querySelector("#scanner-jd-input") !== null');

    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Learning Hub")).click()`);
    await cdp.waitFor('document.body.innerText.includes("STAR")');

    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Profile & Settings")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Candidate Profile")');

    // Navigate to Performance Analytics and verify full browser reload retains HttpOnly session + /dashboard
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Performance Analytics")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Candidate Analytics")');

    // 8. Full browser reload retains HttpOnly session + URL route (/dashboard)
    await cdp.send("Page.reload");
    await cdp.waitFor('document.body.innerText.includes("Candidate: Browser Tester") && document.body.innerText.includes("Candidate Analytics")');

    // 9. Verify JSON 404 on unknown API route and /api/health metadata inside real browser session
    const apiCheck = await cdp.evaluate(`Promise.all([
      fetch("/api/health").then(r => r.json()),
      fetch("/api/does-not-exist-e2e").then(async r => ({ status: r.status, body: await r.json() }))
    ])`);
    assert.equal(apiCheck[0].checks.database, "ok");
    assert.equal(apiCheck[0].checks.smtpConfigured, false);
    assert.equal(apiCheck[1].status, 404);
    assert.equal(apiCheck[1].body.error.code, "NOT_FOUND");

    assert.equal(cdp.runtimeExceptions.length, 0, `Unexpected browser exceptions: ${cdp.runtimeExceptions.join(" | ")}`);
    assert.equal(cdp.consoleErrors.length, 0, `Unexpected browser console errors: ${cdp.consoleErrors.join(" | ")}`);
  });

  it("drives Boardroom Screen Share Whiteboard/Code Pad + STAR Worksheet insert -> FeedbackReport in Chromium (AI routes stubbed in page)", async (t) => {
    if (!browserBinary || !cdp) {
      t.skip("Chromium CDP session unavailable");
      return;
    }

    cdp.runtimeExceptions.length = 0;
    cdp.consoleErrors.length = 0;

    // Seed a real persisted STAR story into SQLite via browser CSRF-protected API before launching simulation
    const starCreated = await cdp.evaluate(`(async () => {
      const tokRes = await fetch("/api/csrf-token");
      const tokData = await tokRes.json();
      const headers = { "Content-Type": "application/json" };
      if (tokData?.csrfToken) headers["X-CSRF-Token"] = tokData.csrfToken;
      const res = await fetch("/api/star-stories", {
        method: "POST",
        headers,
        body: JSON.stringify({
          role: "Backend Engineer",
          company: "Stripe",
          title: "Ledger Idempotency Incident",
          situation: "Payment retries spiked during gateway brownout.",
          task: "Prevent duplicate ledger entries cleanly.",
          action: "Enforced DB unique idempotency keys.",
          result: "Zero double-charges across 120k retries."
        })
      });
      return res.status;
    })()`);
    assert.equal(starCreated, 201);

    await cdp.send("Page.reload");
    await cdp.waitFor('document.body.innerText.includes("Candidate: Browser Tester")');

    // Intercept ONLY AI endpoints in window.fetch so offline test can enter Boardroom & grade answers deterministically
    await cdp.evaluate(`(() => {
      const origFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.endsWith("/api/analyze-jd") || url.endsWith("/api/interviews/analyze-jd")) {
          return new Response(JSON.stringify({
            difficulty: "Senior",
            skills: ["Distributed Systems", "Idempotency"],
            companyTrends: "Reliability and strict ledger guarantees.",
            questions: [
              {
                id: 1,
                text: "Design an idempotent ledger API for high-retry traffic.",
                type: "technical",
                expectedFocus: "Idempotency keys, transactional storage, retry backoff"
              },
              {
                id: 2,
                text: "Describe resolving a production reliability outage.",
                type: "behavioral",
                expectedFocus: "Ownership, root-cause fix, measurable outcome"
              }
            ]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.endsWith("/api/evaluate-interview") || url.endsWith("/api/interviews/evaluate")) {
          const payload = init?.body ? JSON.parse(String(init.body)) : {};
          const firstAnswer = payload?.qaPairs?.[0]?.answerText || "";
          return new Response(JSON.stringify({
            overallRating: "Strong Hire",
            score: firstAnswer.includes("Shard Router") && firstAnswer.includes("export function ledgerWrite") ? 94 : 60,
            overallFeedback: "Evaluated attached whiteboard, code pad, and STAR story cleanly.",
            strengths: ["Provided interactive whiteboard & code artifact"],
            improvements: ["Continue quantifying SLA headroom"],
            questionBreakdown: [
              { questionText: "Design an idempotent ledger API for high-retry traffic.", critique: "Strong architecture + code.", modelAnswer: "Idempotent unique constraint.", score: 94 },
              { questionText: "Describe resolving a production reliability outage.", critique: "Solid STAR narrative.", modelAnswer: "Post-mortem with guardrails.", score: 94 }
            ]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return origFetch(input, init);
      };
    })()`);

    // Launch simulation from Roles & Applications preset -> enters live ActiveInterview Boardroom
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Roles & Applications")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Practice Mock")');
    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Practice Mock")).click()`);
    await cdp.waitFor('document.querySelector("#active-interview-boardroom") !== null');
    await cdp.waitFor('document.body.innerText.includes("Design an idempotent ledger API")');

    // Open interactive PresentationModal: verify Prompt & Rubric (no 250k RPS static copy), Whiteboard add+attach, Code Pad edit+attach
    await cdp.evaluate(`document.querySelector("#dock-btn-presentation").click()`);
    await cdp.waitFor('document.querySelector("#modal-boardroom-presentation") !== null');
    const modalCheck = await cdp.evaluate(`(() => {
      const txt = document.querySelector("#modal-boardroom-presentation").innerText;
      return { hasPrompt: txt.includes("Design an idempotent ledger API"), hasStaticMock: txt.includes("250,000 requests per second") };
    })()`);
    assert.equal(modalCheck.hasPrompt, true);
    assert.equal(modalCheck.hasStaticMock, false);

    // Switch to Whiteboard tab -> add node "Shard Router" -> Attach Diagram to Answer
    await cdp.evaluate(`(() => {
      const modal = document.querySelector("#modal-boardroom-presentation");
      Array.from(modal.querySelectorAll("button")).find(b => b.textContent.includes("Whiteboard")).click();
    })()`);
    await cdp.waitFor('document.querySelector(\'input[aria-label="Component label"]\') !== null');
    await cdp.evaluate(`(() => {
      const input = document.querySelector('input[aria-label="Component label"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Shard Router");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const modal = document.querySelector("#modal-boardroom-presentation");
      Array.from(modal.querySelectorAll("button")).find(b => b.textContent.includes("Add Node")).click();
    })()`);
    await cdp.waitFor('document.querySelector("#modal-boardroom-presentation").innerText.includes("Shard Router")');
    await cdp.evaluate(`Array.from(document.querySelectorAll("#modal-boardroom-presentation button")).find(b => b.textContent.includes("Attach Diagram to Answer")).click()`);

    // Switch to Code Pad tab -> edit snippet -> Attach Code to Answer -> Escape closes modal
    await cdp.evaluate(`Array.from(document.querySelectorAll("#modal-boardroom-presentation button")).find(b => b.textContent.includes("Code Pad")).click()`);
    await cdp.waitFor('document.querySelector(\'textarea[aria-label="Interview code scratchpad"]\') !== null');
    await cdp.evaluate(`(() => {
      const area = document.querySelector('textarea[aria-label="Interview code scratchpad"]');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(area, "export function ledgerWrite() { return true; }");
      area.dispatchEvent(new Event("input", { bubbles: true }));
      Array.from(document.querySelectorAll("#modal-boardroom-presentation button")).find(b => b.textContent.includes("Attach Code to Answer")).click();
    })()`);
    await cdp.evaluate(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await cdp.waitFor('document.querySelector("#modal-boardroom-presentation") === null');

    // Submit Question 1 with attached Whiteboard + Code artifacts
    await cdp.waitFor('document.querySelector("#candidate-answer-textarea").value.includes("Shard Router") && document.querySelector("#candidate-answer-textarea").value.includes("ledgerWrite")');
    await cdp.evaluate(`document.querySelector("#btn-submit-boardroom-answer").click()`);

    // Question 2 (Behavioral): open Coach -> switch to Worksheet drawer -> Insert real persisted SQLite STAR story -> Finish & verify FeedbackReport
    await cdp.waitFor('document.body.innerText.includes("Describe resolving a production reliability outage")');
    await cdp.evaluate(`document.querySelector("#dock-btn-ai-coach").click()`);
    await cdp.waitFor('document.querySelector("#drawer-tab-answer") !== null');
    await cdp.evaluate(`document.querySelector("#drawer-tab-answer").click()`);
    await cdp.waitFor('document.body.innerText.includes("Ledger Idempotency Incident")');
    await cdp.evaluate(`Array.from(document.querySelectorAll("#boardroom-multitab-drawer button")).find(b => b.textContent.includes("Insert STAR")).click()`);
    await cdp.waitFor('document.querySelector("#candidate-answer-textarea").value.includes("Zero double-charges across 120k retries")');
    await cdp.evaluate(`document.querySelector("#btn-submit-boardroom-answer").click()`);

    await cdp.waitFor('document.body.innerText.includes("Strong Hire") && document.body.innerText.includes("Evaluated attached whiteboard")');
    const scoreVisible = await cdp.evaluate(`document.body.innerText.includes("94%")`);
    assert.equal(scoreVisible, true);

    assert.equal(cdp.runtimeExceptions.length, 0, `Unexpected browser exceptions: ${cdp.runtimeExceptions.join(" | ")}`);
    assert.equal(cdp.consoleErrors.length, 0, `Unexpected browser console errors: ${cdp.consoleErrors.join(" | ")}`);
  });

  it("drives real DOCX upload, TipTap Word-like Document Editor, accept/reject/save, diff, reanalyze, and same-format export in real Chromium", async (t) => {
    if (!browserBinary || !cdp) {
      t.skip("Chromium CDP session unavailable");
      return;
    }

    cdp.runtimeExceptions.length = 0;
    cdp.consoleErrors.length = 0;

    const JSZip = (await import("jszip")).default;
    const { setGeminiClientForTesting } = await import("../server/services/gemini.service");

    // Build a real formatted OOXML DOCX in memory
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    );
    zip.file(
      "_rels/.rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    );
    zip.file(
      "word/document.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Jordan Browser</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>Work History</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>Built Go APIs for payment settlement.</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>Maintained legacy cron scripts.</w:t></w:r></w:p>' +
        '<w:p><w:r><w:t>Core Competencies: Go, PostgreSQL, Docker</w:t></w:r></w:p>' +
        "</w:body></w:document>"
    );
    const docxBase64 = (await zip.generateAsync({ type: "nodebuffer" })).toString("base64");

    setGeminiClientForTesting({
      models: {
        generateContent: async (args: any) => {
          const txt = String(args?.contents || "");
          const isReanalyzed = txt.includes("Architected Go") && txt.includes("Kubernetes");
          return {
            text: JSON.stringify({
              atsScore: isReanalyzed ? 91 : 75,
              atsMatch: isReanalyzed ? 90 : 72,
              targetRole: "Backend Engineer",
              summary: isReanalyzed
                ? "Verified revised Go + Kubernetes metrics."
                : "Solid Go foundation; quantify latency SLA.",
              optimizedResumeText: "Optimized summary draft",
              grammarIssues: isReanalyzed
                ? []
                : [
                    {
                      id: "e2e-g1",
                      category: "Impact",
                      current: "Built Go APIs for payment settlement.",
                      suggested: "Architected Go & Kubernetes APIs cutting payment settlement P99 latency by 35%.",
                      reason: "Quantify latency impact."
                    }
                  ],
              sections: {
                skills: {
                  score: isReanalyzed ? 92 : 72,
                  found: isReanalyzed ? ["Go", "PostgreSQL", "Docker", "Kubernetes"] : ["Go", "PostgreSQL", "Docker"],
                  missing: isReanalyzed ? [] : ["Kubernetes"]
                },
                experience: { score: isReanalyzed ? 91 : 75, feedback: "Experience checked" },
                education: { score: 85, feedback: "BS CS" },
                projects: { score: 80, feedback: "Strong" },
                formatting: { score: 86, feedback: "Clean OOXML" }
              },
              suggestions: isReanalyzed
                ? []
                : [
                    {
                      id: "e2e-r2",
                      title: "Cron script phrasing",
                      short: "Exclude if not applicable",
                      before: "Maintained legacy cron scripts.",
                      after: "SHOULD_NEVER_EXPORT_IF_REJECTED",
                      points: 4
                    }
                  ]
            })
          };
        }
      }
    } as any);

    try {
      await cdp.send("Page.navigate", { url: `${baseUrl}/resume` });
      await cdp.waitFor('document.querySelector("#enterprise-resume-input") !== null');

      // Upload genuine OOXML .docx binary via File + DataTransfer into input[type=file]
      await cdp.evaluate(`(() => {
        const b64 = ${JSON.stringify(docxBase64)};
        const raw = atob(b64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const file = new File([bytes], "jordan_browser.docx", {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        });
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.querySelector("#enterprise-resume-input");
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      })()`);

      await cdp.waitFor('document.querySelector(\'[data-testid="measured-ats-score"]\') !== null', 15000);
      const baselineScore = await cdp.evaluate(`document.querySelector('[data-testid="measured-ats-score"]').textContent`);
      assert.ok(Number(baselineScore) > 0 && Number(baselineScore) < 88);

      // Open Word-like TipTap Document Editor
      await cdp.evaluate(
        `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Document Editor")).click()`
      );
      await cdp.waitFor('document.querySelector(\'[data-testid="resume-document-editor-surface"]\') !== null');

      // Reject 'Cron script phrasing' card & accept 'Built Go APIs for payment settlement.' card
      await cdp.evaluate(`(() => {
        const cards = Array.from(document.querySelectorAll("div")).reverse();
        const cronCard = cards.find(c => c.innerText && c.innerText.includes("Cron script phrasing") && Array.from(c.querySelectorAll("button")).some(b => b.textContent.trim() === "Reject"));
        const rejectBtn = cronCard && Array.from(cronCard.querySelectorAll("button")).find(b => b.textContent.trim() === "Reject");
        if (rejectBtn) rejectBtn.click();
      })()`);
      await cdp.evaluate(`(() => {
        const cards = Array.from(document.querySelectorAll("div")).reverse();
        const goCard = cards.find(c => c.innerText && c.innerText.includes("Built Go APIs for payment settlement.") && Array.from(c.querySelectorAll("button")).some(b => b.textContent.trim() === "Accept"));
        const acceptBtn = goCard && Array.from(goCard.querySelectorAll("button")).find(b => b.textContent.trim() === "Accept");
        if (acceptBtn) acceptBtn.click();
      })()`);

      await cdp.waitFor('document.querySelector(\'[data-testid="resume-document-editor-surface"]\').innerText.includes("Architected Go & Kubernetes")');

      // Toggle Page Preview & Save Draft
      await cdp.evaluate(
        `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Page Preview")).click()`
      );
      await cdp.waitFor('document.body.innerText.includes("Page Preview On")');
      await cdp.evaluate(
        `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Save Draft")).click()`
      );
      await cdp.waitFor('document.body.innerText.includes("Saved ")');

      // Check Before vs After read-only diff
      await cdp.evaluate(
        `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Before vs After")).click()`
      );
      await cdp.waitFor('document.body.innerText.includes("Read-only Diff View") && document.body.innerText.includes("Rejected Suggestions — Excluded from Export")');

      // Re-analyze real saved edited document via backend /reanalyze
      await cdp.evaluate(
        `Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Rescan Revised Text")).click()`
      );
      await cdp.waitFor(
        `Number(document.querySelector('[data-testid="measured-ats-score"]').textContent) > ${Number(baselineScore)}`,
        15000
      );

      // Verify binary export download response in browser session for both edited DOCX & original DOCX & PDF
      const exportResult = await cdp.evaluate(`(async () => {
        const listRes = await fetch("/api/resumes", { credentials: "include" });
        const listJson = await listRes.json();
        const resumeId = listJson.resumes[0].id;
        const editedRes = await fetch("/api/resumes/" + encodeURIComponent(resumeId) + "/export?variant=edited&format=same", { credentials: "include" });
        const origRes = await fetch("/api/resumes/" + encodeURIComponent(resumeId) + "/export?variant=original", { credentials: "include" });
        const pdfRes = await fetch("/api/resumes/" + encodeURIComponent(resumeId) + "/export?variant=edited&format=pdf", { credentials: "include" });
        return {
          editedStatus: editedRes.status,
          editedType: editedRes.headers.get("content-type"),
          editedSize: (await editedRes.arrayBuffer()).byteLength,
          origStatus: origRes.status,
          origSize: (await origRes.arrayBuffer()).byteLength,
          pdfStatus: pdfRes.status,
          pdfType: pdfRes.headers.get("content-type"),
          pdfSize: (await pdfRes.arrayBuffer()).byteLength
        };
      })()`);

      assert.equal(exportResult.editedStatus, 200);
      assert.equal(
        exportResult.editedType,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      assert.ok(exportResult.editedSize > 1000);
      assert.equal(exportResult.origStatus, 200);
      assert.ok(exportResult.origSize > 1000);
      assert.equal(exportResult.pdfStatus, 200);
      assert.equal(exportResult.pdfType, "application/pdf");
      assert.ok(exportResult.pdfSize > 500);

      assert.equal(cdp.runtimeExceptions.length, 0, `Unexpected browser exceptions: ${cdp.runtimeExceptions.join(" | ")}`);
      assert.equal(cdp.consoleErrors.length, 0, `Unexpected browser console errors: ${cdp.consoleErrors.join(" | ")}`);
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("authenticates as super_admin and completes User, Audit, AI Model, and RAG Retrieval admin workflows in Chromium", async (t) => {
    if (!browserBinary || !cdp) {
      t.skip("Chromium CDP session unavailable");
      return;
    }

    cdp.runtimeExceptions.length = 0;
    cdp.consoleErrors.length = 0;

    // 1. Clear browser cookies/storage & seed super_admin + candidate
    await cdp.send("Network.enable");
    await cdp.send("Network.clearBrowserCookies");
    await cdp.evaluate(`localStorage.clear(); sessionStorage.clear();`);

    const adminEmail = "e2e-super-" + Date.now() + "@example.com";
    const adminPassword = "SuperE2EPass!2026";
    const bootRes = await fetch(`${baseUrl}/api/bootstrap/super-admin`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        bootstrapToken: process.env.INITIAL_SUPER_ADMIN_TOKEN!,
        fullName: "E2E Super Admin",
        email: adminEmail,
        phoneNumber: "+1 555-888-0001",
        password: adminPassword,
        confirmPassword: adminPassword
      })
    });
    assert.equal(bootRes.status, 201);

    const candEmail = "e2e-cand-" + Date.now() + "@example.com";
    const regCand = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Target E2E Candidate",
        email: candEmail,
        phoneNumber: "+1 555-888-0002",
        password: "CandE2EPass!2026",
        confirmPassword: "CandE2EPass!2026",
        agreeTerms: true
      })
    });
    assert.equal(regCand.status, 201);
    const candJson = (await regCand.json()) as any;
    const candVerify = new URL(candJson.verificationLink);
    await fetch(`${baseUrl}${candVerify.pathname}${candVerify.search}`, { redirect: "manual" });

    // 2. Sign in as Super Admin via real UI
    await cdp.send("Page.navigate", { url: `${baseUrl}/` });
    await cdp.waitFor('document.querySelector("#login-email") !== null');
    await cdp.evaluate(`(() => {
      const setVal = (sel, v) => {
        const el = document.querySelector(sel);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      setVal("#login-email", ${JSON.stringify(adminEmail)});
      setVal("#login-password", ${JSON.stringify(adminPassword)});
      const btn = Array.from(document.querySelectorAll("button[type='submit']")).find(b => b.textContent.includes("Sign in"));
      btn.click();
    })()`);

    await cdp.waitFor('document.body.innerText.includes("Total Users") && document.body.innerText.includes("SQLite:")', 12000);

    // 3. User Management: search candidate, inspect Details modal, Suspend & Reactivate
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.trim() === "User Management").click()`);
    await cdp.waitFor('document.querySelector(\'input[placeholder*="Search name or email"]\') !== null');
    await cdp.evaluate(`(() => {
      const el = document.querySelector('input[placeholder*="Search name or email"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(el, ${JSON.stringify(candEmail)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await cdp.waitFor(`document.body.innerText.includes(${JSON.stringify(candEmail)})`, 8000);

    await cdp.evaluate(`document.querySelector(${JSON.stringify('button[aria-label="View details for ' + candEmail + '"]')}).click()`);
    await cdp.waitFor('document.body.innerText.includes("Private resume text and interview transcripts are withheld")');
    await cdp.evaluate(`document.querySelector('button[aria-label="Close user details"]').click()`);

    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Suspend").click()`);
    await cdp.waitFor('document.querySelector(\'textarea\') !== null');
    await cdp.evaluate(`(() => {
      const ta = document.querySelector("textarea");
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(ta, "E2E temporary suspension check");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
      Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Suspend Account")).click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("blocked")', 8000);

    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Activate").click()`);
    await cdp.waitFor('document.querySelector(\'textarea\') !== null');
    await cdp.evaluate(`(() => {
      const ta = document.querySelector("textarea");
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(ta, "E2E reactivation completed");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
      Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Activate Account")).click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("updated to active.")', 8000);

    // 4. Audit Logs verification
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.trim() === "Audit Logs").click()`);
    await cdp.waitFor('document.body.innerText.includes("ADMIN_USER_ACTIVATED") && document.body.innerText.includes("ADMIN_USER_SUSPENDED")', 8000);

    // 5. AI Management: update allowlisted model & save
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.trim() === "AI Management").click()`);
    await cdp.waitFor('document.querySelector("#ai-default-model") !== null');
    await cdp.evaluate(`(() => {
      const sel = document.querySelector("#ai-default-model");
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      setter.call(sel, "gemini-4-hydrogen");
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await cdp.waitFor('document.querySelector("#ai-default-model").value === "gemini-4-hydrogen"');
    await cdp.evaluate(`Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Save AI Configuration").click()`);
    await cdp.waitFor('document.querySelector("textarea") !== null');
    await cdp.evaluate(`(() => {
      const ta = document.querySelector("textarea");
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(ta, "Switch default model for E2E reasoning quality");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
      Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Save AI Config").click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("AI operational settings updated")', 8000);

    // 6. RAG Management: ingest global doc + run retrieval diagnostic
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.trim() === "RAG Management").click()`);
    await cdp.waitFor('document.querySelector(\'input[placeholder*="Document title"]\') !== null');
    await cdp.evaluate(`(() => {
      const titleInput = document.querySelector('input[placeholder*="Document title"]');
      const titleSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      titleSetter.call(titleInput, "E2E Architecture Spec");
      titleInput.dispatchEvent(new Event("input", { bubbles: true }));

      const bodyInput = document.querySelector('textarea[placeholder*="authoritative technical interview guidance"]');
      const bodySetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      bodySetter.call(bodyInput, "Idempotent queue workers ensure safe retries across Cloud Run instances.");
      bodyInput.dispatchEvent(new Event("input", { bubbles: true }));

      Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Index Global Document")).click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("E2E Architecture Spec")', 8000);

    await cdp.evaluate(`(() => {
      const qInput = document.querySelector('input[placeholder*="Enter test query"]');
      const qSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      qSetter.call(qInput, "idempotent queue workers");
      qInput.dispatchEvent(new Event("input", { bubbles: true }));
      Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Test Retrieval").click();
    })()`);
    await cdp.waitFor('document.body.innerText.includes("sqlite-lexical-fallback") && document.body.innerText.includes("E2E Architecture Spec")', 8000);

    assert.equal(cdp.runtimeExceptions.length, 0, `Unexpected browser exceptions: ${cdp.runtimeExceptions.join(" | ")}`);
    assert.equal(cdp.consoleErrors.length, 0, `Unexpected browser console errors: ${cdp.consoleErrors.join(" | ")}`);
  });
});
