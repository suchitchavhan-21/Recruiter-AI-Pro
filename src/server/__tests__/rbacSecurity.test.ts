import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import bcrypt from "bcryptjs";

process.env.NODE_ENV = "test";
process.env.DATABASE_PATH = ":memory:";
process.env.JWT_SECRET = "rbac-test-jwt-secret-key-32-chars-minimum";
process.env.JWT_REFRESH_SECRET = "rbac-test-refresh-secret-key-32-chars-min";
process.env.INITIAL_SUPER_ADMIN_TOKEN = "Bootstrap-SuperAdmin-Token-Secret-2026!";
process.env.GEMINI_API_KEY = "";
process.env.RATE_LIMIT_MAX_AUTH = "300";

import type * as sqliteMod from "../db/sqlite";
import type * as repoMod from "../db/repository";
import type * as mfaMod from "../security/mfa";

let server: http.Server;
let baseUrl: string;
let getDatabase: typeof sqliteMod.getDatabase;
let closeDatabase: typeof sqliteMod.closeDatabase;
let insertInterview: typeof repoMod.insertInterview;
let listAuditLogs: typeof repoMod.listAuditLogs;
let listActiveSessionsByUserId: typeof repoMod.listActiveSessionsByUserId;
let hashToken: typeof repoMod.hashToken;
let generateUUID: typeof repoMod.generateUUID;
let generateTotpCode: typeof mfaMod.generateTotpCode;

async function registerVerifiedCandidate(email: string, phone: string, password = "StrongPassword123!") {
  const reg = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: email.split("@")[0],
      email,
      phoneNumber: phone,
      password,
      confirmPassword: password,
      agreeTerms: true
    })
  });
  assert.equal(reg.status, 201);
  const regJson = (await reg.json()) as any;
  const verifyToken = new URL(regJson.verificationLink).searchParams.get("token")!;

  const userRow = getDatabase()
    .prepare("SELECT verification_token FROM users WHERE email = ?")
    .get(email.toLowerCase()) as { verification_token: string };
  assert.notEqual(userRow.verification_token, verifyToken, "Verification token must be hashed in SQLite");
  assert.equal(userRow.verification_token, hashToken(verifyToken));

  const verifyRes = await fetch(`${baseUrl}/api/verify-email?token=${encodeURIComponent(verifyToken)}`, {
    redirect: "manual"
  });
  assert.equal(verifyRes.status, 302);

  // Token must be single-use
  const replayVerify = await fetch(`${baseUrl}/api/verify-email?token=${encodeURIComponent(verifyToken)}`, {
    redirect: "manual"
  });
  assert.equal(replayVerify.status, 400);

  return loginAccount(email, password);
}

async function loginAccount(email: string, password = "StrongPassword123!") {
  const res = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const body = (await res.json()) as any;
  return { status: res.status, body };
}

describe("RBAC Multi-Role Security & Hardening Suite", () => {
  before(async () => {
    const [{ createExpressApp }, sqlite, repo, mfa] = await Promise.all([
      import("../app"),
      import("../db/sqlite"),
      import("../db/repository"),
      import("../security/mfa")
    ]);
    getDatabase = sqlite.getDatabase;
    closeDatabase = sqlite.closeDatabase;
    insertInterview = repo.insertInterview;
    listAuditLogs = repo.listAuditLogs;
    listActiveSessionsByUserId = repo.listActiveSessionsByUserId;
    hashToken = repo.hashToken;
    generateUUID = repo.generateUUID;
    generateTotpCode = mfa.generateTotpCode;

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

  it("enforces least privilege across all 6 roles, invitations, MFA, reuse detection, and immutable audit logs", async () => {
    // 1. Bootstrap single initial Super Admin and verify lock-out
    const bootstrapRes = await fetch(`${baseUrl}/api/bootstrap/super-admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bootstrapToken: process.env.INITIAL_SUPER_ADMIN_TOKEN,
        fullName: "Primary Super Admin",
        email: "super@example.com",
        password: "SuperPassword!2026",
        confirmPassword: "SuperPassword!2026"
      })
    });
    assert.equal(bootstrapRes.status, 201);

    const bootstrapStatus = await fetch(`${baseUrl}/api/bootstrap/status`);
    assert.equal(((await bootstrapStatus.json()) as any).initialSetupCompleted, true);

    const superLogin = await loginAccount("super@example.com", "SuperPassword!2026");
    assert.equal(superLogin.status, 200);
    const superToken = superLogin.body.accessToken as string;

    // 2. Super Admin provisions Support Admin, AI/Ops Admin, Security Auditor, and Platform Admin via single-use Invitations
    async function inviteAndActivate(email: string, role: string, password: string) {
      const invRes = await fetch(`${baseUrl}/api/admin/invitations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${superToken}`
        },
        body: JSON.stringify({ email, targetRole: role, reason: `Onboarding ${role}` })
      });
      assert.equal(invRes.status, 201);
      const invJson = (await invRes.json()) as any;
      assert.ok(invJson.inviteToken);

      const acceptRes = await fetch(`${baseUrl}/api/auth/accept-invitation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: invJson.inviteToken,
          fullName: `Role ${role}`,
          password,
          confirmPassword: password
        })
      });
      assert.equal(acceptRes.status, 200);
      const acceptJson = (await acceptRes.json()) as any;
      assert.equal(acceptJson.user.role, role);

      const signedIn = await loginAccount(email, password);
      assert.equal(signedIn.status, 200);
      return signedIn.body as { accessToken: string; refreshToken: string; user: any };
    }

    const support = await inviteAndActivate("support@example.com", "support_admin", "SupportPass!2026");
    const aiOps = await inviteAndActivate("aiops@example.com", "ai_ops_admin", "AiOpsPass!2026");
    const auditor = await inviteAndActivate("auditor@example.com", "security_auditor", "AuditorPass!2026");
    const platform = await inviteAndActivate("platform@example.com", "platform_admin", "PlatformPass!2026");

    const cand1 = await registerVerifiedCandidate("cand1@example.com", "+15557001111");
    const cand2 = await registerVerifiedCandidate("cand2@example.com", "+15557002222");

    // Seed an interview for cand1 so metadata vs private content gating can be tested
    const interviewId = generateUUID();
    await insertInterview({
      id: interviewId,
      userId: cand1.body.user.id,
      company: "Stripe",
      role: "Staff Engineer",
      difficulty: "Expert",
      interviewerCount: 1,
      persona: "architect",
      state: "COMPLETED",
      score: 91,
      timeTaken: "20m",
      questions: [{ id: 1, text: "Design idempotent payments.", type: "technical" }],
      answers: [{ questionId: 1, questionText: "Design idempotent payments.", type: "technical", answerText: "Confidential candidate answer text." }],
      evaluation: { overallRating: "Strong Hire", overallFeedback: "Excellent", strengths: ["Idempotency"], improvements: [] },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // A. Candidate denied across ALL admin endpoints + profile role mass assignment ignored
    assert.equal((await fetch(`${baseUrl}/api/admin/overview`, { headers: { Authorization: `Bearer ${cand1.body.accessToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/users`, { headers: { Authorization: `Bearer ${cand1.body.accessToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: { Authorization: `Bearer ${cand1.body.accessToken}` } })).status, 403);

    const massAssignRes = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cand1.body.accessToken}` },
      body: JSON.stringify({ fullName: "Cand One Updated", role: "super_admin" })
    });
    assert.equal(massAssignRes.status, 200);
    assert.equal(((await massAssignRes.json()) as any).user.role, "candidate");

    // B. Support Admin: masked PII, can suspend candidate, CANNOT delete users/change roles/touch admins/read audit logs
    const supportUsersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${support.accessToken}` }
    });
    assert.equal(supportUsersRes.status, 200);
    const supportUsersJson = (await supportUsersRes.json()) as any;
    assert.equal(supportUsersJson.piiUnmasked, false);
    const candRowMasked = supportUsersJson.users.find((u: any) => u.email === "cand1@example.com");
    assert.ok(candRowMasked.phoneNumber.startsWith("****"), "Support Admin must only see masked phone PII");

    // Hierarchy guard: Support Admin cannot suspend Platform Admin
    const hierarchyBlock = await fetch(`${baseUrl}/api/admin/users/${platform.user.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${support.accessToken}` },
      body: JSON.stringify({ status: "blocked" })
    });
    assert.equal(hierarchyBlock.status, 403);
    assert.equal(((await hierarchyBlock.json()) as any).error.code, "HIERARCHY_VIOLATION");

    // Support Admin denied audit logs, AI config, security config, delete
    assert.equal((await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: { Authorization: `Bearer ${support.accessToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/security`, { headers: { Authorization: `Bearer ${support.accessToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/users/${cand2.body.user.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${support.accessToken}` } })).status, 403);

    // Support Admin can inspect candidate interview metadata, NOT private content
    assert.equal((await fetch(`${baseUrl}/api/admin/interviews`, { headers: { Authorization: `Bearer ${support.accessToken}` } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/admin/interviews/${interviewId}/content?reason=SupportCheck`, { headers: { Authorization: `Bearer ${support.accessToken}` } })).status, 403);

    // C. AI / Operations Admin: can read AI usage, configure AI limits, manage global RAG; CANNOT read users or audit logs
    assert.equal((await fetch(`${baseUrl}/api/admin/ai-usage`, { headers: { Authorization: `Bearer ${aiOps.accessToken}` } })).status, 200);
    const ragUploadRes = await fetch(`${baseUrl}/api/admin/rag/global`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${aiOps.accessToken}` },
      body: JSON.stringify({
        title: "Distributed Systems Rubric",
        content: "Idempotency keys, outbox pattern, bounded retries, and strict backpressure.",
        category: "Architecture"
      })
    });
    assert.equal(ragUploadRes.status, 201);
    assert.equal((await fetch(`${baseUrl}/api/admin/users`, { headers: { Authorization: `Bearer ${aiOps.accessToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: { Authorization: `Bearer ${aiOps.accessToken}` } })).status, 403);

    // D. Security Auditor: read-only audit logs, sessions, security posture; zero write mutations
    assert.equal((await fetch(`${baseUrl}/api/admin/audit-logs`, { headers: { Authorization: `Bearer ${auditor.accessToken}` } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/admin/security`, { headers: { Authorization: `Bearer ${auditor.accessToken}` } })).status, 200);
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/audit-logs/export?format=csv`, { headers: { Authorization: `Bearer ${auditor.accessToken}` } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/security`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${auditor.accessToken}` },
        body: JSON.stringify({ max_failed_logins: 9, reason: "Unauthorized attempt" })
      })).status,
      403
    );

    // E. Platform Admin: sees unmasked PII, can delete candidate, CANNOT assign roles or modify security policy
    const platUsers = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${platform.accessToken}` }
    });
    const platUsersJson = (await platUsers.json()) as any;
    assert.equal(platUsersJson.piiUnmasked, true);
    assert.equal(platUsersJson.users.find((u: any) => u.email === "cand1@example.com").phoneNumber, "+15557001111");
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/users/${cand2.body.user.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${platform.accessToken}` },
        body: JSON.stringify({ role: "super_admin", reason: "Privilege escalation attempt" })
      })).status,
      403
    );

    // F. Super Admin: audited sensitive interview content access, role change revoking old sessions, and last Super Admin protection
    const missingReasonContent = await fetch(`${baseUrl}/api/admin/interviews/${interviewId}/content`, {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert.equal(missingReasonContent.status, 400);

    const auditedContent = await fetch(
      `${baseUrl}/api/admin/interviews/${interviewId}/content?reason=QualityAuditVerification`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    assert.equal(auditedContent.status, 200);
    const auditedJson = (await auditedContent.json()) as any;
    assert.equal(auditedJson.interview.answers[0].answerText, "Confidential candidate answer text.");

    // Role change immediately invalidates existing session/access token for cand2
    const oldCand2Token = cand2.body.accessToken as string;
    const roleChangeRes = await fetch(`${baseUrl}/api/admin/users/${cand2.body.user.id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({ role: "support_admin", reason: "Promoted to support" })
    });
    assert.equal(roleChangeRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: `Bearer ${oldCand2Token}` } })).status, 401);

    // Last Super Admin cannot demote self
    const selfChangeRes = await fetch(`${baseUrl}/api/admin/users/${superLogin.body.user.id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({ role: "candidate", reason: "Self demote" })
    });
    assert.equal(selfChangeRes.status, 400);

    // Refresh token rotation MUST preserve original authTime (never silently extend step-up window)
    const { verifyAccessToken } = await import("../middleware/auth");
    const preRefreshDecoded = verifyAccessToken(superToken);
    await new Promise((r) => setTimeout(r, 1100));
    const refreshedAdminRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: superLogin.body.refreshToken })
    });
    assert.equal(refreshedAdminRes.status, 200);
    const refreshedAdminJson = (await refreshedAdminRes.json()) as any;
    const postRefreshDecoded = verifyAccessToken(refreshedAdminJson.accessToken);
    assert.equal(postRefreshDecoded?.authTime, preRefreshDecoded?.authTime);
    const rotatedSuperToken = refreshedAdminJson.accessToken as string;

    // G. TOTP MFA Setup -> Login Challenge -> Step-Up Verification
    const mfaSetupRes = await fetch(`${baseUrl}/api/admin/me/mfa/setup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rotatedSuperToken}` }
    });
    assert.equal(mfaSetupRes.status, 200);
    const mfaSetupJson = (await mfaSetupRes.json()) as any;
    const validTotp = generateTotpCode(mfaSetupJson.secret);

    const mfaConfirmRes = await fetch(`${baseUrl}/api/admin/me/mfa/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${rotatedSuperToken}` },
      body: JSON.stringify({ code: validTotp })
    });
    assert.equal(mfaConfirmRes.status, 200);

    const mfaLoginPrompt = await loginAccount("super@example.com", "SuperPassword!2026");
    assert.equal(mfaLoginPrompt.status, 200);
    assert.equal(mfaLoginPrompt.body.requiresMfa, true);
    assert.ok(mfaLoginPrompt.body.mfaChallengeToken);

    const mfaCompleteRes = await fetch(`${baseUrl}/api/auth/mfa/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mfaChallengeToken: mfaLoginPrompt.body.mfaChallengeToken,
        code: generateTotpCode(mfaSetupJson.secret)
      })
    });
    assert.equal(mfaCompleteRes.status, 200);
    const mfaSession = (await mfaCompleteRes.json()) as any;
    assert.equal(mfaSession.user.mfaEnabled, true);

    const stepUpRes = await fetch(`${baseUrl}/api/admin/me/step-up`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${mfaSession.accessToken}` },
      body: JSON.stringify({
        password: "SuperPassword!2026",
        mfaCode: generateTotpCode(mfaSetupJson.secret)
      })
    });
    assert.equal(stepUpRes.status, 200);
    const stepUpJson = (await stepUpRes.json()) as any;
    assert.ok(stepUpJson.stepUpToken);
    const superStepUpToken = stepUpJson.stepUpToken as string;

    // H. Refresh-Token Reuse Detection revokes entire session family
    const staleRefresh = cand1.body.refreshToken as string;
    const rotate1 = await fetch(`${baseUrl}/api/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: staleRefresh })
    });
    assert.equal(rotate1.status, 200);
    const freshRefresh = ((await rotate1.json()) as any).refreshToken as string;

    // Replay the already-rotated token
    const replayRes = await fetch(`${baseUrl}/api/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: staleRefresh })
    });
    assert.equal(replayRes.status, 401);
    assert.equal(((await replayRes.json()) as any).error.code, "REFRESH_TOKEN_REUSE_DETECTED");

    // Fresh token must also now be revoked!
    assert.equal((await listActiveSessionsByUserId(cand1.body.user.id)).length, 0);
    const afterCompromiseRes = await fetch(`${baseUrl}/api/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: freshRefresh })
    });
    assert.equal(afterCompromiseRes.status, 401);

    // I. Append-only Audit Log DB triggers & logged events check
    const auditEvents = await listAuditLogs({ limit: 200 });
    assert.ok(auditEvents.some((e) => e.action === "SENSITIVE_INTERVIEW_CONTENT_ACCESSED"));
    assert.ok(auditEvents.some((e) => e.action === "REFRESH_TOKEN_REUSE_DETECTED"));
    assert.ok(auditEvents.some((e) => e.action === "AUTHZ_DENIED"));
    assert.ok(auditEvents.some((e) => e.action === "USER_ROLE_CHANGED"));
    assert.ok(auditEvents.some((e) => e.action === "AUDIT_LOGS_EXPORTED"));

    assert.throws(() => {
      getDatabase().exec("DELETE FROM admin_audit_logs;");
    }, /cannot be deleted/i);
    assert.throws(() => {
      getDatabase().exec("UPDATE admin_audit_logs SET action = 'TAMPERED';");
    }, /append-only/i);

    // Verify bcrypt cost check exists safely for newly created admin
    const row = getDatabase().prepare("SELECT password_hash FROM users WHERE email = 'super@example.com'").get() as { password_hash: string };
    assert.ok(await bcrypt.compare("SuperPassword!2026", row.password_hash));

    // J. SEC-03 Regression: Hierarchy checks for delegated admin mutations & invitation revocation
    // Super Admin delegates admin:invite + roles:assign to platform_admin; platform_admin STILL cannot tamper with peer/self rank
    const delegateRes = await fetch(`${baseUrl}/api/admin/roles/platform_admin/permissions`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${mfaSession.accessToken}`,
        "X-Step-Up-Token": superStepUpToken
      },
      body: JSON.stringify({
        permissions: [
          "admin:access",
          "overview:read",
          "users:read",
          "users:pii_read",
          "users:suspend",
          "users:delete",
          "users:reset_password",
          "roles:read",
          "roles:assign",
          "admin:invite",
          "sessions:read",
          "sessions:revoke",
          "security:read",
          "ai:read",
          "rag:read",
          "rag:manage",
          "candidates:metadata_read",
          "system:health_read"
        ],
        reason: "Delegate invitation and role assignment within lower hierarchy"
      })
    });
    assert.equal(delegateRes.status, 200);
    const refreshedPlatform = await loginAccount("platform@example.com", "PlatformPass!2026");
    assert.equal(refreshedPlatform.status, 200);

    const peerInviteRes = await fetch(`${baseUrl}/api/admin/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${refreshedPlatform.body.accessToken}` },
      body: JSON.stringify({ email: "peer-platform@example.com", targetRole: "platform_admin", reason: "Lateral test" })
    });
    assert.equal(peerInviteRes.status, 403);
    assert.equal(((await peerInviteRes.json()) as any).error.code, "ESCALATION_BLOCKED");

    const selfRolePermRes = await fetch(`${baseUrl}/api/admin/roles/platform_admin/permissions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${refreshedPlatform.body.accessToken}` },
      body: JSON.stringify({ permissions: ["admin:access", "overview:read"], reason: "Self role edit attempt" })
    });
    assert.equal(selfRolePermRes.status, 403);
    assert.equal(((await selfRolePermRes.json()) as any).error.code, "HIERARCHY_VIOLATION");

    const supportAssignRes = await fetch(`${baseUrl}/api/admin/users/${support.user.id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${refreshedPlatform.body.accessToken}` },
      body: JSON.stringify({ role: "platform_admin", reason: "Cross-admin mutation attempt" })
    });
    assert.equal(supportAssignRes.status, 403);
    assert.equal(((await supportAssignRes.json()) as any).error.code, "HIERARCHY_VIOLATION");

    const lateralAssignRes = await fetch(`${baseUrl}/api/admin/users/${cand1.body.user.id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${refreshedPlatform.body.accessToken}` },
      body: JSON.stringify({ role: "platform_admin", reason: "Lateral promotion attempt on candidate" })
    });
    assert.equal(lateralAssignRes.status, 403);
    assert.equal(((await lateralAssignRes.json()) as any).error.code, "ESCALATION_BLOCKED");

    // Existing candidate session MUST be revoked when candidate accepts an admin role invitation
    const candidatePreInvite = await registerVerifiedCandidate("elevate-me@example.com", "+15557009999");
    const preInviteToken = candidatePreInvite.body.accessToken as string;
    const elevateInviteRes = await fetch(`${baseUrl}/api/admin/invitations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${mfaSession.accessToken}`,
        "X-Step-Up-Token": superStepUpToken
      },
      body: JSON.stringify({
        email: "elevate-me@example.com",
        targetRole: "support_admin",
        reason: "Promote existing candidate"
      })
    });
    assert.equal(elevateInviteRes.status, 201);
    const elevateInviteJson = (await elevateInviteRes.json()) as any;
    const acceptElevateRes = await fetch(`${baseUrl}/api/auth/accept-invitation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: elevateInviteJson.inviteToken,
        fullName: "Elevated Support",
        password: "NewElevatedPass!2026",
        confirmPassword: "NewElevatedPass!2026"
      })
    });
    assert.equal(acceptElevateRes.status, 200);
    // Pre-elevation candidate JWT must immediately fail with 401
    const staleCandCheck = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${preInviteToken}` }
    });
    assert.equal(staleCandCheck.status, 401);

    // K. AUD-03 & AUD-10: Active-MFA admin cannot overwrite MFA setup without X-Admin-Step-Up; last super_admin cannot self-delete
    const reSetupNoStepUp = await fetch(`${baseUrl}/api/admin/me/mfa/setup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${mfaSession.accessToken}` }
    });
    assert.equal(reSetupNoStepUp.status, 403);
    assert.equal(((await reSetupNoStepUp.json()) as any).error.code, "STEP_UP_REQUIRED");

    const deleteLastSuper = await fetch(`${baseUrl}/api/account`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${mfaSession.accessToken}` }
    });
    assert.equal(deleteLastSuper.status, 409);
    assert.equal(((await deleteLastSuper.json()) as any).error.code, "LAST_SUPER_ADMIN_PROTECTED");

    // L. AUTH-05: MFA-enabled admin cannot change password via PUT /api/profile without valid MFA code
    const pwdNoMfa = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${mfaSession.accessToken}` },
      body: JSON.stringify({ currentPassword: "SuperPassword!2026", newPassword: "SuperPassword!2027" })
    });
    assert.equal(pwdNoMfa.status, 403);
    assert.equal(((await pwdNoMfa.json()) as any).error.code, "MFA_CODE_REQUIRED");

    const pwdWithMfa = await fetch(`${baseUrl}/api/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${mfaSession.accessToken}` },
      body: JSON.stringify({
        currentPassword: "SuperPassword!2026",
        newPassword: "SuperPassword!2027",
        mfaCode: generateTotpCode(mfaSetupJson.secret)
      })
    });
    assert.equal(pwdWithMfa.status, 200);
  });
});
