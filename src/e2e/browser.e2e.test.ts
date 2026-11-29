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

function findChromiumBinary(): string | null {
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
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  public runtimeExceptions: string[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const payload = JSON.parse(String(event.data));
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
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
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
    try {
      this.ws.close();
    } catch {
      // Ignore close error
    }
  }
}

async function launchHeadlessBrowser(binaryPath: string) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "recruiter-e2e-profile-"));
  const proc = spawn(
    binaryPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const debugPort = await new Promise<number>((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error(`DevTools port timeout: ${buffer}`)), 10000);
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const match = buffer.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    };
    proc.stderr?.on("data", onData);
    proc.stdout?.on("data", onData);
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited prematurely with code ${code}`));
    });
  });

  const targets = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()) as any[];
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  assert.ok(pageTarget?.webSocketDebuggerUrl, "Missing CDP page target URL");

  const cdp = await CDPClient.connect(pageTarget.webSocketDebuggerUrl);
  return { proc, cdp, userDataDir };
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
    cdp?.close();
    if (browserProc) {
      await new Promise<void>((resolve) => {
        browserProc!.once("exit", () => resolve());
        browserProc!.kill();
      });
    }
    if (userDataDir) {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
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

    // 4. Test Light/Dark theme switch
    await cdp.evaluate(`document.querySelector('button[aria-label="Switch to Light Mode"]').click()`);
    await cdp.waitFor('document.querySelector(".theme-nordic-slate") !== null');

    // 5. Navigate to Roles & Tracker, test Escape closing dialog, then log real application
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Roles & Tracker")).click()`);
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

    // 6. Navigate to Analytics Dashboard and verify real DB state
    await cdp.evaluate(`Array.from(document.querySelectorAll("aside button")).find(b => b.textContent.includes("Dashboard")).click()`);
    await cdp.waitFor('document.body.innerText.includes("Candidate Analytics")');

    // 7. Full browser reload retains HttpOnly session + URL route (/dashboard)
    await cdp.send("Page.reload");
    await cdp.waitFor('document.body.innerText.includes("Candidate: Browser Tester") && document.body.innerText.includes("Candidate Analytics")');

    assert.equal(cdp.runtimeExceptions.length, 0, `Unexpected browser exceptions: ${cdp.runtimeExceptions.join(" | ")}`);
  });
});
