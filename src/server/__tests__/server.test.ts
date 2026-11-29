import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";

// Configure isolated in-memory SQLite and test secrets BEFORE importing app modules
process.env.NODE_ENV = "test";
process.env.DATABASE_PATH = ":memory:";
process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-at-least-32-chars";
process.env.ADMIN_PASSCODE = "TestAdminPasscode2026!";
process.env.GEMINI_API_KEY = "";
process.env.AI_DAILY_USER_LIMIT = "4";
process.env.RATE_LIMIT_MAX_AUTH = "200";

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

  it("enforces admin passcode audit logging, rate limits, reset confirmation, and sanitized user payloads", async () => {
    const candidate = await registerAndVerifyUser("admin-test@example.com", "+1 555-300-0001");
    const target = await registerAndVerifyUser("target-user@example.com", "+1 555-300-0002");

    // Failed passcode attempt returns 403 and writes audit log
    const badPassRes = await fetch(`${baseUrl}/api/admin/passcode`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ passcode: "wrong-passcode" })
    });
    assert.equal(badPassRes.status, 403);

    // Valid passcode elevates role and writes audit log
    const goodPassRes = await fetch(`${baseUrl}/api/admin/passcode`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ passcode: process.env.ADMIN_PASSCODE })
    });
    assert.equal(goodPassRes.status, 200);

    const logs = await listAuditLogs();
    assert.ok(logs.some((l) => l.action === "ADMIN_PASSCODE_FAILED"));
    assert.ok(logs.some((l) => l.action === "ADMIN_ROLE_ELEVATED"));

    // Status toggle validates enum and omits passwordHash
    const badStatusRes = await fetch(`${baseUrl}/api/admin/users/${target.user.id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ status: "superuser" })
    });
    assert.equal(badStatusRes.status, 400);

    const goodStatusRes = await fetch(`${baseUrl}/api/admin/users/${target.user.id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ status: "inactive" })
    });
    assert.equal(goodStatusRes.status, 200);
    const statusBody = (await goodStatusRes.json()) as any;
    assert.equal(statusBody.user.accountStatus, "inactive");
    assert.equal(statusBody.user.passwordHash, undefined);

    // Admin DB reset requires explicit confirmation string
    const unconfirmedResetRes = await fetch(`${baseUrl}/api/admin/reset`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({})
    });
    assert.equal(unconfirmedResetRes.status, 400);
    const unconfirmedData = (await unconfirmedResetRes.json()) as any;
    assert.equal(unconfirmedData.error.code, "CONFIRMATION_REQUIRED");

    // Rate limit kicks in after 5 attempts on /api/admin/passcode
    for (let i = 0; i < 4; i++) {
      await fetch(`${baseUrl}/api/admin/passcode`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${candidate.accessToken}`
        },
        body: JSON.stringify({ passcode: "wrong" })
      });
    }
    const throttledRes = await fetch(`${baseUrl}/api/admin/passcode`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidate.accessToken}`
      },
      body: JSON.stringify({ passcode: "wrong" })
    });
    assert.equal(throttledRes.status, 429);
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

  it("enables WAL mode and migrates legacy JSON data when opening a file-backed SQLite database", async () => {
    const tempDbPath = path.join(os.tmpdir(), `recruiter-ai-wal-test-${Date.now()}.db`);
    const prevDbPath = process.env.DATABASE_PATH;
    try {
      closeDatabase();
      process.env.DATABASE_PATH = tempDbPath;
      const fileDb = getDatabase();
      const modeRow = fileDb.prepare("PRAGMA journal_mode;").get() as { journal_mode: string };
      assert.equal(modeRow.journal_mode.toLowerCase(), "wal");

      const usersRow = fileDb.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
      assert.ok(usersRow.count >= 1, "Expected legacy JSON users to migrate into empty file-backed SQLite DB");
    } finally {
      closeDatabase();
      process.env.DATABASE_PATH = prevDbPath;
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
    assert.equal(patchResumeRes.status, 200);
    const patchResumeBody = (await patchResumeRes.json()) as any;
    assert.equal(patchResumeBody.resume.atsScore, 93);
    assert.equal(patchResumeBody.resume.matchScore, 95);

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

  it("supports forgot-password and single-use reset-password with session revocation", async () => {
    const email = "reset-flow@example.com";
    const initialPass = "InitialPass123!";
    const updatedPass = "UpdatedPass456!";
    const account = await registerAndVerifyUser(email, "+1 555-700-0001", initialPass);

    // Unknown email returns 200 without revealing account existence or issuing token
    const unknownRes = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody-here@example.com" })
    });
    assert.equal(unknownRes.status, 200);
    const unknownBody = (await unknownRes.json()) as any;
    assert.equal(unknownBody.success, true);
    assert.equal(unknownBody.resetToken, undefined);
    assert.equal(unknownBody.resetLink, undefined);

    // Known email issues resetToken & resetLink in non-SMTP dev/test mode
    const forgotRes = await fetch(`${baseUrl}/api/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    assert.equal(forgotRes.status, 200);
    const forgotBody = (await forgotRes.json()) as any;
    assert.equal(forgotBody.success, true);
    assert.ok(typeof forgotBody.resetToken === "string" && forgotBody.resetToken.length >= 32);
    assert.ok(typeof forgotBody.resetLink === "string" && forgotBody.resetLink.includes(forgotBody.resetToken));

    // Reset password succeeds
    const resetRes = await fetch(`${baseUrl}/api/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: forgotBody.resetToken,
        password: updatedPass,
        confirmPassword: updatedPass
      })
    });
    assert.equal(resetRes.status, 200);

    // Reusing the same reset token fails
    const replayRes = await fetch(`${baseUrl}/api/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: forgotBody.resetToken,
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
});
