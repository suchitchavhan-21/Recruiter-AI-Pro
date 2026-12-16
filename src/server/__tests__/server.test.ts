import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";

// Configure isolated in-memory SQLite and test secrets BEFORE importing app modules
process.env.NODE_ENV = "test";
process.env.DATABASE_PATH = ":memory:";
process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars";
process.env.INITIAL_SUPER_ADMIN_TOKEN = "Test-Bootstrap-SuperAdmin-Token-2026!";
process.env.GEMINI_API_KEY = "";
process.env.AI_DAILY_USER_LIMIT = "4";
process.env.RATE_LIMIT_MAX_AUTH = "200";
process.env.RATE_LIMIT_MAX_GENERAL = "2000";

import type * as sqliteMod from "../db/sqlite";
import type * as repoMod from "../db/repository";

let server: http.Server;
let baseUrl: string;
let closeDatabase: typeof sqliteMod.closeDatabase;
let getDatabase: typeof sqliteMod.getDatabase;
let insertUser: typeof repoMod.insertUser;
let findUserByEmail: typeof repoMod.findUserByEmail;
let findUserByVerificationToken: typeof repoMod.findUserByVerificationToken;
let updateUserById: typeof repoMod.updateUserById;
let deleteUserById: typeof repoMod.deleteUserById;
let insertSession: typeof repoMod.insertSession;
let listActiveSessionsByUserId: typeof repoMod.listActiveSessionsByUserId;
let insertResume: typeof repoMod.insertResume;
let listResumesByUserId: typeof repoMod.listResumesByUserId;
let updateResumeForUser: typeof repoMod.updateResumeForUser;
let insertInterview: typeof repoMod.insertInterview;
let listAuditLogs: typeof repoMod.listAuditLogs;
let insertAIUsageLog: typeof repoMod.insertAIUsageLog;
let generateUUID: typeof repoMod.generateUUID;
let hashToken: typeof repoMod.hashToken;

function extractCookies(res: Response): Record<string, string> {
  const setCookieHeaders =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];
  const jar: Record<string, string> = {};
  for (const raw of setCookieHeaders) {
    const [pair] = raw.split(";");
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      jar[pair.slice(0, eqIdx).trim()] = decodeURIComponent(pair.slice(eqIdx + 1).trim());
    }
  }
  return jar;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("; ");
}

async function registerAndVerifyUser(email: string, phone: string, password = "StrongPass123!") {
  const regRes = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Test Candidate",
      email,
      phoneNumber: phone,
      password,
      confirmPassword: password,
      agreeTerms: true
    })
  });
  assert.equal(regRes.status, 201);
  const regBody = (await regRes.json()) as any;
  const verifyUrl = new URL(regBody.verificationLink);
  const token = verifyUrl.searchParams.get("token")!;
  assert.ok(token);

  const verifyRes = await fetch(`${baseUrl}/api/verify-email?token=${encodeURIComponent(token)}`, {
    redirect: "manual"
  });
  assert.equal(verifyRes.status, 302);

  const loginRes = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  assert.equal(loginRes.status, 200);
  const cookies = extractCookies(loginRes);
  const loginBody = (await loginRes.json()) as any;
  return {
    user: loginBody.user,
    accessToken: loginBody.accessToken as string,
    refreshToken: loginBody.refreshToken as string,
    csrfToken: (cookies.csrf_token || loginBody.csrfToken) as string,
    cookies
  };
}

describe("Recruiter AI Pro — SQLite, Security, CSRF & API Integration", () => {
  before(async () => {
    const [{ createExpressApp }, sqlite, repo] = await Promise.all([
      import("../app"),
      import("../db/sqlite"),
      import("../db/repository")
    ]);
    closeDatabase = sqlite.closeDatabase;
    getDatabase = sqlite.getDatabase;
    insertUser = repo.insertUser;
    findUserByEmail = repo.findUserByEmail;
    findUserByVerificationToken = repo.findUserByVerificationToken;
    updateUserById = repo.updateUserById;
    deleteUserById = repo.deleteUserById;
    insertSession = repo.insertSession;
    listActiveSessionsByUserId = repo.listActiveSessionsByUserId;
    insertResume = repo.insertResume;
    listResumesByUserId = repo.listResumesByUserId;
    updateResumeForUser = repo.updateResumeForUser;
    insertInterview = repo.insertInterview;
    listAuditLogs = repo.listAuditLogs;
    insertAIUsageLog = repo.insertAIUsageLog;
    generateUUID = repo.generateUUID;
    hashToken = repo.hashToken;

    const app = createExpressApp();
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
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    closeDatabase();
  });

  it("enforces relational SQLite operations, NULL token clearing, and cascade deletes", async () => {
    const userId = generateUUID();
    const now = new Date().toISOString();
    const passHash = await bcrypt.hash("Pass12345!", 10);

    await insertUser({
      id: userId,
      fullName: "SQLite Tester",
      email: "SQLite.Tester@Example.com",
      phoneNumber: "+1 555-100-0001",
      passwordHash: passHash,
      profilePhoto: "",
      role: "candidate",
      provider: "local",
      emailVerified: false,
      verificationToken: "verify-tok-123",
      accountStatus: "active",
      createdAt: now,
      updatedAt: now
    });

    // Case-insensitive lookup
    const found = await findUserByEmail("sqlite.tester@example.com");
    assert.ok(found);
    assert.equal(found.id, userId);

    // Clearing verificationToken to undefined must set SQL NULL
    await updateUserById(userId, { emailVerified: true, verificationToken: undefined });
    const afterClear = await findUserByVerificationToken("verify-tok-123");
    assert.equal(afterClear, null);

    // Insert session and resume linked to user
    await insertSession({
      id: generateUUID(),
      userId,
      device: "Desktop",
      browser: "Chrome",
      operatingSystem: "Windows",
      ipAddress: "127.0.0.1",
      country: "US",
      loginTime: now,
      refreshTokenHash: hashToken("refresh-xyz"),
      isActive: true,
      expiresAt: new Date(Date.now() + 60_000).toISOString()
    });

    const resumeId = generateUUID();
    await insertResume({
      id: resumeId,
      userId,
      resumeName: "cv.pdf",
      fileSize: 1024,
      fileMimeType: "application/pdf",
      atsScore: 78,
      createdAt: now,
      updatedAt: now
    });

    assert.equal((await listActiveSessionsByUserId(userId)).length, 1);
    assert.equal((await listResumesByUserId(userId)).length, 1);

    // Cross-user update must be rejected
    const crossUpdate = await updateResumeForUser(resumeId, "other-user-id", { atsScore: 99 });
    assert.equal(crossUpdate, null);

    // Delete user must cascade to sessions and resumes
    const deleted = await deleteUserById(userId);
    assert.equal(deleted, true);
    assert.equal((await listActiveSessionsByUserId(userId)).length, 0);
    assert.equal((await listResumesByUserId(userId)).length, 0);
  });

  it("emits CSP and hardened security headers on API responses", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(res.headers.get("x-xss-protection"), "0");
    const csp = res.headers.get("content-security-policy") || "";
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /object-src 'none'/);
    const body = (await res.json()) as any;
    assert.equal(body.status, "ok");
    assert.equal(body.checks?.database, "ok");
    assert.equal(typeof body.checks?.geminiConfigured, "boolean");
  });

  it("enforces double-submit CSRF protection for cookie sessions while allowing pure Bearer clients", async () => {
    const session = await registerAndVerifyUser("csrf-user@example.com", "+1 555-200-0001");
    assert.ok(session.cookies.access_token);
    assert.ok(session.cookies.csrf_token);

    // 1. Cookie auth WITHOUT X-CSRF-Token must fail with 403
    const noCsrfRes = await fetch(`${baseUrl}/api/star-stories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(session.cookies)
      },
      body: JSON.stringify({
        role: "Backend Engineer",
        company: "Acme",
        situation: "High latency",
        task: "Reduce p99",
        action: "Added index",
        result: "Latency dropped",
        expertStory: "Structured STAR story"
      })
    });
    assert.equal(noCsrfRes.status, 403);
    const noCsrfData = (await noCsrfRes.json()) as any;
    assert.equal(noCsrfData.error.code, "CSRF_TOKEN_INVALID");

    // 2. Cookie auth WITH mismatched X-CSRF-Token must fail with 403
    const badCsrfRes = await fetch(`${baseUrl}/api/star-stories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(session.cookies),
        "X-CSRF-Token": "wrong-token"
      },
      body: JSON.stringify({
        role: "Backend Engineer",
        company: "Acme",
        situation: "High latency",
        task: "Reduce p99",
        action: "Added index",
        result: "Latency dropped",
        expertStory: "Structured STAR story"
      })
    });
    assert.equal(badCsrfRes.status, 403);

    // 3. Cookie auth WITH matching X-CSRF-Token succeeds
    const validCsrfRes = await fetch(`${baseUrl}/api/star-stories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(session.cookies),
        "X-CSRF-Token": session.csrfToken
      },
      body: JSON.stringify({
        role: "Backend Engineer",
        company: "Acme",
        situation: "High latency",
        task: "Reduce p99",
        action: "Added index",
        result: "Latency dropped",
        expertStory: "Structured STAR story"
      })
    });
    assert.equal(validCsrfRes.status, 201);

    // 4. Pure Bearer-token API call without cookies succeeds
    const bearerRes = await fetch(`${baseUrl}/api/star-stories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`
      },
      body: JSON.stringify({
        role: "Staff Engineer",
        company: "Beta",
        situation: "Queue backlog",
        task: "Stabilize workers",
        action: "Added backpressure",
        result: "Zero drops",
        expertStory: "Structured STAR story 2"
      })
    });
    assert.equal(bearerRes.status, 201);
  });

  it("blocks passcode self-promotion, enforces single-use bootstrap, and logs admin audit trails", async () => {
    const candidate = await registerAndVerifyUser("admin-test@example.com", "+1 555-300-0001");
    const target = await registerAndVerifyUser("target-user@example.com", "+1 555-300-0002");

    // 1. Old passcode self-promotion route must fail closed (404/403) and candidates stay candidate
    const legacyPasscodeRes = await fetch(`${baseUrl}/api/admin/passcode`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ passcode: "anything" })
    });
    assert.ok(legacyPasscodeRes.status === 403 || legacyPasscodeRes.status === 404);

    // 2. Spoofed role/adminKey in registration never grants admin privileges
    const spoofReg = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Spoof Attempt",
        email: "spoof-reg@example.com",
        phoneNumber: "+1 555-300-0099",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
        agreeTerms: true,
        role: "super_admin",
        adminKey: process.env.INITIAL_SUPER_ADMIN_TOKEN
      })
    });
    assert.equal(spoofReg.status, 201);
    assert.equal(((await spoofReg.json()) as any).user.role, "candidate");

    // 3. Controlled initial Super Admin bootstrap requires setup token and permanently disables itself after 1st use
    const badBootstrap = await fetch(`${baseUrl}/api/bootstrap/super-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bootstrapToken: "wrong-bootstrap-token-value",
        fullName: "Root Admin",
        email: "root-superadmin@example.com",
        password: "SuperStrongPassword!2026",
        confirmPassword: "SuperStrongPassword!2026"
      })
    });
    assert.equal(badBootstrap.status, 403);

    const goodBootstrap = await fetch(`${baseUrl}/api/bootstrap/super-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bootstrapToken: process.env.INITIAL_SUPER_ADMIN_TOKEN,
        fullName: "Root Super Admin",
        email: "root-superadmin@example.com",
        password: "SuperStrongPassword!2026",
        confirmPassword: "SuperStrongPassword!2026"
      })
    });
    assert.equal(goodBootstrap.status, 201);

    // Second bootstrap attempt is permanently rejected
    const secondBootstrap = await fetch(`${baseUrl}/api/bootstrap/super-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bootstrapToken: process.env.INITIAL_SUPER_ADMIN_TOKEN,
        fullName: "Second Super Admin",
        email: "second-superadmin@example.com",
        password: "SuperStrongPassword!2026",
        confirmPassword: "SuperStrongPassword!2026"
      })
    });
    assert.equal(secondBootstrap.status, 403);

    const rootLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "root-superadmin@example.com",
        password: "SuperStrongPassword!2026"
      })
    });
    assert.equal(rootLogin.status, 200);
    const rootToken = ((await rootLogin.json()) as any).accessToken as string;

    const logs = await listAuditLogs();
    assert.ok(logs.some((l) => l.action === "SUPER_ADMIN_BOOTSTRAP_FAILED"));
    assert.ok(logs.some((l) => l.action === "SUPER_ADMIN_BOOTSTRAPPED"));

    // Status toggle validates enum, revokes sessions, and omits passwordHash
    const badStatusRes = await fetch(`${baseUrl}/api/admin/users/${target.user.id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${rootToken}`
      },
      body: JSON.stringify({ status: "superuser" })
    });
    assert.equal(badStatusRes.status, 400);

    const goodStatusRes = await fetch(`${baseUrl}/api/admin/users/${target.user.id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${rootToken}`
      },
      body: JSON.stringify({ status: "inactive", reason: "Policy review" })
    });
    assert.equal(goodStatusRes.status, 200);
    const statusBody = (await goodStatusRes.json()) as any;
    assert.equal(statusBody.user.accountStatus, "inactive");
    assert.equal(statusBody.user.passwordHash, undefined);

    // Admin DB reset is denied by default (403 ADMIN_RESET_DISABLED) unless ALLOW_ADMIN_DB_RESET=true
    const unconfirmedResetRes = await fetch(`${baseUrl}/api/admin/reset`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${rootToken}`
      },
      body: JSON.stringify({})
    });
    assert.equal(unconfirmedResetRes.status, 403);
    const unconfirmedData = (await unconfirmedResetRes.json()) as any;
    assert.equal(unconfirmedData.error.code, "ADMIN_RESET_DISABLED");
  });

  it("blocks unauthenticated RAG access and refuses to fabricate resume scan scores when AI is unavailable", async () => {
    // Unauthenticated RAG endpoints must return 401
    const unauthRag = await fetch(`${baseUrl}/api/rag/documents`);
    assert.equal(unauthRag.status, 401);

    const user = await registerAndVerifyUser("resume-user@example.com", "+1 555-400-0001");

    // Base64 resume upload is parsed; without GEMINI_API_KEY, returns 503 and persists NO fake record
    const resumeContent =
      "Jane Doe - Senior Backend Engineer with 7 years of TypeScript, PostgreSQL, Docker, Kubernetes, and distributed systems experience.";
    const scanRes = await fetch(`${baseUrl}/api/scan-resume`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        fileName: "jane_resume.txt",
        fileType: "text/plain",
        base64Data: Buffer.from(resumeContent, "utf-8").toString("base64"),
        targetRole: "Backend Engineer"
      })
    });
    assert.equal(scanRes.status, 503);
    const scanBody = (await scanRes.json()) as any;
    assert.equal(scanBody.error.code, "AI_SERVICE_UNAVAILABLE");

    // Verify no fake 0% or 84% resume was saved to SQLite
    const listRes = await fetch(`${baseUrl}/api/resumes`, {
      headers: { Authorization: `Bearer ${user.accessToken}` }
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as any;
    assert.equal(listBody.resumes.length, 0);

    // Unsupported file format is rejected cleanly
    const badFormatRes = await fetch(`${baseUrl}/api/scan-resume`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        fileName: "malware.exe",
        fileType: "application/x-msdownload",
        base64Data: Buffer.from("binary").toString("base64")
      })
    });
    assert.equal(badFormatRes.status, 400);
    const badFormatBody = (await badFormatRes.json()) as any;
    assert.equal(badFormatBody.error.code, "INVALID_FILE_FORMAT");
  });

  it("enables WAL mode and migrates explicit LEGACY_JSON_PATH with safe role/token normalization", async () => {
    const tempDbPath = path.join(os.tmpdir(), `recruiter-ai-wal-test-${Date.now()}.db`);
    const tempJsonPath = path.join(os.tmpdir(), `recruiter-ai-legacy-${Date.now()}.json`);
    const prevDbPath = process.env.DATABASE_PATH;
    const prevLegacyPath = process.env.LEGACY_JSON_PATH;
    try {
      const syntheticPassHash = await bcrypt.hash("SyntheticWalPass!2026", 10);
      fs.writeFileSync(
        tempJsonPath,
        JSON.stringify({
          users: [
            {
              id: "legacy-wal-1",
              fullName: "Legacy Upgrade User",
              email: "legacy-wal@example.com",
              phoneNumber: "+1 555-999-0001",
              passwordHash: syntheticPassHash,
              role: "admin",
              emailVerified: true,
              accountStatus: "active"
            }
          ],
          sessions: []
        })
      );
      closeDatabase();
      process.env.DATABASE_PATH = tempDbPath;
      process.env.LEGACY_JSON_PATH = tempJsonPath;
      const fileDb = getDatabase();
      const modeRow = fileDb.prepare("PRAGMA journal_mode;").get() as { journal_mode: string };
      assert.equal(modeRow.journal_mode.toLowerCase(), "wal");

      const migratedRow = fileDb
        .prepare("SELECT role FROM users WHERE email = 'legacy-wal@example.com'")
        .get() as { role: string } | undefined;
      assert.ok(migratedRow, "Expected explicit LEGACY_JSON_PATH user to migrate into empty file-backed SQLite DB");
      assert.equal(migratedRow.role, "platform_admin", "Legacy admin must upgrade to platform_admin, never super_admin");
    } finally {
      closeDatabase();
      process.env.DATABASE_PATH = prevDbPath;
      if (prevLegacyPath === undefined) delete process.env.LEGACY_JSON_PATH;
      else process.env.LEGACY_JSON_PATH = prevLegacyPath;
      fs.rmSync(tempJsonPath, { force: true });
      fs.rmSync(tempDbPath, { force: true });
      fs.rmSync(`${tempDbPath}-wal`, { force: true });
      fs.rmSync(`${tempDbPath}-shm`, { force: true });
    }
  });

  it("persists STAR stories, applications, interviews, and resume PATCH/DELETE with strict user isolation", async () => {
    const owner = await registerAndVerifyUser("phase2-owner@example.com", "+1 555-500-0001");
    const other = await registerAndVerifyUser("phase2-other@example.com", "+1 555-500-0002");

    // 1. STAR stories CRUD + ownership isolation
    const createStoryRes = await fetch(`${baseUrl}/api/star-stories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${owner.accessToken}`
      },
      body: JSON.stringify({
        role: "Senior Backend Engineer",
        company: "Stripe",
        situation: "Payment idempotency keys collided during regional failover.",
        task: "Eliminate duplicate ledger charges under high retry concurrency.",
        action: "Introduced composite tenant-scoped idempotency locks in Postgres.",
        result: "Reduced duplicate write anomalies to zero across 12M daily events.",
        expertStory: "Redesigned idempotency locking to guarantee zero duplicate charges."
      })
    });
    assert.equal(createStoryRes.status, 201);
    const createdStoryBody = (await createStoryRes.json()) as any;
    const storyId = createdStoryBody.story.id as string;
    assert.ok(storyId);

    const listStoriesOwnerRes = await fetch(`${baseUrl}/api/star-stories`, {
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(listStoriesOwnerRes.status, 200);
    const listStoriesOwner = (await listStoriesOwnerRes.json()) as any;
    assert.equal(listStoriesOwner.stories.length, 1);
    assert.equal(listStoriesOwner.stories[0].id, storyId);

    const listStoriesOtherRes = await fetch(`${baseUrl}/api/star-stories`, {
      headers: { Authorization: `Bearer ${other.accessToken}` }
    });
    assert.equal(listStoriesOtherRes.status, 200);
    const listStoriesOther = (await listStoriesOtherRes.json()) as any;
    assert.equal(listStoriesOther.stories.length, 0);

    // Cross-user delete must not remove owner's story
    await fetch(`${baseUrl}/api/star-stories/${storyId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${other.accessToken}` }
    });
    const afterOtherDeleteStories = (await (
      await fetch(`${baseUrl}/api/star-stories`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(afterOtherDeleteStories.stories.length, 1);

    const deleteStoryRes = await fetch(`${baseUrl}/api/star-stories/${storyId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(deleteStoryRes.status, 200);
    const afterOwnerDeleteStories = (await (
      await fetch(`${baseUrl}/api/star-stories`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(afterOwnerDeleteStories.stories.length, 0);

    // 2. Job applications preserve custom status, matchScore, and user isolation
    const createAppRes = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${owner.accessToken}`
      },
      body: JSON.stringify({
        company: "Stripe",
        role: "Staff Infrastructure Engineer",
        applicantName: "Test Candidate",
        applicantEmail: "phase2-owner@example.com",
        status: "Interview Scheduled",
        matchScore: 91,
        notes: "Fast-Track Approved with linked STAR story."
      })
    });
    assert.equal(createAppRes.status, 201);
    const createdAppBody = (await createAppRes.json()) as any;
    assert.equal(createdAppBody.application.status, "Interview Scheduled");
    assert.equal(createdAppBody.application.matchScore, 91);
    const appId = createdAppBody.application.id as string;

    const listAppsOwner = (await (
      await fetch(`${baseUrl}/api/applications`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(listAppsOwner.applications.length, 1);
    assert.equal(listAppsOwner.applications[0].id, appId);

    const crossPatchApp = await fetch(`${baseUrl}/api/applications/${appId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${other.accessToken}`
      },
      body: JSON.stringify({ status: "Offer Extended" })
    });
    assert.equal(crossPatchApp.status, 404);

    const patchAppRes = await fetch(`${baseUrl}/api/applications/${appId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${owner.accessToken}`
      },
      body: JSON.stringify({ status: "Offer Extended" })
    });
    assert.equal(patchAppRes.status, 200);
    const patchAppBody = (await patchAppRes.json()) as any;
    assert.equal(patchAppBody.success, true);

    const listAfterPatch = (await (
      await fetch(`${baseUrl}/api/applications`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(listAfterPatch.applications[0].status, "Offer Extended");

    // 3. Interviews GET /:id, DELETE /:id, and DELETE / with cross-user 404 guard
    const now = new Date().toISOString();
    const intOneId = generateUUID();
    const intTwoId = generateUUID();
    for (const id of [intOneId, intTwoId]) {
      await insertInterview({
        id,
        userId: owner.user.id,
        company: "Google",
        role: "Senior Systems Engineer",
        difficulty: "Senior",
        interviewerCount: 2,
        persona: "architect",
        state: "COMPLETED",
        score: 88,
        timeTaken: "14m",
        questions: [{ id: 1, text: "Design a distributed rate limiter.", type: "technical" }],
        answers: [{ questionId: 1, questionText: "Design a distributed rate limiter.", type: "technical", answerText: "Token bucket in Redis + local leaky bucket." }],
        evaluation: {
          overallRating: "Strong Hire",
          overallFeedback: "Clear tradeoff discussion.",
          strengths: ["Backpressure awareness"],
          improvements: ["Elaborate on clock skew"],
          score: 88
        },
        createdAt: now,
        updatedAt: now
      });
    }

    const crossGetInt = await fetch(`${baseUrl}/api/interviews/${intOneId}`, {
      headers: { Authorization: `Bearer ${other.accessToken}` }
    });
    assert.equal(crossGetInt.status, 404);

    const ownerGetInt = await fetch(`${baseUrl}/api/interviews/${intOneId}`, {
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(ownerGetInt.status, 200);
    const ownerGetIntBody = (await ownerGetInt.json()) as any;
    assert.equal(ownerGetIntBody.interview.id, intOneId);

    const crossDeleteInt = await fetch(`${baseUrl}/api/interviews/${intOneId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${other.accessToken}` }
    });
    assert.equal(crossDeleteInt.status, 404);

    const ownerDeleteInt = await fetch(`${baseUrl}/api/interviews/${intOneId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(ownerDeleteInt.status, 200);

    const clearIntsRes = await fetch(`${baseUrl}/api/interviews`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(clearIntsRes.status, 200);
    const clearIntsBody = (await clearIntsRes.json()) as any;
    assert.equal(clearIntsBody.deletedCount, 1);

    const remainingIntsBody = (await (
      await fetch(`${baseUrl}/api/interviews`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(remainingIntsBody.interviews.length, 0);

    // 4. Resume PATCH score update & DELETE with cross-user 404 guard
    const resId = generateUUID();
    await insertResume({
      id: resId,
      userId: owner.user.id,
      resumeName: "owner_cv.txt",
      fileSize: 512,
      fileMimeType: "text/plain",
      atsScore: 76,
      matchScore: 72,
      targetRole: "Backend Engineer",
      parsedContent: "Backend Engineer experience with Node.js and SQLite.",
      createdAt: now,
      updatedAt: now
    });

    const crossPatchResume = await fetch(`${baseUrl}/api/resumes/${resId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${other.accessToken}`
      },
      body: JSON.stringify({ atsScore: 95, matchScore: 96 })
    });
    assert.equal(crossPatchResume.status, 404);

    const patchResumeRes = await fetch(`${baseUrl}/api/resumes/${resId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${owner.accessToken}`
      },
      body: JSON.stringify({ atsScore: 93, matchScore: 95 })
    });
    assert.equal(patchResumeRes.status, 403);
    const patchResumeBody = (await patchResumeRes.json()) as any;
    assert.equal(patchResumeBody.error?.code, "SCORE_MODIFICATION_FORBIDDEN");
    const ownerResumesAfter = await listResumesByUserId(owner.user.id);
    const untouched = ownerResumesAfter.find((r) => r.id === resId);
    assert.equal(untouched?.atsScore, 76);

    const deleteResumeRes = await fetch(`${baseUrl}/api/resumes/${resId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${owner.accessToken}` }
    });
    assert.equal(deleteResumeRes.status, 200);

    const finalResumes = (await (
      await fetch(`${baseUrl}/api/resumes`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      })
    ).json()) as any;
    assert.equal(finalResumes.resumes.length, 0);
  });

  it("paginates user list endpoints accurately and validates RAG proxy requests", async () => {
    const user = await registerAndVerifyUser("pagination-user@example.com", "+1 555-600-0001");
    const baseTime = Date.now();

    // Seed 3 interviews, 3 resumes, 3 applications, and 3 STAR stories
    for (let i = 0; i < 3; i++) {
      const ts = new Date(baseTime + i * 1000).toISOString();
      await insertInterview({
        id: generateUUID(),
        userId: user.user.id,
        company: `Company-${i}`,
        role: `Engineer-${i}`,
        difficulty: "Senior",
        interviewerCount: 1,
        persona: "mentor",
        state: "COMPLETED",
        score: 80 + i,
        timeTaken: "10m",
        questions: [],
        answers: [],
        evaluation: { overallRating: "Hire", overallFeedback: "Good", strengths: [], improvements: [], score: 80 + i },
        createdAt: ts,
        updatedAt: ts
      });

      await insertResume({
        id: generateUUID(),
        userId: user.user.id,
        resumeName: `cv_${i}.txt`,
        fileSize: 100 + i,
        fileMimeType: "text/plain",
        atsScore: 75 + i,
        createdAt: ts,
        updatedAt: ts
      });

      await fetch(`${baseUrl}/api/applications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.accessToken}`
        },
        body: JSON.stringify({
          company: `Corp-${i}`,
          role: `Role-${i}`,
          applicantName: "Test Candidate",
          applicantEmail: "pagination-user@example.com"
        })
      });

      await fetch(`${baseUrl}/api/star-stories`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.accessToken}`
        },
        body: JSON.stringify({
          role: `Lead-${i}`,
          company: `Org-${i}`,
          situation: `Scenario ${i} bottleneck`
        })
      });
    }

    for (const [endpoint, key] of [
      ["/api/interviews", "interviews"],
      ["/api/resumes", "resumes"],
      ["/api/applications", "applications"],
      ["/api/star-stories", "stories"]
    ] as const) {
      const page1Res = await fetch(`${baseUrl}${endpoint}?limit=2&offset=0`, {
        headers: { Authorization: `Bearer ${user.accessToken}` }
      });
      assert.equal(page1Res.status, 200);
      const page1 = (await page1Res.json()) as any;
      assert.equal(page1.total, 3);
      assert.equal(page1.limit, 2);
      assert.equal(page1.offset, 0);
      assert.equal(page1.hasMore, true);
      assert.equal(page1[key].length, 2);

      const page2Res = await fetch(`${baseUrl}${endpoint}?limit=2&offset=2`, {
        headers: { Authorization: `Bearer ${user.accessToken}` }
      });
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()) as any;
      assert.equal(page2.total, 3);
      assert.equal(page2.hasMore, false);
      assert.equal(page2[key].length, 1);
    }

    // Activity endpoint supports bounded pagination and tracks created applications/stories
    const actRes = await fetch(`${baseUrl}/api/activity?limit=2&offset=0`, {
      headers: { Authorization: `Bearer ${user.accessToken}` }
    });
    assert.equal(actRes.status, 200);
    const actBody = (await actRes.json()) as any;
    assert.ok(actBody.total >= 6);
    assert.equal(actBody.activities.length, 2);
    assert.equal(actBody.hasMore, true);

    // RAG endpoint input validation & status shape
    const ragBadIngest = await fetch(`${baseUrl}/api/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({ title: "" })
    });
    assert.equal(ragBadIngest.status, 400);

    const ragStatusRes = await fetch(`${baseUrl}/api/rag/status`, {
      headers: { Authorization: `Bearer ${user.accessToken}` }
    });
    assert.equal(ragStatusRes.status, 200);
  });

  it("extracts text cleanly from valid PDF 1.4 binary documents via pdf-parse v2", async () => {
    const { extractDocumentText } = await import("../services/fileParser.service");

    const buildMinimalPdf = (lineText: string): Buffer => {
      const contentStream = `BT\n/F1 12 Tf\n72 720 Td\n(${lineText}) Tj\nET\n`;
      const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "ascii")} >>\nstream\n${contentStream}endstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
      ];

      let pdf = "%PDF-1.4\n";
      const offsets: number[] = [];
      for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "ascii"));
        pdf += obj;
      }
      const xrefOffset = Buffer.byteLength(pdf, "ascii");
      pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (const offset of offsets) {
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
      }
      pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
      return Buffer.from(pdf, "ascii");
    };

    const samplePdf = buildMinimalPdf("Jane Candidate Senior Distributed Systems Engineer");
    const extracted = await extractDocumentText(samplePdf, "application/pdf", "jane_cv.pdf");
    assert.match(extracted.text, /Jane Candidate Senior Distributed Systems Engineer/);
    assert.ok(extracted.wordCount >= 5);
  });

  it("supports Email OTP forgot-password, cooldown, brute-force cap, fail-safe email delivery, single-use grant, and session revocation", async () => {
    const emailSvc = await import("../services/email.service");
    const email = "reset-flow@example.com";
    const initialPass = "InitialPass123!";
    const updatedPass = "UpdatedPass456!";
    const account = await registerAndVerifyUser(email, "+1 555-700-0001", initialPass);

    emailSvc.clearCapturedTestEmails();

    // 1. Unknown email returns 200 without revealing account existence or sending email
    const unknownRes = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody-here@example.com" })
    });
    assert.equal(unknownRes.status, 200);
    const unknownBody = (await unknownRes.json()) as any;
    assert.equal(unknownBody.success, true);
    assert.equal(unknownBody.resetToken, undefined);
    assert.equal(unknownBody.otp, undefined);
    assert.equal(emailSvc.getCapturedTestEmails().filter((m) => m.to === "nobody-here@example.com").length, 0);

    // 2. Email delivery failure leaves zero usable OTP in DB & returns neutral 200
    emailSvc.setEmailProviderForTesting({
      name: "failing-test-provider",
      send: async () => {
        throw new Error("Upstream email HTTP 502");
      }
    });
    try {
      const failRes = await fetch(`${baseUrl}/api/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      assert.equal(failRes.status, 200);
      const otpRowsAfterFail = getDatabase()
        .prepare("SELECT invalidated_at FROM password_reset_otps WHERE email = ? ORDER BY created_at DESC LIMIT 1")
        .get(email) as { invalidated_at?: string } | undefined;
      assert.ok(otpRowsAfterFail?.invalidated_at, "Failed email delivery must invalidate OTP immediately");
    } finally {
      emailSvc.setEmailProviderForTesting(null);
    }

    // 3. Valid forgot-password dispatches 8-digit OTP via email provider without exposing OTP in response
    const forgotRes = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    assert.equal(forgotRes.status, 200);
    const forgotBody = (await forgotRes.json()) as any;
    assert.equal(forgotBody.success, true);
    assert.equal(forgotBody.resetToken, undefined);
    assert.equal(forgotBody.resetLink, undefined);

    const otpMail = emailSvc.getCapturedTestEmails().find((m) => m.to === email && /Verification Code/i.test(m.subject));
    assert.ok(otpMail, "Expected 8-digit OTP recovery email");
    const otpMatch = otpMail!.text.match(/\b(\d{8})\b/);
    assert.ok(otpMatch, "Expected 8-digit numeric code in email body");
    const otpCode = otpMatch![1];

    // Confirm raw OTP is never stored in password_reset_otps (keyed HMAC only)
    const storedOtpRow = getDatabase()
      .prepare("SELECT otp_hmac FROM password_reset_otps WHERE email = ? AND invalidated_at IS NULL ORDER BY created_at DESC LIMIT 1")
      .get(email) as { otp_hmac: string } | undefined;
    assert.ok(storedOtpRow && !storedOtpRow.otp_hmac.includes(otpCode));

    // 4. Cooldown (60s): immediate second request returns 200 without dispatching a second OTP
    const emailCountBeforeCooldown = emailSvc.getCapturedTestEmails().length;
    const cooldownRes = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    assert.equal(cooldownRes.status, 200);
    assert.equal(emailSvc.getCapturedTestEmails().length, emailCountBeforeCooldown);

    // 5. Wrong OTP attempts increment counter & lock after 5 attempts
    for (let attempt = 0; attempt < 5; attempt++) {
      const badOtpRes = await fetch(`${baseUrl}/api/auth/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: "00000000" })
      });
      assert.equal(badOtpRes.status, 400);
    }
    // Correct OTP is now locked out after 5 failed attempts
    const lockedOtpRes = await fetch(`${baseUrl}/api/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp: otpCode })
    });
    assert.equal(lockedOtpRes.status, 400);

    // Clear cooldown timestamp on invalidated test rows to verify fresh OTP issuance & successful reset
    getDatabase().prepare("UPDATE password_reset_otps SET created_at = '2020-01-01T00:00:00.000Z' WHERE email = ?").run(email);
    emailSvc.clearCapturedTestEmails();

    const forgotRes2 = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    assert.equal(forgotRes2.status, 200);
    const otpMail2 = emailSvc.getCapturedTestEmails().find((m) => m.to === email && /Verification Code/i.test(m.subject));
    const otpCode2 = otpMail2!.text.match(/\b(\d{8})\b/)![1];

    // 6. Verify 8-digit OTP -> issues single-use resetGrant (not usable as auth Bearer token)
    const verifyOtpRes = await fetch(`${baseUrl}/api/auth/verify-reset-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp: otpCode2 })
    });
    assert.equal(verifyOtpRes.status, 200);
    const verifyOtpBody = (await verifyOtpRes.json()) as any;
    assert.ok(typeof verifyOtpBody.resetGrant === "string" && verifyOtpBody.resetGrant.length >= 32);

    const grantAsLoginRes = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${verifyOtpBody.resetGrant}` }
    });
    assert.equal(grantAsLoginRes.status, 401);

    // 7. Complete password reset with grant -> revokes sessions + sends security notification email
    const resetRes = await fetch(`${baseUrl}/api/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grantToken: verifyOtpBody.resetGrant,
        password: updatedPass,
        confirmPassword: updatedPass
      })
    });
    assert.equal(resetRes.status, 200);

    const changedAlertMail = emailSvc.getCapturedTestEmails().find((m) => m.to === email && /Password Was Changed/i.test(m.subject));
    assert.ok(changedAlertMail, "Expected password-changed security notification email");

    // Reusing the same reset grant fails
    const replayRes = await fetch(`${baseUrl}/api/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grantToken: verifyOtpBody.resetGrant,
        password: updatedPass,
        confirmPassword: updatedPass
      })
    });
    assert.equal(replayRes.status, 400);

    // Existing refresh session is revoked after password reset
    const refreshRes = await fetch(`${baseUrl}/api/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: account.refreshToken })
    });
    assert.equal(refreshRes.status, 401);

    // Old password rejected, new password succeeds
    const oldLoginRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: initialPass })
    });
    assert.equal(oldLoginRes.status, 401);

    const newLoginRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: updatedPass })
    });
    assert.equal(newLoginRes.status, 200);
  });

  it("validates analyze-jd role, style, and difficulty fields and preserves AI 503 guards", async () => {
    const user = await registerAndVerifyUser("jd-fields@example.com", "+1 555-800-0001");

    // Rejects invalid style enum
    const badStyleRes = await fetch(`${baseUrl}/api/analyze-jd`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        jd: "Senior Distributed Systems Engineer building consensus storage.",
        role: "Senior Systems Engineer",
        companyName: "Stripe",
        style: "invalid_style",
        difficulty: "Senior"
      })
    });
    assert.equal(badStyleRes.status, 400);

    // Accepts valid role, style, difficulty, and returns 503 when Gemini is unconfigured
    const validRes = await fetch(`${baseUrl}/api/analyze-jd`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        jd: "Senior Distributed Systems Engineer building consensus storage and idempotent APIs.",
        role: "Senior Systems Engineer",
        companyName: "Stripe",
        style: "technical",
        difficulty: "Senior",
        persona: "architect",
        interviewerCount: 2
      })
    });
    assert.equal(validRes.status, 503);
    const body = (await validRes.json()) as any;
    assert.equal(body.error.code, "AI_SERVICE_UNAVAILABLE");
  });

  it("revokes active JWT immediately on logout (sid check) and password change/reset (tokenVersion bump)", async () => {
    const account = await registerAndVerifyUser("revoke-chain@example.com", "+1 555-810-0001", "InitialPass123!");

    // Logout immediately invalidates access token tied to that session sid
    const logoutRes = await fetch(`${baseUrl}/api/logout`, {
      method: "POST",
      headers: {
        Cookie: cookieHeader(account.cookies),
        "X-CSRF-Token": account.csrfToken
      }
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutProfile = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${account.accessToken}` }
    });
    assert.equal(postLogoutProfile.status, 401);
    const postLogoutBody = (await postLogoutProfile.json()) as any;
    assert.equal(postLogoutBody.error.code, "SESSION_REVOKED");

    // Re-login to get fresh session token, then capture secondary session token before password update
    const loginA = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "revoke-chain@example.com", password: "InitialPass123!" })
    });
    const loginABody = (await loginA.json()) as any;
    const loginACookies = extractCookies(loginA);

    const loginB = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "revoke-chain@example.com", password: "InitialPass123!" })
    });
    const loginBBody = (await loginB.json()) as any;

    // Profile rejects short (<8) password first
    const weakUpdate = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginABody.accessToken}`,
        "X-CSRF-Token": loginACookies.csrf_token || loginABody.csrfToken
      },
      body: JSON.stringify({ currentPassword: "InitialPass123!", newPassword: "short" })
    });
    assert.equal(weakUpdate.status, 400);

    // Valid password update increments tokenVersion and invalidates session B immediately
    const strongUpdate = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginABody.accessToken}`,
        "X-CSRF-Token": loginACookies.csrf_token || loginABody.csrfToken
      },
      body: JSON.stringify({ currentPassword: "InitialPass123!", newPassword: "RotatedPass999!" })
    });
    assert.equal(strongUpdate.status, 200);

    const staleSessionBRes = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${loginBBody.accessToken}` }
    });
    assert.equal(staleSessionBRes.status, 401);
    const staleBody = (await staleSessionBRes.json()) as any;
    assert.equal(staleBody.error.code, "TOKEN_REVOKED");
  });

  it("prevents Host header link poisoning and oversized profile photos", async () => {
    const parsedBase = new URL(baseUrl);
    const evilRegPayload = JSON.stringify({
      fullName: "Host Guard",
      email: "host-guard@example.com",
      phoneNumber: "+1 555-820-0001",
      password: "StrongPass123!",
      confirmPassword: "StrongPass123!",
      agreeTerms: true
    });

    const evilRegBody = await new Promise<any>((resolve, reject) => {
      const req = http.request(
        {
          hostname: parsedBase.hostname,
          port: Number(parsedBase.port),
          path: "/api/register",
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(evilRegPayload),
            Host: "evil-phishing.example.org",
            "X-Forwarded-Host": "evil-phishing.example.org"
          }
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => {
            raw += chunk;
          });
          res.on("end", () => {
            assert.equal(res.statusCode, 201);
            resolve(JSON.parse(raw));
          });
        }
      );
      req.on("error", reject);
      req.write(evilRegPayload);
      req.end();
    });

    assert.ok(evilRegBody.verificationLink.startsWith("http://localhost:3000/"));
    assert.equal(evilRegBody.verificationLink.includes("evil-phishing.example.org"), false);

    // Oversized profile photo rejected cleanly
    const account = await registerAndVerifyUser("photo-guard@example.com", "+1 555-820-0002");
    const hugePhoto = "data:image/png;base64," + "A".repeat(700_000);
    const photoRes = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${account.accessToken}`,
        "X-CSRF-Token": account.csrfToken
      },
      body: JSON.stringify({ profilePhoto: hugePhoto })
    });
    assert.equal(photoRes.status, 400);
  });

  it("enforces per-user AI daily quota, returns real null-aware analytics, and guards follow-up endpoint", async () => {
    const user = await registerAndVerifyUser("quota-analytics@example.com", "+1 555-830-0001");

    // Empty analytics returns 0 totals and null unassessed competencies rather than fabricated offsets
    const emptyAnalytics = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Authorization: `Bearer ${user.accessToken}` }
    });
    assert.equal(emptyAnalytics.status, 200);
    const analyticsJson = (await emptyAnalytics.json()) as any;
    assert.equal(analyticsJson.stats.totalInterviews, 0);
    assert.equal(analyticsJson.stats.avgScore, 0);
    for (const comp of analyticsJson.competencies) {
      assert.equal(comp.score, null);
      assert.equal(comp.sampleCount, 0);
    }

    // Follow-up endpoint returns 503 when Gemini is unconfigured
    const followUpRes = await fetch(`${baseUrl}/api/follow-up-question`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        questionText: "Explain database connection pooling.",
        answerText: "We configure PgBouncer in transaction mode with bounded pool sizes.",
        role: "Backend Engineer"
      })
    });
    assert.equal(followUpRes.status, 503);

    // Seed AI usage logs up to AI_DAILY_USER_LIMIT (=4) to verify 429 quota block
    for (let i = 0; i < 4; i++) {
      await insertAIUsageLog({
        userId: user.user.id,
        action: "analyze_jd",
        model: "gemini-3.8-flash",
        estimatedTokens: 300
      });
    }

    const throttledRes = await fetch(`${baseUrl}/api/follow-up-question`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.accessToken}`
      },
      body: JSON.stringify({
        questionText: "Explain database connection pooling.",
        answerText: "We configure PgBouncer in transaction mode with bounded pool sizes.",
        role: "Backend Engineer"
      })
    });
    assert.equal(throttledRes.status, 429);
    const throttledBody = (await throttledRes.json()) as any;
    assert.equal(throttledBody.error.code, "AI_DAILY_QUOTA_EXCEEDED");
  });

  it("blocks untrusted CSRF origins, keeps plain-HTTP prod cookies usable, and enforces prod SMTP & password rules", async () => {
    const user = await registerAndVerifyUser("csrf-origin-qa001@example.com", "+1 555-840-0001");

    // QA-001: Cross-origin state-changing request must fail 403 even with valid cookie + matching X-CSRF-Token
    const evilOriginRes = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
        Cookie: cookieHeader(user.cookies),
        "X-CSRF-Token": user.csrfToken
      },
      body: JSON.stringify({
        company: "Evil Corp",
        role: "Security Engineer",
        applicantName: "Test Candidate",
        applicantEmail: "csrf-origin-qa001@example.com"
      })
    });
    assert.equal(evilOriginRes.status, 403);
    const evilBody = (await evilOriginRes.json()) as any;
    assert.equal(evilBody.error.code, "CSRF_ORIGIN_INVALID");

    // Untrusted Referer fallback also rejected when Origin is omitted
    const evilRefererRes = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://attacker.invalid/phish.html",
        Cookie: cookieHeader(user.cookies),
        "X-CSRF-Token": user.csrfToken
      },
      body: JSON.stringify({
        company: "Evil Corp",
        role: "Security Engineer",
        applicantName: "Test Candidate",
        applicantEmail: "csrf-origin-qa001@example.com"
      })
    });
    assert.equal(evilRefererRes.status, 403);

    // Same loopback origin succeeds cleanly
    const sameOriginRes = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: baseUrl,
        Cookie: cookieHeader(user.cookies),
        "X-CSRF-Token": user.csrfToken
      },
      body: JSON.stringify({
        company: "Safe Corp",
        role: "Backend Engineer",
        applicantName: "Test Candidate",
        applicantEmail: "csrf-origin-qa001@example.com"
      })
    });
    assert.equal(sameOriginRes.status, 201);

    // QA-014: Backend rejects weak passwords consistently with frontend rules
    const weakRegRes = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Weak Pass User",
        email: "weakpass@example.com",
        phoneNumber: "+1 555-840-0002",
        password: "password",
        confirmPassword: "password",
        agreeTerms: true
      })
    });
    assert.equal(weakRegRes.status, 400);

    // QA-003 & QA-014 (Production HTTP checks): plain HTTP login omits Secure flag; forgot-password fails 503 without SMTP
    const { ENV } = await import("../config/env");
    const prevEnv = ENV.NODE_ENV;
    (ENV as any).NODE_ENV = "production";
    try {
      const prodLoginRes = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "csrf-origin-qa001@example.com",
          password: "StrongPass123!"
        })
      });
      assert.equal(prodLoginRes.status, 200);
      const prodLoginJson = (await prodLoginRes.json()) as any;
      const setCookies = prodLoginRes.headers.getSetCookie();
      assert.ok(setCookies.length >= 2);
      for (const rawCookie of setCookies) {
        assert.equal(/;\s*Secure\b/i.test(rawCookie), false, `Plain HTTP cookie must not set Secure: ${rawCookie}`);
        assert.match(rawCookie, /SameSite=Lax/i);
      }

      const prodForgotRes = await fetch(`${baseUrl}/api/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "csrf-origin-qa001@example.com" })
      });
      assert.equal(prodForgotRes.status, 503);
      const prodForgotBody = (await prodForgotRes.json()) as any;
      assert.equal(prodForgotBody.error.code, "EMAIL_PROVIDER_NOT_CONFIGURED");

      // Also verify spoofed PDF magic bytes and empty interview evaluation are rejected
      const spoofedPdfForm = new FormData();
      spoofedPdfForm.append(
        "resume",
        new Blob(["<html><script>alert(1)</script>Not a real PDF</html>"], { type: "application/pdf" }),
        "spoofed.pdf"
      );
      const spoofRes = await fetch(`${baseUrl}/api/resumes/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${prodLoginJson.accessToken}` },
        body: spoofedPdfForm
      });
      assert.equal(spoofRes.status, 400);
    } finally {
      (ENV as any).NODE_ENV = prevEnv;
    }
  });

  it("handles multipart upload rejections with 400, enforces 404/403 REST deletes, health/404 metadata, and FastAPI error formatting", async () => {
    const admin = await registerAndVerifyUser("qa-rest-admin@example.com", "+1 555-850-0001");
    await updateUserById(admin.user.id, { role: "super_admin" });
    const other = await registerAndVerifyUser("qa-rest-other@example.com", "+1 555-850-0002");

    // Re-login as admin to capture role=admin token
    const adminLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "qa-rest-admin@example.com", password: "StrongPass123!" })
    });
    const adminToken = ((await adminLogin.json()) as any).accessToken as string;

    // QA-005: Multipart .exe and wrong field name must return 400 (never 500)
    const exeForm = new FormData();
    exeForm.append("resume", new Blob(["MZ-binary"], { type: "application/x-msdownload" }), "payload.exe");
    const exeRes = await fetch(`${baseUrl}/api/resumes/scan`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: exeForm
    });
    assert.equal(exeRes.status, 400);
    assert.equal(((await exeRes.json()) as any).error.code, "INVALID_FILE_FORMAT");

    const wrongFieldForm = new FormData();
    wrongFieldForm.append("file", new Blob(["hello resume text"], { type: "text/plain" }), "resume.txt");
    const wrongFieldRes = await fetch(`${baseUrl}/api/resumes/scan`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: wrongFieldForm
    });
    assert.equal(wrongFieldRes.status, 400);
    assert.equal(((await wrongFieldRes.json()) as any).error.code, "LIMIT_UNEXPECTED_FILE");

    // QA-016: Empty base64Data string returns EMPTY_FILE
    const emptyBase64Res = await fetch(`${baseUrl}/api/resumes/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ fileName: "blank.pdf", base64Data: "" })
    });
    assert.equal(emptyBase64Res.status, 400);
    assert.equal(((await emptyBase64Res.json()) as any).error.code, "EMPTY_FILE");

    // QA-015: Nonexistent DELETE returns 404; application DELETE works and enforces ownership
    const missingResumeDel = await fetch(`${baseUrl}/api/resumes/nonexistent-id-123`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(missingResumeDel.status, 404);

    const missingStarDel = await fetch(`${baseUrl}/api/star-stories/nonexistent-id-123`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(missingStarDel.status, 404);

    const createAppRes = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        company: "Linear",
        role: "Platform Engineer",
        applicantName: "Test Candidate",
        applicantEmail: "qa-rest-admin@example.com"
      })
    });
    assert.equal(createAppRes.status, 201);
    const createdAppId = ((await createAppRes.json()) as any).application.id as string;

    const otherDelApp = await fetch(`${baseUrl}/api/applications/${createdAppId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${other.accessToken}` }
    });
    assert.equal(otherDelApp.status, 404);

    const ownerDelApp = await fetch(`${baseUrl}/api/applications/${createdAppId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(ownerDelApp.status, 200);
    const secondDelApp = await fetch(`${baseUrl}/api/applications/${createdAppId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(secondDelApp.status, 404);

    // QA-007 & QA-014: Admin missing status -> 400, weak reset password -> 400, confirmed reset blocked unless ALLOW_ADMIN_DB_RESET=true
    const missingStatusRes = await fetch(`${baseUrl}/api/admin/users/${other.user.id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({})
    });
    assert.equal(missingStatusRes.status, 400);

    const weakAdminResetRes = await fetch(`${baseUrl}/api/admin/users/${other.user.id}/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ newPassword: "password" })
    });
    assert.equal(weakAdminResetRes.status, 400);

    const blockedResetRes = await fetch(`${baseUrl}/api/admin/reset`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ confirm: "RESET_DATABASE" })
    });
    assert.equal(blockedResetRes.status, 403);
    assert.equal(((await blockedResetRes.json()) as any).error.code, "ADMIN_RESET_DISABLED");

    // QA-016: /api/health reports smtpConfigured; Bearer undefined -> INVALID_TOKEN; unknown /api/* -> JSON 404
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as any;
    assert.equal(healthJson.checks.smtpConfigured, false);

    const undefinedBearerRes = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: "Bearer undefined" }
    });
    assert.equal(undefinedBearerRes.status, 401);
    assert.equal(((await undefinedBearerRes.json()) as any).error.code, "INVALID_TOKEN");

    const notFoundApiRes = await fetch(`${baseUrl}/api/does-not-exist-endpoint`);
    assert.equal(notFoundApiRes.status, 404);
    assert.equal(((await notFoundApiRes.json()) as any).error.code, "NOT_FOUND");

    // QA-010: Python FastAPI array validation details serialize cleanly without [object Object]
    const mockPyServer = http.createServer((_req, res) => {
      res.writeHead(422, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          detail: [{ loc: ["body", "content"], msg: "String should have at least 10 characters" }]
        })
      );
    });
    await new Promise<void>((resolve) => mockPyServer.listen(0, "127.0.0.1", resolve));
    const { ENV } = await import("../config/env");
    const prevAiUrl = ENV.AI_SERVICE_URL;
    try {
      const pyAddr = mockPyServer.address() as any;
      (ENV as any).AI_SERVICE_URL = `http://127.0.0.1:${pyAddr.port}`;
      const { callPythonRAGIngest } = await import("../services/pythonService");
      await assert.rejects(
        () => callPythonRAGIngest("T", "tiny"),
        (err: any) => {
          assert.equal(err.statusCode, 422);
          assert.ok(!String(err.message).includes("[object Object]"));
          assert.ok(String(err.message).includes("content: String should have at least 10 characters"));
          return true;
        }
      );
    } finally {
      (ENV as any).AI_SERVICE_URL = prevAiUrl;
      await new Promise<void>((resolve) => mockPyServer.close(() => resolve()));
    }

    // QA-016: Shared auth limiter across /api/auth/login and /api/login
    const prevAuthMax = ENV.RATE_LIMIT_MAX_AUTH;
    (ENV as any).RATE_LIMIT_MAX_AUTH = 2;
    const { createExpressApp } = await import("../app");
    const limitedServer = http.createServer(createExpressApp());
    await new Promise<void>((resolve) => limitedServer.listen(0, "127.0.0.1", resolve));
    try {
      const limAddr = limitedServer.address() as any;
      const limBase = `http://127.0.0.1:${limAddr.port}`;
      const r1 = await fetch(`${limBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.com", password: "StrongPass123!" })
      });
      const r2 = await fetch(`${limBase}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.com", password: "StrongPass123!" })
      });
      const r3 = await fetch(`${limBase}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.com", password: "StrongPass123!" })
      });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 429);
    } finally {
      (ENV as any).RATE_LIMIT_MAX_AUTH = prevAuthMax;
      await new Promise<void>((resolve) => limitedServer.close(() => resolve()));
    }
  });

  it("enforces RAG Zod validation, RAG daily AI quota, and atomic concurrent refresh token rotation", async () => {
    const ragUser = await registerAndVerifyUser("rag-qa@example.com", "+15550008811");

    // 1. RAG validation rejects whitespace-only query and out-of-range top_k
    const emptyQueryRes = await fetch(`${baseUrl}/api/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ragUser.accessToken}`
      },
      body: JSON.stringify({ query: "   ", top_k: 4 })
    });
    assert.equal(emptyQueryRes.status, 400);

    const hugeTopKRes = await fetch(`${baseUrl}/api/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ragUser.accessToken}`
      },
      body: JSON.stringify({ query: "distributed cache", top_k: 500 })
    });
    assert.equal(hugeTopKRes.status, 400);

    // 2. RAG endpoints enforce per-user AI_DAILY_USER_LIMIT (4 in test env)
    for (let i = 0; i < 4; i++) {
      await insertAIUsageLog({
        userId: ragUser.user.id,
        action: "rag_search",
        model: "gemini-embedding-001",
        estimatedTokens: 10
      });
    }
    const ragQuotaRes = await fetch(`${baseUrl}/api/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ragUser.accessToken}`
      },
      body: JSON.stringify({ query: "distributed cache", top_k: 3 })
    });
    assert.equal(ragQuotaRes.status, 429);
    assert.equal(((await ragQuotaRes.json()) as any).error.code, "AI_DAILY_QUOTA_EXCEEDED");

    const ragIngestQuotaRes = await fetch(`${baseUrl}/api/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ragUser.accessToken}`
      },
      body: JSON.stringify({
        title: "Architecture Runbook",
        content: "Always use WAL mode and atomic transactions for session rotation."
      })
    });
    assert.equal(ragIngestQuotaRes.status, 429);

    // 3. Concurrent refresh token rotation succeeds once and rejects duplicate reuse atomically
    const [refA, refB] = await Promise.all([
      fetch(`${baseUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: ragUser.refreshToken })
      }),
      fetch(`${baseUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: ragUser.refreshToken })
      })
    ]);
    const statuses = [refA.status, refB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 401]);
  });

  it("proxies live Express RAG requests to spawned FastAPI ai-service with owner isolation and delivers real SMTP emails over TCP", async () => {
    const { ENV } = await import("../config/env");

    const getFreePort = () =>
      new Promise<number>((resolve, reject) => {
        const srv = net.createServer();
        srv.unref();
        srv.on("error", reject);
        srv.listen(0, "127.0.0.1", () => {
          const addr = srv.address();
          const port = typeof addr === "object" && addr ? addr.port : 0;
          srv.close((err) => (err ? reject(err) : resolve(port)));
        });
      });

    // Part 1: Live Express -> FastAPI Python RAG microservice proxy & owner isolation
    const aiDir = path.resolve(process.cwd(), "ai-service");
    const venvPython =
      process.platform === "win32"
        ? path.join(aiDir, ".venv", "Scripts", "python.exe")
        : path.join(aiDir, ".venv", "bin", "python");
    const pythonCandidates = [
      ...(fs.existsSync(venvPython) ? [venvPython] : []),
      ...(process.platform === "win32" ? ["python", "python3"] : ["python3", "python"]),
    ];
    const pythonExe = pythonCandidates.find(
      (candidate) =>
        spawnSync(candidate, ["-c", "import uvicorn, fastapi"], { stdio: "ignore" }).status === 0,
    );
    assert.ok(
      pythonExe,
      `Expected Python environment with uvicorn and fastapi (checked: ${pythonCandidates.join(", ") || venvPython})`,
    );

    const aiPort = await getFreePort();
    const tmpVectorDir = fs.mkdtempSync(path.join(os.tmpdir(), "recruiter-ai-rag-live-"));
    const prevAiUrl = ENV.AI_SERVICE_URL;
    const prevAiSecret = ENV.AI_SERVICE_SECRET;
    const testAiSecret = prevAiSecret && prevAiSecret.trim().length > 0 ? prevAiSecret.trim() : "live-test-internal-secret";

    let pyProc: ChildProcess | null = null;
    try {
      ENV.AI_SERVICE_URL = `http://127.0.0.1:${aiPort}`;
      ENV.AI_SERVICE_SECRET = testAiSecret;

      pyProc = spawn(
        pythonExe,
        ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(aiPort)],
        {
          cwd: aiDir,
          env: {
            ...process.env,
            NODE_ENV: "test",
            GEMINI_API_KEY: "",
            AI_SERVICE_HOST: "127.0.0.1",
            AI_SERVICE_PORT: String(aiPort),
            AI_SERVICE_SECRET: testAiSecret,
            VECTOR_STORE_PATH: tmpVectorDir,
            ALLOWED_ORIGINS: baseUrl
          },
          stdio: "pipe"
        }
      );

      let ready = false;
      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        if (pyProc.exitCode !== null) {
          throw new Error(`Python ai-service exited prematurely with code ${pyProc.exitCode}`);
        }
        try {
          const healthRes = await fetch(`http://127.0.0.1:${aiPort}/health`, {
            headers: { "X-Internal-Service-Key": testAiSecret }
          });
          if (healthRes.ok) {
            ready = true;
            break;
          }
        } catch {
          // Wait for uvicorn socket bind
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      assert.equal(ready, true, "Spawned FastAPI ai-service did not become healthy in time");

      const ownerA = await registerAndVerifyUser("rag-proxy-a@example.com", "+15550009901");
      const ownerB = await registerAndVerifyUser("rag-proxy-b@example.com", "+15550009902");

      const statusRes = await fetch(`${baseUrl}/api/rag/status`, {
        headers: { Authorization: `Bearer ${ownerA.accessToken}` }
      });
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as any;
      assert.equal(statusJson.status, "active");
      assert.equal(statusJson.service, "FastAPI FAISS RAG Service");

      // Owner A ingests a private architectural note through Express -> FastAPI
      const ingestRes = await fetch(`${baseUrl}/api/rag/ingest`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`
        },
        body: JSON.stringify({
          title: "Raft Quorum Playbook",
          content: "Raft consensus requires a strict majority quorum and randomized election timeouts to prevent split votes during leader election.",
          metadata: { role: "Backend Engineer", technology: "Distributed Systems" }
        })
      });
      assert.equal(ingestRes.status, 201);
      const ingestJson = (await ingestRes.json()) as any;
      assert.ok(ingestJson.document_id);
      assert.ok(ingestJson.chunks_created >= 1);

      // Owner A sees the ingested document; Owner B cannot see or search or delete it
      const listARes = await fetch(`${baseUrl}/api/rag/documents`, {
        headers: { Authorization: `Bearer ${ownerA.accessToken}` }
      });
      assert.equal(listARes.status, 200);
      const listAJson = (await listARes.json()) as any;
      assert.ok(listAJson.documents.some((d: any) => d.document_id === ingestJson.document_id));

      const listBRes = await fetch(`${baseUrl}/api/rag/documents`, {
        headers: { Authorization: `Bearer ${ownerB.accessToken}` }
      });
      assert.equal(listBRes.status, 200);
      const listBJson = (await listBRes.json()) as any;
      assert.equal(listBJson.documents.some((d: any) => d.document_id === ingestJson.document_id), false);

      const searchARes = await fetch(`${baseUrl}/api/rag/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerA.accessToken}`
        },
        body: JSON.stringify({ query: "Raft majority quorum split votes", top_k: 10 })
      });
      assert.equal(searchARes.status, 200);
      const searchAJson = (await searchARes.json()) as any;
      assert.ok(Array.isArray(searchAJson.results) && searchAJson.results.length >= 1);
      assert.ok(searchAJson.results.some((r: any) => r.document_id === ingestJson.document_id));

      const searchBRes = await fetch(`${baseUrl}/api/rag/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerB.accessToken}`
        },
        body: JSON.stringify({ query: "Raft majority quorum split votes", top_k: 10 })
      });
      assert.equal(searchBRes.status, 200);
      const searchBJson = (await searchBRes.json()) as any;
      assert.equal(searchBJson.results.some((r: any) => r.document_id === ingestJson.document_id), false);

      const delBRes = await fetch(`${baseUrl}/api/rag/documents/${encodeURIComponent(ingestJson.document_id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ownerB.accessToken}` }
      });
      assert.equal(delBRes.status, 403);

      const delARes = await fetch(`${baseUrl}/api/rag/documents/${encodeURIComponent(ingestJson.document_id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ownerA.accessToken}` }
      });
      assert.equal(delARes.status, 200);
    } finally {
      ENV.AI_SERVICE_URL = prevAiUrl;
      ENV.AI_SERVICE_SECRET = prevAiSecret;
      if (pyProc && pyProc.exitCode === null) {
        pyProc.kill();
        await new Promise((r) => setTimeout(r, 300));
      }
      fs.rmSync(tmpVectorDir, { recursive: true, force: true });
    }

    // Part 2: Real nodemailer SMTP delivery against an in-process TCP SMTP sink
    const receivedRcpts: string[] = [];
    const receivedBodies: string[] = [];
    const sockets = new Set<net.Socket>();
    const smtpServer = net.createServer((socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
      let buffer = "";
      let inData = false;
      let authStep = 0;
      let currentData = "";
      socket.write("220 localhost ESMTP TestSink\r\n");

      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        while (true) {
          if (inData) {
            const endIdx = buffer.indexOf("\r\n.\r\n");
            if (endIdx === -1) break;
            currentData += buffer.slice(0, endIdx);
            buffer = buffer.slice(endIdx + 5);
            inData = false;
            receivedBodies.push(currentData);
            currentData = "";
            socket.write("250 2.0.0 Ok: queued\r\n");
            continue;
          }
          const lineIdx = buffer.indexOf("\r\n");
          if (lineIdx === -1) break;
          const line = buffer.slice(0, lineIdx);
          buffer = buffer.slice(lineIdx + 2);
          const upper = line.toUpperCase();

          if (authStep === 1) {
            authStep = 2;
            socket.write("334 UGFzc3dvcmQ6\r\n");
          } else if (authStep === 2) {
            authStep = 0;
            socket.write("235 2.7.0 Authentication successful\r\n");
          } else if (upper.startsWith("EHLO")) {
            socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
          } else if (upper.startsWith("HELO")) {
            socket.write("250 localhost\r\n");
          } else if (upper.startsWith("AUTH PLAIN")) {
            socket.write("235 2.7.0 Authentication successful\r\n");
          } else if (upper.startsWith("AUTH LOGIN")) {
            authStep = 1;
            socket.write("334 VXNlcm5hbWU6\r\n");
          } else if (upper.startsWith("MAIL FROM:")) {
            socket.write("250 2.1.0 Ok\r\n");
          } else if (upper.startsWith("RCPT TO:")) {
            receivedRcpts.push(line);
            socket.write("250 2.1.5 Ok\r\n");
          } else if (upper === "DATA") {
            inData = true;
            socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          } else if (upper === "QUIT") {
            socket.write("221 2.0.0 Bye\r\n");
            socket.end();
          } else {
            socket.write("250 Ok\r\n");
          }
        }
      });
    });

    await new Promise<void>((resolve, reject) => {
      smtpServer.on("error", reject);
      smtpServer.listen(0, "127.0.0.1", () => resolve());
    });

    const smtpAddr = smtpServer.address() as net.AddressInfo;
    const prevSmtpHost = ENV.SMTP_HOST;
    const prevSmtpPort = ENV.SMTP_PORT;
    const prevSmtpUser = ENV.SMTP_USER;
    const prevSmtpPass = ENV.SMTP_PASS;

    try {
      ENV.SMTP_HOST = "127.0.0.1";
      ENV.SMTP_PORT = smtpAddr.port;
      ENV.SMTP_USER = "smtp-user";
      ENV.SMTP_PASS = "smtp-pass";

      const emailMod = await import(`../services/email.service?liveSmtp=${Date.now()}`);
      assert.equal(emailMod.isSmtpConfigured(), true);
      await emailMod.sendVerificationEmail("smtp-verify@example.com", "verify-tok-999", "https://app.example.test");
      await emailMod.sendPasswordResetEmail("smtp-verify@example.com", "reset-tok-888", "https://app.example.test");

      assert.equal(receivedRcpts.length, 2);
      assert.ok(receivedRcpts.every((r) => r.includes("smtp-verify@example.com")));
      assert.equal(receivedBodies.length, 2);
      assert.ok(receivedBodies[0].includes("Verify Your Email Address - Recruiter AI Pro"));
      assert.ok(receivedBodies[0].includes("verify-tok-999"));
      assert.ok(receivedBodies[1].includes("Password Reset Request - Recruiter AI Pro"));
      assert.ok(receivedBodies[1].includes("reset-tok-888"));
    } finally {
      ENV.SMTP_HOST = prevSmtpHost;
      ENV.SMTP_PORT = prevSmtpPort;
      ENV.SMTP_USER = prevSmtpUser;
      ENV.SMTP_PASS = prevSmtpPass;
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
    }
  });

  it("secures POST /api/interviews/live-token with auth and fail-closed 503 when Gemini is unconfigured", async () => {
    const unauth = await fetch(`${baseUrl}/api/interviews/live-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "Backend Engineer" })
    });
    assert.equal(unauth.status, 401);

    const liveUser = await registerAndVerifyUser("live-token-user@example.com", "+15550009911");
    const unavailableRes = await fetch(`${baseUrl}/api/interviews/live-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${liveUser.accessToken}`
      },
      body: JSON.stringify({
        role: "Backend Engineer",
        companyName: "Stripe",
        questionText: "Explain idempotency keys."
      })
    });
    assert.equal(unavailableRes.status, 503);
    const unavailableJson = (await unavailableRes.json()) as any;
    assert.equal(unavailableJson.error?.code, "AI_SERVICE_UNAVAILABLE");
  });

  it("provides standalone SQLite RAG fallback with strict owner isolation when Python ai-service is offline", async () => {
    const ownerA = await registerAndVerifyUser("sqlite-rag-a@example.com", "+15550007701");
    const ownerB = await registerAndVerifyUser("sqlite-rag-b@example.com", "+15550007702");

    const statusRes = await fetch(`${baseUrl}/api/rag/status`, {
      headers: { Authorization: `Bearer ${ownerA.accessToken}` }
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as any;
    assert.equal(statusJson.status, "fallback");

    // Ingest directly into SQLite RAG store when FastAPI is offline
    const ingestRes = await fetch(`${baseUrl}/api/rag/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`
      },
      body: JSON.stringify({
        title: "Kafka Idempotency Notes",
        content: "# Consumer Deduplication\nAlways store processed message IDs in an ACID database transaction to guarantee exactly-once state updates.",
        metadata: { role: "Backend Engineer" }
      })
    });
    assert.equal(ingestRes.status, 201);
    const ingestJson = (await ingestRes.json()) as any;
    assert.ok(ingestJson.document_id);
    assert.equal(ingestJson.storage_backend, "sqlite-fallback");

    // Owner A lists & finds the chunk; Owner B cannot see, search, or delete it
    const listARes = await fetch(`${baseUrl}/api/rag/documents`, {
      headers: { Authorization: `Bearer ${ownerA.accessToken}` }
    });
    const listAJson = (await listARes.json()) as any;
    assert.ok(listAJson.documents.some((d: any) => d.document_id === ingestJson.document_id));

    const listBRes = await fetch(`${baseUrl}/api/rag/documents`, {
      headers: { Authorization: `Bearer ${ownerB.accessToken}` }
    });
    const listBJson = (await listBRes.json()) as any;
    assert.equal(listBJson.documents.some((d: any) => d.document_id === ingestJson.document_id), false);

    const searchARes = await fetch(`${baseUrl}/api/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerA.accessToken}`
      },
      body: JSON.stringify({ query: "Kafka Consumer Deduplication ACID", top_k: 4 })
    });
    assert.equal(searchARes.status, 200);
    const searchAJson = (await searchARes.json()) as any;
    assert.ok(searchAJson.results.some((r: any) => r.document_id === ingestJson.document_id));

    const searchBRes = await fetch(`${baseUrl}/api/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerB.accessToken}`
      },
      body: JSON.stringify({ query: "Kafka Consumer Deduplication ACID", top_k: 4 })
    });
    assert.equal(searchBRes.status, 200);
    const searchBJson = (await searchBRes.json()) as any;
    assert.equal(searchBJson.results.length, 0);

    const delBRes = await fetch(`${baseUrl}/api/rag/documents/${encodeURIComponent(ingestJson.document_id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ownerB.accessToken}` }
    });
    assert.equal(delBRes.status, 403);

    const delARes = await fetch(`${baseUrl}/api/rag/documents/${encodeURIComponent(ingestJson.document_id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ownerA.accessToken}` }
    });
    assert.equal(delARes.status, 200);
  });

  it("dispatches transactional email via Google Gmail OAuth2 REST API and detects Gmail SMTP fallback", async () => {
    const { ENV } = await import("../config/env");
    const emailSvc = await import("../services/email.service");

    const origFetch = globalThis.fetch;
    const prevSnapshot = {
      EMAIL_PROVIDER: ENV.EMAIL_PROVIDER,
      EMAIL_FROM: ENV.EMAIL_FROM,
      GMAIL_CLIENT_ID: ENV.GMAIL_CLIENT_ID,
      GMAIL_CLIENT_SECRET: ENV.GMAIL_CLIENT_SECRET,
      GMAIL_REFRESH_TOKEN: ENV.GMAIL_REFRESH_TOKEN,
      GMAIL_APP_PASSWORD: ENV.GMAIL_APP_PASSWORD
    };

    const requests: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    try {
      (ENV as any).EMAIL_PROVIDER = "gmail";
      (ENV as any).EMAIL_FROM = "recruiter-noreply@gmail.com";
      (ENV as any).GMAIL_CLIENT_ID = "";
      (ENV as any).GMAIL_CLIENT_SECRET = "";
      (ENV as any).GMAIL_REFRESH_TOKEN = "";
      (ENV as any).GMAIL_APP_PASSWORD = "abcd-efgh-ijkl-mnop";

      const smtpStatus = emailSvc.getEmailProviderStatus();
      assert.equal(smtpStatus.provider, "gmail_smtp");
      assert.equal(smtpStatus.configured, true);
      assert.equal(smtpStatus.mode, "smtp");

      (ENV as any).EMAIL_PROVIDER = "gmail_api";
      (ENV as any).GMAIL_CLIENT_ID = "test-gmail-client-id.apps.googleusercontent.com";
      (ENV as any).GMAIL_CLIENT_SECRET = "test-gmail-client-secret";
      (ENV as any).GMAIL_REFRESH_TOKEN = "1//04test-refresh-token";
      (ENV as any).GMAIL_APP_PASSWORD = "";

      const apiStatus = emailSvc.getEmailProviderStatus();
      assert.equal(apiStatus.provider, "gmail_api");
      assert.equal(apiStatus.configured, true);
      assert.equal(apiStatus.mode, "http_api");

      globalThis.fetch = (async (input: any, init?: RequestInit) => {
        const url = typeof input === "string" ? input : String(input);
        requests.push({
          url,
          headers: (init?.headers as Record<string, string>) || {},
          body: String(init?.body || "")
        });
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(JSON.stringify({ access_token: "ya29.mock-access-token", expires_in: 3600 }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        }
        if (url === "https://gmail.googleapis.com/gmail/v1/users/me/messages/send") {
          return new Response(JSON.stringify({ id: "gmail-msg-12345", threadId: "thread-1" }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        }
        throw new Error(`Unexpected external fetch URL: ${url}`);
      }) as typeof fetch;

      const result = await emailSvc.dispatchEmail({
        to: "candidate@example.com",
        subject: "Password Recovery Verification Code - Recruiter AI Pro",
        text: "Your code is 84920134",
        html: "<p>Your code is <strong>84920134</strong></p>"
      });

      assert.equal(result.provider, "gmail_api");
      assert.equal(result.messageId, "gmail-msg-12345");
      assert.equal(requests.length, 2);
      assert.equal(requests[0].url, "https://oauth2.googleapis.com/token");
      assert.equal(requests[1].url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
      assert.equal(requests[1].headers.Authorization, "Bearer ya29.mock-access-token");

      const sentPayload = JSON.parse(requests[1].body) as { raw: string };
      const decodedMime = Buffer.from(sentPayload.raw, "base64url").toString("utf8");
      assert.match(decodedMime, /From: Recruiter AI Pro <recruiter-noreply@gmail\.com>/);
      assert.match(decodedMime, /To: candidate@example\.com/);
      assert.match(decodedMime, /Content-Type: multipart\/alternative;/);
    } finally {
      globalThis.fetch = origFetch;
      Object.assign(ENV, prevSnapshot);
    }
  });

  it("redirects browser GET /api/login visits to / and returns 405 Allow: POST for JSON API callers", async () => {
    const htmlRes = await fetch(`${baseUrl}/api/login`, {
      headers: { Accept: "text/html,application/xhtml+xml" },
      redirect: "manual"
    });
    assert.equal(htmlRes.status, 302);
    assert.equal(htmlRes.headers.get("location"), "/");

    const authHtmlRes = await fetch(`${baseUrl}/api/auth/login`, {
      headers: { Accept: "text/html" },
      redirect: "manual"
    });
    assert.equal(authHtmlRes.status, 302);
    assert.equal(authHtmlRes.headers.get("location"), "/");

    const apiRes = await fetch(`${baseUrl}/api/login`, {
      headers: { Accept: "application/json" }
    });
    assert.equal(apiRes.status, 405);
    assert.equal(apiRes.headers.get("allow"), "POST");
    const apiBody = (await apiRes.json()) as any;
    assert.equal(apiBody.error.code, "METHOD_NOT_ALLOWED");
  });

  it("enforces fail-fast production secrets and blocks orphaned unverified registrations when email delivery is unconfigured", async () => {
    // QA-BUG-001: Missing JWT_SECRET in NODE_ENV=production throws [SECURITY FATAL] unless ALLOW_EPHEMERAL_SECRETS=true
    const strictFail = spawnSync(
      process.execPath,
      ["--import", "tsx", "-e", "import './src/server/config/env.ts'"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_ENV: "production",
          JWT_SECRET: "",
          JWT_REFRESH_SECRET: "",
          ALLOW_EPHEMERAL_SECRETS: ""
        },
        encoding: "utf8"
      }
    );
    assert.notEqual(strictFail.status, 0);
    assert.match(`${strictFail.stderr || ""}${strictFail.stdout || ""}`, /SECURITY FATAL/);

    const ephemeralOptIn = spawnSync(
      process.execPath,
      ["--import", "tsx", "-e", "import './src/server/config/env.ts'; console.log('OPT_IN_OK');"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_ENV: "production",
          JWT_SECRET: "",
          JWT_REFRESH_SECRET: "",
          ALLOW_EPHEMERAL_SECRETS: "true"
        },
        encoding: "utf8"
      }
    );
    assert.equal(ephemeralOptIn.status, 0);
    assert.match(ephemeralOptIn.stdout || "", /OPT_IN_OK/);

    // QA-BUG-003: Registration in production without outbound email returns 503 and creates zero orphan rows
    const { ENV } = await import("../config/env");
    const prevEnv = ENV.NODE_ENV;
    (ENV as any).NODE_ENV = "production";
    const orphanEmail = `prod-no-mail-${Date.now()}@example.com`;
    try {
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Production No Mail User",
          email: orphanEmail,
          phoneNumber: "+1 555-902-1122",
          password: "StrongPassword!2026",
          confirmPassword: "StrongPassword!2026",
          agreeTerms: true
        })
      });
      assert.equal(regRes.status, 503);
      const regBody = (await regRes.json()) as any;
      assert.equal(regBody.error.code, "EMAIL_PROVIDER_NOT_CONFIGURED");
      const created = await findUserByEmail(orphanEmail);
      assert.equal(created, null);

      // QA-BUG-002: Unwritable DATABASE_PATH in production fails loudly unless ALLOW_EPHEMERAL_DB_FALLBACK=true
      const prevDbPath = process.env.DATABASE_PATH;
      const blockerFile = path.join(os.tmpdir(), `qa-db-blocker-${Date.now()}.txt`);
      fs.writeFileSync(blockerFile, "not a directory", "utf8");
      try {
        process.env.DATABASE_PATH = path.join(blockerFile, "sub", "prod.db");
        closeDatabase();
        assert.throws(() => getDatabase(), /SQLITE FATAL/);
      } finally {
        process.env.DATABASE_PATH = prevDbPath;
        closeDatabase();
        getDatabase();
        try { fs.rmSync(blockerFile, { force: true }); } catch {}
      }
    } finally {
      (ENV as any).NODE_ENV = prevEnv;
    }
  });

  it("parses real PDF and DOCX uploads end-to-end, persists JD metadata, and supports real rescanning", async () => {
    const { setGeminiClientForTesting } = await import("../services/gemini.service");

    const buildMinimalPdf = (text: string): Buffer => {
      const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      const streamBody = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
      const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, "latin1")} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
      ];
      let pdf = "%PDF-1.4\n";
      const offsets: number[] = [];
      for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "latin1"));
        pdf += obj;
      }
      const xrefOffset = Buffer.byteLength(pdf, "latin1");
      pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (const off of offsets) {
        pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
      }
      pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
      return Buffer.from(pdf, "latin1");
    };

    const crc32 = (buf: Buffer): number => {
      let crc = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        crc ^= buf[i];
        for (let b = 0; b < 8; b++) {
          crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
      }
      return (crc ^ 0xffffffff) >>> 0;
    };

    const buildMinimalDocx = (paragraphs: string[]): Buffer => {
      const contentTypes =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        "</Types>";
      const rels =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        "</Relationships>";
      const bodyXml = paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("");
      const docXml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:body>${bodyXml}</w:body></w:document>`;

      const files = [
        { name: "[Content_Types].xml", data: Buffer.from(contentTypes, "utf8") },
        { name: "_rels/.rels", data: Buffer.from(rels, "utf8") },
        { name: "word/document.xml", data: Buffer.from(docXml, "utf8") }
      ];

      const localChunks: Buffer[] = [];
      const centralChunks: Buffer[] = [];
      let offset = 0;
      for (const f of files) {
        const nameBuf = Buffer.from(f.name, "utf8");
        const crc = crc32(f.data);
        const lfh = Buffer.alloc(30 + nameBuf.length);
        lfh.writeUInt32LE(0x04034b50, 0);
        lfh.writeUInt16LE(20, 4);
        lfh.writeUInt16LE(0, 6);
        lfh.writeUInt16LE(0, 8);
        lfh.writeUInt16LE(0, 10);
        lfh.writeUInt16LE(0, 12);
        lfh.writeUInt32LE(crc, 14);
        lfh.writeUInt32LE(f.data.length, 18);
        lfh.writeUInt32LE(f.data.length, 22);
        lfh.writeUInt16LE(nameBuf.length, 26);
        lfh.writeUInt16LE(0, 28);
        nameBuf.copy(lfh, 30);
        localChunks.push(lfh, f.data);

        const cdh = Buffer.alloc(46 + nameBuf.length);
        cdh.writeUInt32LE(0x02014b50, 0);
        cdh.writeUInt16LE(20, 4);
        cdh.writeUInt16LE(20, 6);
        cdh.writeUInt16LE(0, 8);
        cdh.writeUInt16LE(0, 10);
        cdh.writeUInt16LE(0, 12);
        cdh.writeUInt16LE(0, 14);
        cdh.writeUInt32LE(crc, 16);
        cdh.writeUInt32LE(f.data.length, 20);
        cdh.writeUInt32LE(f.data.length, 24);
        cdh.writeUInt16LE(nameBuf.length, 28);
        cdh.writeUInt16LE(0, 30);
        cdh.writeUInt16LE(0, 32);
        cdh.writeUInt16LE(0, 34);
        cdh.writeUInt16LE(0, 36);
        cdh.writeUInt32LE(0, 38);
        cdh.writeUInt32LE(offset, 42);
        nameBuf.copy(cdh, 46);
        centralChunks.push(cdh);
        offset += lfh.length + f.data.length;
      }
      const centralBuf = Buffer.concat(centralChunks);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(0, 4);
      eocd.writeUInt16LE(0, 6);
      eocd.writeUInt16LE(files.length, 8);
      eocd.writeUInt16LE(files.length, 10);
      eocd.writeUInt32LE(centralBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);
      eocd.writeUInt16LE(0, 20);
      return Buffer.concat([...localChunks, centralBuf, eocd]);
    };

    const user = await registerAndVerifyUser(`real-doc-scan-${Date.now()}@example.com`, "+1 555-777-8899");
    let aiCallCount = 0;
    setGeminiClientForTesting({
      models: {
        generateContent: async () => {
          aiCallCount += 1;
          return {
            text: JSON.stringify({
              atsScore: 84,
              atsMatch: 82,
              targetRole: "Backend Engineer",
              summary: "Solid backend engineering resume.",
              optimizedResumeText: "Revised resume text",
              grammarIssues: [],
              sections: {
                skills: { score: 82, found: ["PostgreSQL", "Docker"], missing: ["Kubernetes"] },
                experience: { score: 85, feedback: "Quantified latency improvements." },
                education: { score: 85, feedback: "CS degree listed." },
                projects: { score: 80, feedback: "Good project depth." },
                formatting: { score: 86, feedback: "Clean structure." }
              },
              suggestions: [
                {
                  id: "s1",
                  title: "Quantify Kubernetes rollout",
                  short: "Add cluster metric",
                  before: "Built PostgreSQL APIs",
                  after: "Built PostgreSQL and Kubernetes APIs cutting p99 by 35%",
                  points: 5
                }
              ]
            })
          };
        }
      }
    } as any);

    try {
      // 1. Real PDF multipart upload with explicit Job Description
      const pdfBuf = buildMinimalPdf(
        "Alex Rivera Backend Engineer Work History Built PostgreSQL and Docker APIs cutting latency 40%."
      );
      const pdfForm = new FormData();
      pdfForm.append("resume", new Blob([new Uint8Array(pdfBuf)], { type: "application/pdf" }), "alex_cv.pdf");
      pdfForm.append("targetRole", "Backend Engineer");
      pdfForm.append("seniorityLevel", "Senior");
      pdfForm.append("jobDescription", "Looking for a Backend Engineer skilled in PostgreSQL, Docker, and Kubernetes.");

      const pdfRes = await fetch(`${baseUrl}/api/scan-resume`, {
        method: "POST",
        headers: { Authorization: `Bearer ${user.accessToken}` },
        body: pdfForm
      });
      assert.equal(pdfRes.status, 200);
      const pdfJson = (await pdfRes.json()) as any;
      assert.ok(pdfJson.parsedText.includes("PostgreSQL"));
      assert.equal(pdfJson.keywordSource, "job_description");
      assert.ok(pdfJson.jobDescription.includes("Kubernetes"));

      // 2. Real DOCX multipart upload without Job Description (role_preset)
      const docxBuf = buildMinimalDocx([
        "Alex Rivera",
        "Work History",
        "- Scaled PostgreSQL and Docker microservices handling 1500 rps.",
        "Core Competencies",
        "PostgreSQL, Docker, TypeScript"
      ]);
      const docxForm = new FormData();
      docxForm.append(
        "resume",
        new Blob([new Uint8Array(docxBuf)], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        }),
        "alex_cv.docx"
      );
      docxForm.append("targetRole", "Backend Engineer");

      const docxRes = await fetch(`${baseUrl}/api/scan-resume`, {
        method: "POST",
        headers: { Authorization: `Bearer ${user.accessToken}` },
        body: docxForm
      });
      assert.equal(docxRes.status, 200);
      const docxJson = (await docxRes.json()) as any;
      assert.ok(docxJson.parsedText.includes("Core Competencies"));
      assert.equal(docxJson.keywordSource, "role_preset");
      assert.ok(docxJson.deterministicMetrics.detectedSections.includes("Experience"));
      assert.ok(docxJson.deterministicMetrics.detectedSections.includes("Skills"));

      // 3. Real rescan of revised plain text persists a new measured scan
      const rescanRes = await fetch(`${baseUrl}/api/scan-resume`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.accessToken}`
        },
        body: JSON.stringify({
          fileName: "alex_cv_revised.txt",
          resumeText:
            "Alex Rivera\nWork History\n- Built PostgreSQL, Docker, and Kubernetes APIs cutting p99 by 35%.\nCore Competencies\nPostgreSQL, Docker, Kubernetes",
          targetRole: "Backend Engineer",
          jobDescription: "Looking for a Backend Engineer skilled in PostgreSQL, Docker, and Kubernetes."
        })
      });
      assert.equal(rescanRes.status, 200);
      assert.equal(aiCallCount, 3);

      const savedList = (await (
        await fetch(`${baseUrl}/api/resumes`, {
          headers: { Authorization: `Bearer ${user.accessToken}` }
        })
      ).json()) as any;
      assert.equal(savedList.resumes.length, 3);
      assert.equal(savedList.resumes[0].analysis.keywordSource, "job_description");
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("preserves originals separately, saves revisions, exports same/converted formats cleanly, reanalyzes saved draft, and isolates files per owner", async () => {
    const JSZip = (await import("jszip")).default;
    const mammoth = (await import("mammoth")).default;
    const { setGeminiClientForTesting } = await import("../services/gemini.service");

    let aiCalls = 0;
    setGeminiClientForTesting({
      models: {
        generateContent: async (args: any) => {
          aiCalls += 1;
          const promptText = String(args?.contents || "");
          const hasK8sAndLatency =
            promptText.includes("Architected") && promptText.includes("Kubernetes");
          return {
            text: JSON.stringify({
              atsScore: hasK8sAndLatency ? 90 : 74,
              atsMatch: hasK8sAndLatency ? 89 : 70,
              targetRole: "Backend Engineer",
              summary: hasK8sAndLatency
                ? "Improved impact metrics and Kubernetes readiness."
                : "Initial scan detected generic Go phrasing.",
              optimizedResumeText: "Optimized text placeholder",
              grammarIssues: hasK8sAndLatency
                ? []
                : [
                    {
                      id: "g-1",
                      category: "Impact",
                      current: "Built Go services for billing.",
                      suggested: "Architected Go & Kubernetes services cutting billing latency by 35%.",
                      reason: "Quantify latency impact."
                    }
                  ],
              sections: {
                skills: {
                  score: hasK8sAndLatency ? 92 : 70,
                  found: hasK8sAndLatency ? ["Go", "PostgreSQL", "Kubernetes"] : ["Go", "PostgreSQL"],
                  missing: hasK8sAndLatency ? [] : ["Kubernetes"]
                },
                experience: { score: hasK8sAndLatency ? 90 : 74, feedback: "Experience checked" },
                education: { score: 85, feedback: "BS CS" },
                projects: { score: 80, feedback: "Good" },
                formatting: { score: 86, feedback: "Clean structure" }
              },
              suggestions: [
                {
                  id: "r-rejected",
                  title: "Rejected claim check",
                  short: "Should stay excluded when rejected",
                  before: "Managed billing jobs.",
                  after: "SHOULD_NEVER_EXPORT_WHEN_REJECTED",
                  points: 4
                }
              ]
            })
          };
        }
      }
    } as any);

    try {
      const owner = await registerAndVerifyUser(`doc-owner-${Date.now()}@example.com`, "+1 555-888-1111");
      const attacker = await registerAndVerifyUser(`doc-attacker-${Date.now()}@example.com`, "+1 555-888-2222");

      // Build valid OOXML DOCX
      const zip = new JSZip();
      zip.file(
        "[Content_Types].xml",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
      );
      zip.file(
        "_rels/.rels",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
      );
      zip.file(
        "word/document.xml",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          '<w:p><w:r><w:t>Jordan Chen</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Experience</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Built Go services for billing.</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Managed billing jobs.</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Skills: Go, PostgreSQL</w:t></w:r></w:p>' +
          "</w:body></w:document>"
      );
      const originalDocxBuffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));

      // 1. Upload original DOCX
      const form = new FormData();
      form.append(
        "resume",
        new Blob([new Uint8Array(originalDocxBuffer)], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        }),
        "jordan_chen.docx"
      );
      form.append("targetRole", "Backend Engineer");

      const uploadRes = await fetch(`${baseUrl}/api/resumes/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.accessToken}` },
        body: form
      });
      assert.equal(uploadRes.status, 200);
      const uploaded = (await uploadRes.json()) as any;
      const resumeId = uploaded.resumeId;
      assert.equal(uploaded.originalFormat, "docx");
      assert.equal(uploaded.hasOriginalFile, true);
      const initialScore = uploaded.atsScore;
      assert.equal(uploaded.baselineAtsScore, initialScore);

      // 2. Save live edited draft with accepted + rejected suggestions
      const editedHtml = uploaded.editorHtml.replace(
        "Built Go services for billing.",
        "Architected Go & Kubernetes services cutting billing latency by 35%."
      );
      const saveRes = await fetch(`${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/document`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          editorHtml: editedHtml,
          saveLabel: "Accepted impact fix",
          suggestionStates: {
            "g-1": {
              status: "accepted",
              customSuggested: "Architected Go & Kubernetes services cutting billing latency by 35%.",
              updatedAt: new Date().toISOString()
            },
            "r-rejected": {
              status: "rejected",
              updatedAt: new Date().toISOString()
            }
          }
        })
      });
      assert.equal(saveRes.status, 200);
      const savedDoc = (await saveRes.json()) as any;
      assert.ok(savedDoc.revisions.length >= 2);
      const rev1Id = savedDoc.revisions[savedDoc.revisions.length - 1].id;

      // 3. Re-analyze the actual saved edited document & verify baseline stays immutable
      const reanalyzeRes = await fetch(`${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/reanalyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({})
      });
      assert.equal(reanalyzeRes.status, 200);
      const reanalyzed = (await reanalyzeRes.json()) as any;
      assert.equal(reanalyzed.baselineAtsScore, initialScore, "Original baseline ATS score must stay immutable");
      assert.ok(reanalyzed.atsScore > initialScore, "Re-analyzed edited document should reflect improved real content");
      assert.equal(reanalyzed.parsedText.includes("Built Go services for billing."), true, "Original extracted content stays separate");

      // 4. Same-format edited DOCX export vs unchanged original DOCX export + optional PDF export
      const exportedEditedRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/export?variant=edited&format=same`,
        { headers: { Authorization: `Bearer ${owner.accessToken}` } }
      );
      assert.equal(exportedEditedRes.status, 200);
      assert.equal(
        exportedEditedRes.headers.get("content-type"),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      const editedBuf = Buffer.from(await exportedEditedRes.arrayBuffer());
      const parsedEditedText = (await mammoth.extractRawText({ buffer: editedBuf })).value;
      assert.ok(parsedEditedText.includes("Architected Go & Kubernetes services cutting billing latency by 35%."));
      assert.equal(parsedEditedText.includes("SHOULD_NEVER_EXPORT_WHEN_REJECTED"), false);

      const exportedOrigRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/export?variant=original`,
        { headers: { Authorization: `Bearer ${owner.accessToken}` } }
      );
      assert.equal(exportedOrigRes.status, 200);
      const origReturnedBuf = Buffer.from(await exportedOrigRes.arrayBuffer());
      assert.equal(Buffer.compare(origReturnedBuf, originalDocxBuffer), 0, "Original file must remain byte-for-byte unchanged");

      const exportedPdfRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/export?variant=edited&format=pdf`,
        { headers: { Authorization: `Bearer ${owner.accessToken}` } }
      );
      assert.equal(exportedPdfRes.status, 200);
      assert.equal(exportedPdfRes.headers.get("content-type"), "application/pdf");
      const pdfBuf = Buffer.from(await exportedPdfRes.arrayBuffer());
      assert.ok(pdfBuf.subarray(0, 5).toString("ascii") === "%PDF-");

      // 5. Restore Revision #1 (Initial Import) and verify content reverts
      const restoreRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}/revisions/${encodeURIComponent(rev1Id)}/restore`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${owner.accessToken}` }
        }
      );
      assert.equal(restoreRes.status, 200);
      const restored = (await restoreRes.json()) as any;
      assert.ok(restored.editorText.includes("Built Go services for billing."));

      // 6. Legacy DOC upload exports honestly as .docx with conversion notice header
      const docMagic = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      const legacyDocBuf = Buffer.concat([
        docMagic,
        Buffer.from("Jordan Chen\nExperience\nBuilt Go APIs and SQL schemas for enterprise payroll tools.\n", "latin1")
      ]);
      const docForm = new FormData();
      docForm.append("resume", new Blob([new Uint8Array(legacyDocBuf)], { type: "application/msword" }), "legacy.doc");
      docForm.append("targetRole", "Backend Engineer");
      const docUploadRes = await fetch(`${baseUrl}/api/resumes/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.accessToken}` },
        body: docForm
      });
      assert.equal(docUploadRes.status, 200);
      const docUploaded = (await docUploadRes.json()) as any;
      assert.equal(docUploaded.originalFormat, "doc");
      assert.equal(docUploaded.defaultExportFormat, "docx");
      assert.equal(docUploaded.convertedFromFormat, "doc");

      const docExportRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(docUploaded.resumeId)}/export?variant=edited&format=same`,
        { headers: { Authorization: `Bearer ${owner.accessToken}` } }
      );
      assert.equal(docExportRes.status, 200);
      assert.equal(docExportRes.headers.get("x-export-converted-from"), "doc");
      assert.equal(docExportRes.headers.get("x-export-format"), "docx");

      // 7. Cross-user access control: attacker receives 404 on every endpoint
      for (const [method, endpoint] of [
        ["GET", `/api/resumes/${encodeURIComponent(resumeId)}`],
        ["PUT", `/api/resumes/${encodeURIComponent(resumeId)}/document`],
        ["GET", `/api/resumes/${encodeURIComponent(resumeId)}/revisions`],
        ["POST", `/api/resumes/${encodeURIComponent(resumeId)}/reanalyze`],
        ["GET", `/api/resumes/${encodeURIComponent(resumeId)}/export?variant=original`],
        ["GET", `/api/resumes/${encodeURIComponent(resumeId)}/export?variant=edited&format=same`]
      ] as const) {
        const res = await fetch(`${baseUrl}${endpoint}`, {
          method,
          headers: {
            Authorization: `Bearer ${attacker.accessToken}`,
            ...(method === "PUT" || method === "POST" ? { "Content-Type": "application/json" } : {})
          },
          ...(method === "PUT" ? { body: JSON.stringify({ editorHtml: "<p>hacked content long enough</p>" }) } : {}),
          ...(method === "POST" ? { body: JSON.stringify({}) } : {})
        });
        assert.equal(res.status, 404, `Expected 404 for cross-user ${method} ${endpoint}, got ${res.status}`);
      }

      // 8. Corrupt upload rejected cleanly + delete cleans up binary storage
      const badPdfForm = new FormData();
      badPdfForm.append("resume", new Blob(["NOT_A_REAL_PDF_CONTENT"], { type: "application/pdf" }), "corrupt.pdf");
      const badPdfRes = await fetch(`${baseUrl}/api/resumes/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.accessToken}` },
        body: badPdfForm
      });
      assert.equal(badPdfRes.status, 400);

      const delRes = await fetch(`${baseUrl}/api/resumes/${encodeURIComponent(resumeId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      });
      assert.equal(delRes.status, 200);
      assert.ok(aiCalls >= 2);
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("supports JD Study Roadmap endpoint, custom interview formats, and RTF upload/export lifecycle", async () => {
    const owner = await registerAndVerifyUser("roadmap_owner@example.com", "+15558899001");
    const { setGeminiClientForTesting } = await import("../services/gemini.service");

    setGeminiClientForTesting({
      models: {
        generateContent: async (args: any) => {
          const prompt = String(args?.contents || "");
          const sys = String(args?.config?.systemInstruction || "");
          if (prompt.includes("study roadmap") || sys.includes("Curriculum Architect")) {
            return {
              text: JSON.stringify({
                roleTitle: "AI Platform Engineer",
                summary: "Study LLM guardrails, streaming pipelines, and Postgres vector indexing.",
                recommendedStudyOrder: ["Streaming LLM APIs", "Evaluation Harnesses"],
                handsOnDrills: ["Build a deterministic JSON-schema evaluator."],
                mustKnowTopics: [
                  {
                    id: "topic-llm",
                    topic: "Deterministic AI Evaluation",
                    priority: "Core",
                    currentTechStandard: "2026 Schema-Enforced Structured Outputs",
                    whyItMatters: "Prevents brittle parsing failures in production.",
                    keyConcepts: ["JSON Schema", "Latency Budgets", "Retry Fallback"],
                    studyChecklist: ["Benchmark p95 token latency"],
                    sampleQuestion: "How do you validate LLM JSON outputs deterministically?",
                    structuredStudyGuide: "Use strict responseSchema with fail-closed validation."
                  }
                ]
              })
            };
          }
          if (sys.includes("custom interview format")) {
            return {
              text: JSON.stringify({
                difficulty: "Expert",
                skills: ["Architecture Pitch", "Trade-off Defense"],
                companyTrends: "Multi-region cloud reliability governance",
                questions: [
                  {
                    id: 1,
                    text: "Walk me through your executive architecture pitch for a multi-region failover.",
                    type: "leadership",
                    expectedFocus: "RTO/RPO & cost trade-offs"
                  }
                ]
              })
            };
          }
          return {
            text: JSON.stringify({
              atsScore: 79,
              atsMatch: 77,
              targetRole: "Backend Engineer",
              summary: "RTF resume evaluated.",
              optimizedResumeText: "Optimized RTF resume.",
              grammarIssues: [],
              sections: {
                skills: { score: 82, found: ["Go", "SQL"], missing: ["Docker"] },
                experience: { score: 80, feedback: "Good" },
                education: { score: 85, feedback: "BS" },
                projects: { score: 78, feedback: "Clean" },
                formatting: { score: 84, feedback: "Readable" }
              },
              suggestions: []
            })
          };
        }
      }
    } as any);

    try {
      // 1. JD Study Roadmap endpoint
      const studyRes = await fetch(`${baseUrl}/api/interviews/study-topics`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          jd: "Build scalable AI Platform APIs with schema validation, streaming, and telemetry.",
          role: "AI Platform Engineer",
          seniorityLevel: "Senior"
        })
      });
      assert.equal(studyRes.status, 200);
      const studyJson = (await studyRes.json()) as any;
      assert.equal(studyJson.success, true);
      assert.equal(studyJson.studyPlan.mustKnowTopics.length, 1);

      // 2. Custom interview style in /api/analyze-jd
      const analyzeCustomRes = await fetch(`${baseUrl}/api/analyze-jd`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          jd: "Lead multi-region cloud reliability and architecture governance for fintech systems.",
          role: "Principal Architect",
          companyName: "FinCloud",
          style: "custom",
          customStyleFocus: "Executive Architecture Pitch",
          difficulty: "Expert",
          persona: "architect",
          interviewerCount: 2,
          useRagContext: false
        })
      });
      assert.equal(analyzeCustomRes.status, 200);
      const customJson = (await analyzeCustomRes.json()) as any;
      assert.equal(customJson.questions[0].type, "leadership");

      // 3. RTF upload -> save edit -> export as RTF
      const sampleRtf = String.raw`{\rtf1\ansi\deff0 {\b Alex Morgan}\par Experience\par Engineered Go and SQL billing pipelines handling 5M events/day.\par Skills: Go, SQL, REST.\par}`;
      const rtfForm = new FormData();
      rtfForm.append("resume", new Blob([sampleRtf], { type: "application/rtf" }), "alex_cv.rtf");
      rtfForm.append("targetRole", "Backend Engineer");
      const uploadRtfRes = await fetch(`${baseUrl}/api/resumes/scan`, {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.accessToken}` },
        body: rtfForm
      });
      assert.equal(uploadRtfRes.status, 200);
      const uploadedRtf = (await uploadRtfRes.json()) as any;
      assert.equal(uploadedRtf.originalFormat, "rtf");
      assert.equal(uploadedRtf.defaultExportFormat, "rtf");

      const saveRtfRes = await fetch(`${baseUrl}/api/resumes/${encodeURIComponent(uploadedRtf.resumeId)}/document`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          editorHtml: "<h1>Alex Morgan</h1><p>Architected resilient Go billing pipelines cutting errors 45%.</p>",
          createRevision: true,
          label: "RTF edit"
        })
      });
      assert.equal(saveRtfRes.status, 200);

      const exportRtfRes = await fetch(
        `${baseUrl}/api/resumes/${encodeURIComponent(uploadedRtf.resumeId)}/export?variant=edited&format=same`,
        { headers: { Authorization: `Bearer ${owner.accessToken}` } }
      );
      assert.equal(exportRtfRes.status, 200);
      assert.equal(exportRtfRes.headers.get("x-export-format"), "rtf");
      const exportedText = await exportRtfRes.text();
      assert.ok(exportedText.startsWith("{\\rtf1"));
      assert.ok(exportedText.includes("Architected resilient Go billing pipelines"));
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("persists Learn-From-Scratch paths, caches generated lessons in SQLite, tracks mastery in analytics, and blocks cross-user access", async () => {
    const owner = await registerAndVerifyUser("learn_owner@example.com", "+15559900112");
    const attacker = await registerAndVerifyUser("learn_attacker@example.com", "+15559900113");
    const { setGeminiClientForTesting } = await import("../services/gemini.service");

    let geminiCalls = 0;
    setGeminiClientForTesting({
      models: {
        generateContent: async (args: any) => {
          geminiCalls += 1;
          const sys = String(args?.config?.systemInstruction || "");
          if (sys.includes("Curriculum Architect")) {
            return {
              text: JSON.stringify({
                topic: "Modern C++ Fundamentals",
                summary: "Learn C++ memory, RAII, and STL containers from zero.",
                modules: [
                  {
                    moduleIndex: 0,
                    title: "Stack Memory & References",
                    objective: "Understand values, stack frames, and references.",
                    prerequisites: [],
                    keyConcepts: ["Stack", "Reference", "Scope"],
                    estimatedMinutes: 20
                  },
                  {
                    moduleIndex: 1,
                    title: "RAII & Unique Pointers",
                    objective: "Safe automatic heap resource cleanup.",
                    prerequisites: ["Stack Memory & References"],
                    keyConcepts: ["RAII", "unique_ptr"],
                    estimatedMinutes: 25
                  }
                ]
              })
            };
          }
          if (sys.includes("Teach ONE focused lesson")) {
            return {
              text: JSON.stringify({
                plainIntuition: "References act as safe aliases bound to existing objects.",
                realWorldAnalogy: "Like a second doorway to the same room.",
                coreBlocks: [
                  {
                    heading: "Pass by Const Reference",
                    explanation: "Avoid copying large objects safely.",
                    exampleCode: "void printUser(const std::string& name);",
                    codeLanguage: "cpp",
                    walkthrough: "const prevents accidental mutation while avoiding copy overhead."
                  }
                ],
                commonMistakes: ["Returning references to destroyed local stack variables"],
                practiceChecks: [
                  {
                    prompt: "Why pass large structs by const reference?",
                    kind: "conceptual",
                    expectedFocus: "Avoid copy overhead while preventing mutation",
                    hint: "Consider both copy cost and safety."
                  }
                ]
              })
            };
          }
          if (sys.includes("Socratic Tutor grading")) {
            return {
              text: JSON.stringify({
                score: 90,
                isCorrect: true,
                conceptGaps: [],
                socraticHint: "Spot on!",
                modelExplanation: "const T& avoids copying and forbids unintended edits."
              })
            };
          }
          return {
            text: "A reference cannot be reseated or null after initialization, unlike a raw pointer."
          };
        }
      }
    } as any);

    try {
      // 1. Create curriculum path
      const createRes = await fetch(`${baseUrl}/api/learn/paths`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          topic: "C++ from zero",
          startingLevel: "absolute_beginner",
          goal: "Learn C++ systems basics"
        })
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as any;
      const pathId = created.path.id;
      assert.equal(created.lessons.length, 2);
      assert.equal(created.path.progressPercent, 0);

      // 2. First module lesson load hits Gemini; second load returns SQLite cache without incrementing geminiCalls
      const callsBeforeFirstLesson = geminiCalls;
      const firstLessonRes = await fetch(`${baseUrl}/api/learn/paths/${encodeURIComponent(pathId)}/modules/0/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({})
      });
      assert.equal(firstLessonRes.status, 200);
      const firstLessonJson = (await firstLessonRes.json()) as any;
      assert.equal(firstLessonJson.cached, false);
      assert.equal(geminiCalls, callsBeforeFirstLesson + 1);
      const lessonId = firstLessonJson.lesson.id;

      const cachedLessonRes = await fetch(`${baseUrl}/api/learn/paths/${encodeURIComponent(pathId)}/modules/0/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({})
      });
      assert.equal(cachedLessonRes.status, 200);
      const cachedLessonJson = (await cachedLessonRes.json()) as any;
      assert.equal(cachedLessonJson.cached, true);
      assert.equal(geminiCalls, callsBeforeFirstLesson + 1);

      // 3. Submit mastery attempt -> updates lesson status to mastered & progressPercent to 50% (1/2 modules)
      const attemptRes = await fetch(`${baseUrl}/api/learn/lessons/${encodeURIComponent(lessonId)}/attempt`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({
          promptIndex: 0,
          promptText: "Why pass large structs by const reference?",
          expectedFocus: "Avoid copy overhead",
          userAnswer: "Passing const T& skips deep copies and prevents mutation."
        })
      });
      assert.equal(attemptRes.status, 200);
      const attemptJson = (await attemptRes.json()) as any;
      assert.equal(attemptJson.attempt.score, 90);
      assert.equal(attemptJson.lesson.status, "mastered");
      assert.equal(attemptJson.path.progressPercent, 50);

      // 4. Ask lesson tutor + check /api/analytics learningSummary
      const tutorRes = await fetch(`${baseUrl}/api/learn/lessons/${encodeURIComponent(lessonId)}/tutor`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${owner.accessToken}`
        },
        body: JSON.stringify({ question: "Reference vs pointer?" })
      });
      assert.equal(tutorRes.status, 200);
      const tutorJson = (await tutorRes.json()) as any;
      assert.ok(tutorJson.answer.includes("cannot be reseated"));

      const analyticsRes = await fetch(`${baseUrl}/api/analytics`, {
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      });
      assert.equal(analyticsRes.status, 200);
      const analyticsJson = (await analyticsRes.json()) as any;
      assert.equal(analyticsJson.learningSummary.activePathsCount, 1);
      assert.equal(analyticsJson.learningSummary.masteredLessonsCount, 1);
      assert.equal(analyticsJson.learningSummary.averageMasteryScore, 90);

      // 5. Cross-user isolation returns 404 on every endpoint
      for (const [method, urlPath] of [
        ["GET", `/api/learn/paths/${encodeURIComponent(pathId)}`],
        ["POST", `/api/learn/paths/${encodeURIComponent(pathId)}/modules/0/generate`],
        ["POST", `/api/learn/lessons/${encodeURIComponent(lessonId)}/attempt`],
        ["POST", `/api/learn/lessons/${encodeURIComponent(lessonId)}/tutor`],
        ["DELETE", `/api/learn/paths/${encodeURIComponent(pathId)}`]
      ] as const) {
        const res = await fetch(`${baseUrl}${urlPath}`, {
          method,
          headers: {
            Authorization: `Bearer ${attacker.accessToken}`,
            ...(method === "POST" ? { "Content-Type": "application/json" } : {})
          },
          ...(urlPath.includes("/attempt")
            ? {
                body: JSON.stringify({
                  promptIndex: 0,
                  promptText: "Hack prompt",
                  userAnswer: "Hack answer"
                })
              }
            : urlPath.includes("/tutor")
            ? { body: JSON.stringify({ question: "Hack Q" }) }
            : method === "POST"
            ? { body: JSON.stringify({}) }
            : {})
        });
        assert.equal(res.status, 404, `Expected 404 for cross-user ${method} ${urlPath}, got ${res.status}`);
      }

      const delRes = await fetch(`${baseUrl}/api/learn/paths/${encodeURIComponent(pathId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${owner.accessToken}` }
      });
      assert.equal(delRes.status, 200);
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("enforces security hardening for health metadata, body limits, auth enumeration, HTML sanitizer, session persistence, and concurrency", async () => {
    // 1. SEC-08: X-Powered-By disabled and public /api/health omits version & emailProvider
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("x-powered-by"), null);
    const healthBody = (await healthRes.json()) as any;
    assert.equal("version" in healthBody, false);
    assert.equal("emailProvider" in healthBody, false);
    assert.equal(healthBody.checks?.database, "ok");
    assert.equal(typeof healthBody.checks?.geminiConfigured, "boolean");

    // 2. SEC-05: Non-resume endpoints enforce 2mb limit, resume upload rejects oversized base64 before decoding
    const oversizedLoginPayload = JSON.stringify({
      email: "oversized@example.com",
      password: "x".repeat(2_300_000)
    });
    const largeNonResumeRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: oversizedLoginPayload
    });
    assert.equal(largeNonResumeRes.status, 413);

    const secUser = await registerAndVerifyUser("sec-hardening@example.com", "+15559880001");
    const hugeBase64 = "A".repeat(15_000_000);
    const hugeScanRes = await fetch(`${baseUrl}/api/resumes/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secUser.accessToken}`
      },
      body: JSON.stringify({
        fileName: "huge.pdf",
        fileType: "application/pdf",
        base64Data: hugeBase64
      })
    });
    assert.equal(hugeScanRes.status, 413);
    const hugeScanJson = (await hugeScanRes.json()) as any;
    assert.equal(hugeScanJson.error.code, "FILE_TOO_LARGE");

    // 3. SEC-02: Uniform duplicate registration error (email vs phone) & wrong password on blocked account
    const dupEmailRes = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Dup Email",
        email: "sec-hardening@example.com",
        phoneNumber: "+15559889999",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
        agreeTerms: true
      })
    });
    const dupPhoneRes = await fetch(`${baseUrl}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Dup Phone",
        email: "unique-sec-email@example.com",
        phoneNumber: "+15559880001",
        password: "StrongPass123!",
        confirmPassword: "StrongPass123!",
        agreeTerms: true
      })
    });
    assert.equal(dupEmailRes.status, 409);
    assert.equal(dupPhoneRes.status, 409);
    const dupEmailJson = (await dupEmailRes.json()) as any;
    const dupPhoneJson = (await dupPhoneRes.json()) as any;
    assert.equal(dupEmailJson.error.code, "REGISTRATION_CONFLICT");
    assert.equal(dupPhoneJson.error.code, "REGISTRATION_CONFLICT");
    assert.equal(dupEmailJson.error.message, dupPhoneJson.error.message);

    // Block user and verify wrong password returns 401 INVALID_CREDENTIALS instead of leaking 403 ACCOUNT_LOCKED
    await updateUserById(secUser.user.id, { accountStatus: "blocked" });
    const blockedWrongPass = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sec-hardening@example.com", password: "WrongPassword999!" })
    });
    assert.equal(blockedWrongPass.status, 401);
    assert.equal(((await blockedWrongPass.json()) as any).error.code, "INVALID_CREDENTIALS");

    const blockedRightPass = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sec-hardening@example.com", password: "StrongPass123!" })
    });
    assert.equal(blockedRightPass.status, 403);
    await updateUserById(secUser.user.id, { accountStatus: "active" });

    // 4. SEC-07: rememberMe=false creates session cookie without Max-Age/Expires & preserves across refresh; >10 sessions pruned
    const sessionLoginRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sec-hardening@example.com",
        password: "StrongPass123!",
        rememberMe: false
      })
    });
    assert.equal(sessionLoginRes.status, 200);
    const loginSetCookies =
      typeof sessionLoginRes.headers.getSetCookie === "function" ? sessionLoginRes.headers.getSetCookie() : [];
    const loginRefreshCookie = loginSetCookies.find((c) => c.startsWith("refresh_token=")) || "";
    assert.ok(loginRefreshCookie.length > 0);
    assert.equal(/Max-Age=/i.test(loginRefreshCookie), false);
    assert.equal(/Expires=/i.test(loginRefreshCookie), false);

    const sessionLoginJson = (await sessionLoginRes.json()) as any;
    const refreshSessionRes = await fetch(`${baseUrl}/api/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: sessionLoginJson.refreshToken })
    });
    assert.equal(refreshSessionRes.status, 200);
    const refreshedSetCookies =
      typeof refreshSessionRes.headers.getSetCookie === "function" ? refreshSessionRes.headers.getSetCookie() : [];
    const refreshedCookie = refreshedSetCookies.find((c) => c.startsWith("refresh_token=")) || "";
    assert.ok(refreshedCookie.length > 0);
    assert.equal(/Max-Age=/i.test(refreshedCookie), false);
    assert.equal(/Expires=/i.test(refreshedCookie), false);

    // Log in 12 times and ensure active sessions never exceed 10
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "sec-hardening@example.com", password: "StrongPass123!" })
      });
      assert.equal(r.status, 200);
    }
    const activeAfterCap = await listActiveSessionsByUserId(secUser.user.id);
    assert.ok(activeAfterCap.length <= 10, `Expected <= 10 active sessions, got ${activeAfterCap.length}`);

    // 5. SEC-04: Nested / obfuscated XSS payloads scrubbed cleanly from HTML editor output
    const { sanitizeEditorHtml } = await import("../services/resumeDocument.service");
    const dirtyHtml = `<scr<script>evil()</script>ipt>alert(1)</script><p style='color:red; text-align:center; font-size:14px' onclick="steal()">Hello <a href="java\tscript:alert(1)">Link</a></p>`;
    const cleanHtml = sanitizeEditorHtml(dirtyHtml);
    assert.equal(/<script/i.test(cleanHtml), false);
    assert.equal(/onclick=/i.test(cleanHtml), false);
    assert.equal(/javascript:/i.test(cleanHtml), false);
    assert.equal(/color\s*:/i.test(cleanHtml), false);
    assert.match(cleanHtml, /text-align:\s*center/);
    assert.match(cleanHtml, /font-size:\s*14px/);
  });

  it("preserves lockout duration across extra failed logins, rejects array verify-email tokens, validates reanalyze payloads, ignores spoofed learn rubrics, and caps concurrent AI quota", async () => {
    // 1. AUD-02: Lockout remains active even if wrong passwords continue arriving during lockout
    const lockUser = await registerAndVerifyUser("lockout-persist@example.com", "+15559880099");
    for (let i = 0; i < 6; i++) {
      const badRes = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "lockout-persist@example.com", password: "WrongPassword123!" })
      });
      assert.equal(badRes.status, 401);
    }
    const lockedRightRes = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "lockout-persist@example.com", password: "StrongPass123!" })
    });
    assert.equal(lockedRightRes.status, 423);
    assert.equal(((await lockedRightRes.json()) as any).error.code, "TEMPORARILY_LOCKED");

    // 2. AUD-16: Array token query string returns clean 400 instead of 500
    const badVerifyRes = await fetch(`${baseUrl}/api/verify-email?token=tok1&token=tok2`);
    assert.equal(badVerifyRes.status, 400);

    // 3. AUD-09: /api/resumes/:id/reanalyze enforces 2mb JSON limit & Zod validation
    const hugeReanalyzeRes = await fetch(`${baseUrl}/api/resumes/nonexistent-id/reanalyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lockUser.accessToken}`
      },
      body: JSON.stringify({ editorHtml: "<p>" + "x".repeat(2_300_000) + "</p>" })
    });
    assert.equal(hugeReanalyzeRes.status, 413);

    const invalidReanalyzeRes = await fetch(`${baseUrl}/api/resumes/nonexistent-id/reanalyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lockUser.accessToken}`
      },
      body: JSON.stringify({ editorHtml: 12345 })
    });
    assert.equal(invalidReanalyzeRes.status, 400);

    // 4. AUD-07 & AUD-08: Authoritative practice rubric + concurrent burst reservation
    const { setGeminiClientForTesting } = await import("../services/gemini.service");
    const learner = await registerAndVerifyUser("rubric-quota@example.com", "+15559880098");
    let lastGradePrompt = "";
    const slowControl: { release?: () => void } = {};
    let slowMode = false;

    setGeminiClientForTesting({
      models: {
        generateContent: async (req: any) => {
          const sys = String(req?.config?.systemInstruction || "");
          const promptText =
            typeof req?.contents === "string" ? req.contents : JSON.stringify(req?.contents || "");
          if (sys.includes("Curriculum Architect")) {
            return {
              text: JSON.stringify({
                topic: "Memory Safety",
                summary: "Understand memory safety from scratch.",
                modules: [
                  {
                    moduleIndex: 0,
                    title: "Ownership",
                    objective: "Master ownership",
                    prerequisites: [],
                    keyConcepts: ["Ownership"],
                    estimatedMinutes: 15
                  }
                ]
              })
            };
          }
          if (sys.includes("Teach ONE focused lesson")) {
            return {
              text: JSON.stringify({
                plainIntuition: "Ownership has one owner.",
                realWorldAnalogy: "One car key.",
                coreBlocks: [
                  {
                    heading: "Single Owner",
                    explanation: "Every allocation has one owner responsible for freeing it.",
                    exampleCode: "let v = vec![1, 2, 3];",
                    codeLanguage: "rust",
                    walkthrough: "Ownership moves cleanly and prevents double-free bugs."
                  }
                ],
                commonMistakes: [],
                practiceChecks: [
                  {
                    prompt: "AUTHORITATIVE_PROMPT_ONLY",
                    kind: "conceptual",
                    expectedFocus: "AUTHORITATIVE_FOCUS_ONLY",
                    hint: "Think about sole ownership."
                  }
                ]
              })
            };
          }
          if (sys.includes("Socratic Tutor grading")) {
            lastGradePrompt = promptText;
            if (slowMode) {
              await new Promise<void>((resolve) => {
                slowControl.release = resolve;
              });
            }
            return {
              text: JSON.stringify({
                score: 88,
                isCorrect: true,
                conceptGaps: [],
                socraticHint: "Good.",
                modelExplanation: "Matches authoritative focus."
              })
            };
          }
          return { text: "OK" };
        }
      }
    } as any);

    try {
      const pathRes = await fetch(`${baseUrl}/api/learn/paths`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${learner.accessToken}` },
        body: JSON.stringify({ topic: "Memory Safety", startingLevel: "absolute_beginner", goal: "Learn" })
      });
      assert.equal(pathRes.status, 201);
      const pathId = ((await pathRes.json()) as any).path.id;

      const lessonRes = await fetch(`${baseUrl}/api/learn/paths/${encodeURIComponent(pathId)}/modules/0/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${learner.accessToken}` },
        body: JSON.stringify({})
      });
      assert.equal(lessonRes.status, 200);
      const lessonId = ((await lessonRes.json()) as any).lesson.id;

      // Attempt with spoofed promptText/expectedFocus; grading must still use authoritative rubric
      const spoofRes = await fetch(`${baseUrl}/api/learn/lessons/${encodeURIComponent(lessonId)}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${learner.accessToken}` },
        body: JSON.stringify({
          promptIndex: 0,
          promptText: "SPOOFED_PROMPT_ATTACK",
          expectedFocus: "SPOOFED_FOCUS_ATTACK",
          userAnswer: "Ownership prevents double free."
        })
      });
      assert.equal(spoofRes.status, 200);
      assert.match(lastGradePrompt, /AUTHORITATIVE_PROMPT_ONLY/);
      assert.match(lastGradePrompt, /AUTHORITATIVE_FOCUS_ONLY/);
      assert.equal(lastGradePrompt.includes("SPOOFED_PROMPT_ATTACK"), false);
      assert.equal(lastGradePrompt.includes("SPOOFED_FOCUS_ATTACK"), false);

      // Concurrent burst: learner has used 3/4 daily quota; 2 simultaneous calls must allow 1 and reject 1 (429)
      slowMode = true;
      const req1 = fetch(`${baseUrl}/api/learn/lessons/${encodeURIComponent(lessonId)}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${learner.accessToken}` },
        body: JSON.stringify({
          promptIndex: 0,
          promptText: "AUTHORITATIVE_PROMPT_ONLY",
          userAnswer: "Attempt A"
        })
      });
      await new Promise((r) => setTimeout(r, 40));
      const req2 = fetch(`${baseUrl}/api/learn/lessons/${encodeURIComponent(lessonId)}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${learner.accessToken}` },
        body: JSON.stringify({
          promptIndex: 0,
          promptText: "AUTHORITATIVE_PROMPT_ONLY",
          userAnswer: "Attempt B"
        })
      });
      const res2 = await req2;
      slowControl.release?.();
      const res1 = await req1;
      const statuses = [res1.status, res2.status].sort();
      assert.deepEqual(statuses, [200, 429]);
    } finally {
      setGeminiClientForTesting(null);
    }
  });

  it("enforces AUTH-01..AUTH-09: idle/absolute timeouts, JWT purpose/sid binding, selective revocation, expired logout, MFA-preserving profile updates, no-store cache, and cookie-only JSON responses", async () => {
    const authMod = await import("../middleware/auth");
    const jwt = (await import("jsonwebtoken")).default;
    const db = getDatabase();

    // 1. AUTH-02: Refresh token is rejected as access token even under matching secrets, sid is mandatory, and empty sid fails step-up
    const forgedRefresh = authMod.signRefreshToken({ userId: "any-user-id" });
    assert.equal(authMod.verifyAccessTokenDetailed(forgedRefresh).ok, false);
    const sidlessAccess = jwt.sign(
      { userId: "any-user-id", email: "x@example.com", role: "candidate", purpose: "access" },
      process.env.JWT_SECRET!,
      { algorithm: "HS256", issuer: "recruiter-ai-pro", audience: "recruiter-ai-pro:access", expiresIn: "15m" }
    );
    const sidlessRes = await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${sidlessAccess}` } });
    assert.equal(sidlessRes.status, 401);
    assert.equal(authMod.verifyStepUpToken(authMod.signStepUpToken("admin-1", undefined), "admin-1", "sess-1"), false);

    // Register user & test AUTH-06/AUTH-07 Cache-Control + cookie-only transport omitting JSON tokens
    const u = await registerAndVerifyUser("auth-audit-user@example.com", "+15559880111", "StrongPass123!");
    const cookieModeLogin = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Auth-Transport": "cookie" },
      body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass123!", rememberMe: false })
    });
    assert.equal(cookieModeLogin.status, 200);
    const cookieModeJson = (await cookieModeLogin.json()) as any;
    assert.equal("accessToken" in cookieModeJson, false);
    assert.equal("refreshToken" in cookieModeJson, false);
    assert.match(cookieModeLogin.headers.get("cache-control") || "", /no-store/);
    const devCookies = extractCookies(cookieModeLogin);

    // AUTH-06: Cache-Control: no-store on GET /api/profile + AUTH-05: rememberMe=false stays ephemeral across password change
    const profRes = await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${u.accessToken}` } });
    assert.equal(profRes.status, 200);
    assert.match(profRes.headers.get("cache-control") || "", /no-store/);

    const ephemeralPwdChange = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Transport": "cookie",
        Cookie: cookieHeader(devCookies),
        "X-CSRF-Token": devCookies.csrf_token || cookieModeJson.csrfToken
      },
      body: JSON.stringify({ currentPassword: "StrongPass123!", newPassword: "StrongPass234!" })
    });
    assert.equal(ephemeralPwdChange.status, 200);
    const pwdCookies = typeof ephemeralPwdChange.headers.getSetCookie === "function"
      ? ephemeralPwdChange.headers.getSetCookie()
      : [];
    const pwdRefreshSetCookie = pwdCookies.find((c) => c.startsWith("refresh_token=")) || "";
    assert.ok(pwdRefreshSetCookie.length > 0);
    assert.equal(/Max-Age=/i.test(pwdRefreshSetCookie), false);

    // AUTH-03: Two healthy devices; revoking Device B then refreshing Device B returns SESSION_REVOKED without killing Device A
    const lA = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass234!" })
    });
    const dA = (await lA.json()) as any;
    const lB = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass234!" })
    });
    const dB = (await lB.json()) as any;
    const decodedB = jwt.decode(dB.accessToken) as { sid: string };

    const sessRes = await fetch(`${baseUrl}/api/sessions`, { headers: { Authorization: `Bearer ${dA.accessToken}` } });
    assert.equal(sessRes.status, 200);
    const sessJson = (await sessRes.json()) as any;
    assert.ok(sessJson.sessions.some((s: any) => s.isCurrent === true));

    const delB = await fetch(`${baseUrl}/api/sessions/${encodeURIComponent(decodedB.sid)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${dA.accessToken}` }
    });
    assert.equal(delB.status, 200);

    const refreshB = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: dB.refreshToken })
    });
    assert.equal(refreshB.status, 401);
    assert.equal(((await refreshB.json()) as any).error.code, "SESSION_REVOKED");

    // Device A MUST still be healthy!
    const stillHealthyA = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${dA.accessToken}` }
    });
    assert.equal(stillHealthyA.status, 200);

    // AUTH-04: Expired accessToken can still call POST /api/logout cleanly to revoke refresh session & clear cookies
    const decodedA = jwt.decode(dA.accessToken) as Record<string, any>;
    const expiredA = jwt.sign(
      { userId: decodedA.userId, email: decodedA.email, role: decodedA.role, sid: decodedA.sid, tokenVersion: decodedA.tokenVersion, purpose: "access" },
      process.env.JWT_SECRET!,
      { algorithm: "HS256", issuer: "recruiter-ai-pro", audience: "recruiter-ai-pro:access", expiresIn: "-5s" }
    );
    const logoutExpRes = await fetch(`${baseUrl}/api/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${expiredA}` },
      body: JSON.stringify({ refreshToken: dA.refreshToken })
    });
    assert.equal(logoutExpRes.status, 200);
    const activeIdsAfterLogoutA = (await listActiveSessionsByUserId(u.user.id)).map((s) => s.id);
    assert.equal(activeIdsAfterLogoutA.includes(decodedA.sid), false);
    const postLogoutRefreshA = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: dA.refreshToken })
    });
    assert.equal(postLogoutRefreshA.status, 401);
    assert.equal(((await postLogoutRefreshA.json()) as any).error.code, "SESSION_REVOKED");

    // AUTH-01 & AUTH-09: Expired session.expiresAt, idle timeout, and passwordResetRequired
    const lExp = await (
      await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass234!" })
      })
    ).json() as any;
    const decExp = jwt.decode(lExp.accessToken) as { sid: string };

    // Idle timeout (>60m inactivity)
    db.prepare("UPDATE sessions SET last_activity_at = ? WHERE id = ?").run(
      new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      decExp.sid
    );
    const idleCheck = await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${lExp.accessToken}` } });
    assert.equal(idleCheck.status, 401);
    assert.equal(((await idleCheck.json()) as any).error.code, "SESSION_IDLE_TIMEOUT");

    // Absolute expiresAt check in requireAuth
    const lAbs = await (
      await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass234!" })
      })
    ).json() as any;
    const decAbs = jwt.decode(lAbs.accessToken) as { sid: string };
    db.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").run(
      new Date(Date.now() - 60_000).toISOString(),
      decAbs.sid
    );
    const absCheck = await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${lAbs.accessToken}` } });
    assert.equal(absCheck.status, 401);
    assert.equal(((await absCheck.json()) as any).error.code, "SESSION_EXPIRED");

    // AUTH-09: passwordResetRequired blocks refreshTokenHandler too
    const lReset = await (
      await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "auth-audit-user@example.com", password: "StrongPass234!" })
      })
    ).json() as any;
    await updateUserById(u.user.id, { passwordResetRequired: true });
    const resetRefreshBlocked = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: lReset.refreshToken })
    });
    assert.equal(resetRefreshBlocked.status, 403);
    assert.equal(((await resetRefreshBlocked.json()) as any).error.code, "PASSWORD_RESET_REQUIRED");
  });
});
