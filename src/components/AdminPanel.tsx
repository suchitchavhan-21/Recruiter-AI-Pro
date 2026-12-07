import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  LayoutDashboard,
  Users,
  Shield,
  Lock,
  ScrollText,
  Sparkles,
  FileText,
  Server,
  KeyRound
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { UserProfile, UserRole } from "../types";
import { hasAdminPermission, ReasonModal, ReasonPromptState, StepUpModal } from "./admin/AdminShared";
import {
  AdminOverviewSection,
  AdminOverviewData,
  SecurityHighlights,
  WorkspaceActivityItem
} from "./admin/AdminOverviewSection";
import { AdminUsersSection, AdminUserRow } from "./admin/AdminUsersSection";
import {
  AdminRolesSection,
  RoleRecordUI,
  PermissionMetaUI,
  InvitationRowUI
} from "./admin/AdminRolesSection";
import {
  AdminSecuritySection,
  AdminSessionRowUI,
  SecurityPolicyUI,
  SecurityPostureUI
} from "./admin/AdminSecuritySection";
import { AdminAuditLogsSection, AdminAuditLogRowUI } from "./admin/AdminAuditLogsSection";
import { AdminAiRagSection, AiUsageDataUI, RagAdminDataUI } from "./admin/AdminAiRagSection";
import {
  AdminCandidatesSection,
  AdminSystemSettingsSection,
  AdminInterviewMetaUI,
  AdminResumeMetaUI,
  SystemHealthUI
} from "./admin/AdminCandidatesSystemSection";
import { AdminAccountMfaSection, MyAdminSecurityUI } from "./admin/AdminAccountMfaSection";

interface AdminPanelProps {
  currentUser: UserProfile;
}

type AdminSubTab =
  | "overview"
  | "users"
  | "roles"
  | "security"
  | "audit"
  | "ai_rag"
  | "candidates"
  | "system"
  | "my_security";

export default function AdminPanel({ currentUser }: AdminPanelProps) {
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Security & step-up state
  const [stepUpToken, setStepUpToken] = useState("");
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpSubmitting, setStepUpSubmitting] = useState(false);
  const [stepUpError, setStepUpError] = useState("");
  const [pendingRetry, setPendingRetry] = useState<((token: string) => Promise<void>) | null>(null);

  // Reason prompt modal state
  const [reasonPrompt, setReasonPrompt] = useState<ReasonPromptState | null>(null);
  const [reasonSubmitting, setReasonSubmitting] = useState(false);

  // Section states
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [securityHighlights, setSecurityHighlights] = useState<SecurityHighlights | null>(null);
  const [activities, setActivities] = useState<WorkspaceActivityItem[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [piiUnmasked, setPiiUnmasked] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");

  const [roles, setRoles] = useState<RoleRecordUI[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionMetaUI[]>([]);
  const [invitations, setInvitations] = useState<InvitationRowUI[]>([]);

  const [sessions, setSessions] = useState<AdminSessionRowUI[]>([]);
  const [posture, setPosture] = useState<SecurityPostureUI | null>(null);
  const [securityPolicy, setSecurityPolicy] = useState<SecurityPolicyUI | null>(null);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRowUI[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditResultFilter, setAuditResultFilter] = useState("");

  const [aiData, setAiData] = useState<AiUsageDataUI | null>(null);
  const [ragData, setRagData] = useState<RagAdminDataUI | null>(null);

  const [interviews, setInterviews] = useState<AdminInterviewMetaUI[]>([]);
  const [resumes, setResumes] = useState<AdminResumeMetaUI[]>([]);
  const [inspectedContent, setInspectedContent] = useState<{
    type: "interview" | "resume";
    title: string;
    payload: any;
  } | null>(null);

  const [systemHealth, setSystemHealth] = useState<SystemHealthUI | null>(null);
  const [platformSettings, setPlatformSettings] = useState<{
    maintenance_mode: boolean;
    allow_registration: boolean;
  } | null>(null);

  const [mySecurity, setMySecurity] = useState<MyAdminSecurityUI | null>(null);

  const visibleTabs = useMemo(() => {
    const tabs: Array<{ id: AdminSubTab; label: string; icon: React.ComponentType<any>; allowed: boolean }> = [
      { id: "overview", label: "Overview", icon: LayoutDashboard, allowed: hasAdminPermission(currentUser, "overview:read") },
      { id: "users", label: "Users", icon: Users, allowed: hasAdminPermission(currentUser, "users:read") },
      { id: "roles", label: "Roles & Invites", icon: Shield, allowed: hasAdminPermission(currentUser, "roles:read") || hasAdminPermission(currentUser, "admin:invite") },
      { id: "security", label: "Security & Sessions", icon: Lock, allowed: hasAdminPermission(currentUser, "security:read") || hasAdminPermission(currentUser, "sessions:read") },
      { id: "audit", label: "Audit Logs", icon: ScrollText, allowed: hasAdminPermission(currentUser, "audit:read") },
      { id: "ai_rag", label: "AI & RAG", icon: Sparkles, allowed: hasAdminPermission(currentUser, "ai:read") || hasAdminPermission(currentUser, "rag:read") },
      { id: "candidates", label: "Candidates", icon: FileText, allowed: hasAdminPermission(currentUser, "candidates:metadata_read") },
      { id: "system", label: "System & Settings", icon: Server, allowed: hasAdminPermission(currentUser, "system:health_read") || hasAdminPermission(currentUser, "platform:configure") },
      { id: "my_security", label: "My MFA", icon: KeyRound, allowed: true }
    ];
    return tabs.filter((t) => t.allowed);
  }, [currentUser]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeSubTab) && visibleTabs.length > 0) {
      setActiveSubTab(visibleTabs[0].id);
    }
  }, [visibleTabs, activeSubTab]);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}, overrideStepUp?: string): Promise<Response> => {
      const headers = new Headers(init.headers || {});
      const token = overrideStepUp || stepUpToken;
      if (token && !headers.has("X-Admin-Step-Up")) {
        headers.set("X-Admin-Step-Up", token);
      }
      return apiFetch(url, { ...init, headers });
    },
    [stepUpToken]
  );

  const executeWithStepUp = useCallback(
    async (actionFn: (overrideToken?: string) => Promise<Response>, onSuccess: (data: any) => Promise<void> | void) => {
      setError("");
      setNotice("");
      const res = await actionFn();
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 && data?.error?.code === "STEP_UP_REQUIRED") {
        setStepUpError("");
        setPendingRetry(() => async (freshToken: string) => {
          const retryRes = await actionFn(freshToken);
          const retryData = await retryRes.json().catch(() => ({}));
          if (!retryRes.ok) {
            throw new Error(retryData?.error?.message || "Administrative action failed.");
          }
          await onSuccess(retryData);
        });
        setStepUpOpen(true);
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error?.message || "Administrative request failed.");
      }
      await onSuccess(data);
    },
    []
  );

  const loadConsoleData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const requests: Array<Promise<void>> = [];

      requests.push(
        adminFetch("/api/admin/me/security").then(async (res) => {
          if (res.ok) {
            const json = await res.json();
            setMySecurity(json.security || null);
          }
        })
      );

      if (hasAdminPermission(currentUser, "overview:read")) {
        requests.push(
          adminFetch("/api/admin/overview").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setOverview(json.overview || null);
              setSecurityHighlights(json.securityHighlights || null);
            }
          }),
          adminFetch("/api/admin/activities?limit=50&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setActivities(Array.isArray(json.activities) ? json.activities : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "users:read")) {
        const params = new URLSearchParams({ limit: "50", offset: "0" });
        if (userSearch) params.set("search", userSearch);
        if (userRoleFilter) params.set("role", userRoleFilter);
        if (userStatusFilter) params.set("status", userStatusFilter);
        requests.push(
          adminFetch(`/api/admin/users?${params.toString()}`).then(async (res) => {
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody?.error?.message || "Failed to load users.");
            }
            const json = await res.json();
            setUsers(Array.isArray(json.users) ? json.users : []);
            setUsersTotal(typeof json.total === "number" ? json.total : 0);
            setPiiUnmasked(Boolean(json.piiUnmasked));
          })
        );
      }

      if (hasAdminPermission(currentUser, "roles:read")) {
        requests.push(
          adminFetch("/api/admin/roles").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setRoles(Array.isArray(json.roles) ? json.roles : []);
              setPermissionCatalog(Array.isArray(json.permissionCatalog) ? json.permissionCatalog : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "admin:invite")) {
        requests.push(
          adminFetch("/api/admin/invitations").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setInvitations(Array.isArray(json.invitations) ? json.invitations : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "sessions:read")) {
        requests.push(
          adminFetch("/api/admin/sessions?limit=50&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setSessions(Array.isArray(json.sessions) ? json.sessions : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "security:read")) {
        requests.push(
          adminFetch("/api/admin/security").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setPosture(json.posture || null);
              setSecurityPolicy(json.policy || null);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "audit:read")) {
        const params = new URLSearchParams({ limit: "100", offset: "0" });
        if (auditSearch) params.set("search", auditSearch);
        if (auditResultFilter) params.set("result", auditResultFilter);
        requests.push(
          adminFetch(`/api/admin/audit-logs?${params.toString()}`).then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setAuditLogs(Array.isArray(json.logs) ? json.logs : []);
              setAuditTotal(typeof json.total === "number" ? json.total : 0);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "ai:read")) {
        requests.push(
          adminFetch("/api/admin/ai-usage?days=7").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setAiData({ geminiConfigured: json.geminiConfigured, config: json.config, summary: json.summary });
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "rag:read")) {
        requests.push(
          adminFetch("/api/admin/rag?limit=50&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setRagData({ pythonService: json.pythonService, corpus: json.corpus });
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "candidates:metadata_read")) {
        requests.push(
          adminFetch("/api/admin/interviews?limit=50").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setInterviews(Array.isArray(json.interviews) ? json.interviews : []);
            }
          }),
          adminFetch("/api/admin/resumes?limit=50").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setResumes(Array.isArray(json.resumes) ? json.resumes : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "system:health_read")) {
        requests.push(
          adminFetch("/api/admin/system-health").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setSystemHealth(json.health || null);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "platform:configure")) {
        requests.push(
          adminFetch("/api/admin/settings").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setPlatformSettings(json.settings || null);
            }
          })
        );
      }

      await Promise.all(requests);
    } catch (err: any) {
      setError(err?.message || "Unable to fetch administrative controls.");
    } finally {
      setLoading(false);
    }
  }, [adminFetch, currentUser, userSearch, userRoleFilter, userStatusFilter, auditSearch, auditResultFilter]);

  useEffect(() => {
    void loadConsoleData();
  }, [loadConsoleData]);

  const handleStepUpSubmit = async (password: string, mfaCode?: string) => {
    setStepUpSubmitting(true);
    setStepUpError("");
    try {
      const res = await apiFetch("/api/admin/me/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, ...(mfaCode ? { mfaCode } : {}) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.stepUpToken) {
        throw new Error(data?.error?.message || "Re-authentication failed.");
      }
      setStepUpToken(data.stepUpToken);
      setStepUpOpen(false);
      if (pendingRetry) {
        const fn = pendingRetry;
        setPendingRetry(null);
        await fn(data.stepUpToken);
      } else {
        setNotice("Identity confirmed for elevated operations (valid 10 minutes).");
      }
    } catch (err: any) {
      setStepUpError(err?.message || "Step-up verification failed.");
    } finally {
      setStepUpSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--warning)] flex items-center justify-center shrink-0">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-medium text-[var(--text-primary)]">Administrator Console</h2>
              <span className="px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--accent-ink)]">
                {currentUser.roleTitle || currentUser.role}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] font-mono mt-0.5">
              Authenticated as {currentUser.email} · Least-privilege RBAC &amp; append-only auditing active
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadConsoleData()}
          disabled={loading}
          className="h-9 px-4 btn-secondary rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
          <span>Refresh Console</span>
        </button>
      </div>

      {/* Role-scoped module navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`h-9 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] shadow-sm"
                  : "bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs font-mono">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span className="break-all">{notice}</span>
        </div>
      )}

      {activeSubTab === "overview" && (
        <AdminOverviewSection overview={overview} highlights={securityHighlights} activities={activities} />
      )}

      {activeSubTab === "users" && (
        <AdminUsersSection
          currentUser={currentUser}
          users={users}
          total={usersTotal}
          piiUnmasked={piiUnmasked}
          search={userSearch}
          roleFilter={userRoleFilter}
          statusFilter={userStatusFilter}
          busyUserId={busyUserId}
          onSearchChange={setUserSearch}
          onRoleFilterChange={setUserRoleFilter}
          onStatusFilterChange={setUserStatusFilter}
          onRequestReason={setReasonPrompt}
          onStatusChange={async (userId, status) => {
            setBusyUserId(userId);
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/status`,
                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) },
                    t
                  ),
                async (data) => {
                  setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, accountStatus: status } : u)));
                  setNotice(data.message || `Account status updated to ${status}.`);
                }
              );
            } catch (err: any) {
              setError(err?.message || "Status update failed.");
            } finally {
              setBusyUserId(null);
            }
          }}
          onForceReset={async (userId, _email, reason) => {
            setBusyUserId(userId);
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) },
                    t
                  ),
                async (data) => {
                  setNotice(
                    data.resetLink ? `${data.message} Recovery Link: ${data.resetLink}` : data.message
                  );
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed to initiate password reset.");
            } finally {
              setBusyUserId(null);
            }
          }}
          onRevokeSessions={async (userId, _email, reason) => {
            setBusyUserId(userId);
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) },
                    t
                  ),
                async (data) => {
                  setNotice(data.message || "All sessions revoked.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Session revocation failed.");
            } finally {
              setBusyUserId(null);
            }
          }}
          onAssignRole={async (userId, _email, role: UserRole, reason: string) => {
            setBusyUserId(userId);
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/role`,
                    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, reason }) },
                    t
                  ),
                async (data) => {
                  setNotice(data.message || "Role updated.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Role update failed.");
            } finally {
              setBusyUserId(null);
            }
          }}
          onDeleteUser={async (userId, email, reason) => {
            setBusyUserId(userId);
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/users/${encodeURIComponent(userId)}`,
                    { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) },
                    t
                  ),
                async () => {
                  setUsers((prev) => prev.filter((u) => u.id !== userId));
                  setNotice(`Removed user ${email}.`);
                }
              );
            } catch (err: any) {
              setError(err?.message || "User removal failed.");
            } finally {
              setBusyUserId(null);
            }
          }}
        />
      )}

      {activeSubTab === "roles" && (
        <AdminRolesSection
          currentUser={currentUser}
          roles={roles}
          permissionCatalog={permissionCatalog}
          invitations={invitations}
          onRequestReason={setReasonPrompt}
          onSaveRolePermissions={async (roleKey, permissions, reason) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/roles/${encodeURIComponent(roleKey)}/permissions`,
                    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permissions, reason }) },
                    t
                  ),
                async () => {
                  setNotice(`Saved permissions for ${roleKey}.`);
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed updating permissions.");
            }
          }}
          onCreateInvite={async (email, targetRole, reason) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    "/api/admin/invitations",
                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, targetRole, reason }) },
                    t
                  ),
                async (data) => {
                  setNotice(
                    data.inviteLink
                      ? `Invitation created for ${email}. Dev link: ${data.inviteLink}`
                      : `Administrator invitation sent to ${email}.`
                  );
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed creating invitation.");
            }
          }}
          onRevokeInvite={async (id) => {
            try {
              await executeWithStepUp(
                (t) => adminFetch(`/api/admin/invitations/${encodeURIComponent(id)}`, { method: "DELETE" }, t),
                async () => {
                  setNotice("Invitation revoked.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed revoking invitation.");
            }
          }}
        />
      )}

      {activeSubTab === "security" && (
        <AdminSecuritySection
          currentUser={currentUser}
          posture={posture}
          policy={securityPolicy}
          sessions={sessions}
          onRequestReason={setReasonPrompt}
          onSavePolicy={async (patch) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    "/api/admin/security",
                    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) },
                    t
                  ),
                async () => {
                  setNotice("Security policy updated.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed saving security policy.");
            }
          }}
          onRevokeSession={async (sessionId) => {
            try {
              await executeWithStepUp(
                (t) => adminFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }, t),
                async () => {
                  setNotice("Session revoked.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed revoking session.");
            }
          }}
        />
      )}

      {activeSubTab === "audit" && (
        <AdminAuditLogsSection
          currentUser={currentUser}
          logs={auditLogs}
          total={auditTotal}
          search={auditSearch}
          resultFilter={auditResultFilter}
          onSearchChange={setAuditSearch}
          onResultFilterChange={setAuditResultFilter}
          onExport={async (format) => {
            try {
              await executeWithStepUp(
                (t) => adminFetch(`/api/admin/audit-logs/export?format=${format}`, {}, t),
                async (data) => {
                  setNotice(`Audit logs exported (${format.toUpperCase()}) · ${data?.count ?? auditLogs.length} entries recorded in audit log.`);
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Audit export failed.");
            }
          }}
        />
      )}

      {activeSubTab === "ai_rag" && (
        <AdminAiRagSection
          currentUser={currentUser}
          aiData={aiData}
          ragData={ragData}
          onRequestReason={setReasonPrompt}
          onSaveAiConfig={async (cfg) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    "/api/admin/ai-config",
                    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cfg) },
                    t
                  ),
                async () => {
                  setNotice("AI operational settings updated.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed updating AI config.");
            }
          }}
          onIngestGlobalRag={async (doc) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    "/api/admin/rag/global",
                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(doc) },
                    t
                  ),
                async () => {
                  setNotice(`Global document "${doc.title}" indexed.`);
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed ingesting global RAG document.");
            }
          }}
          onDeleteRagDoc={async (docId) => {
            try {
              await executeWithStepUp(
                (t) => adminFetch(`/api/admin/rag/${encodeURIComponent(docId)}`, { method: "DELETE" }, t),
                async () => {
                  setNotice("RAG document removed.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed deleting RAG document.");
            }
          }}
        />
      )}

      {activeSubTab === "candidates" && (
        <AdminCandidatesSection
          currentUser={currentUser}
          interviews={interviews}
          resumes={resumes}
          inspectedContent={inspectedContent}
          onClearInspected={() => setInspectedContent(null)}
          onRequestReason={setReasonPrompt}
          onInspectInterview={async (id, reason) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/interviews/${encodeURIComponent(id)}/content?reason=${encodeURIComponent(reason)}`,
                    {},
                    t
                  ),
                async (data) => {
                  setInspectedContent({
                    type: "interview",
                    title: `${data.interview.company} — ${data.interview.role}`,
                    payload: data.interview
                  });
                  setNotice("Audited interview access logged.");
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed reading interview content.");
            }
          }}
          onInspectResume={async (id, reason) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    `/api/admin/resumes/${encodeURIComponent(id)}/content?reason=${encodeURIComponent(reason)}`,
                    {},
                    t
                  ),
                async (data) => {
                  setInspectedContent({
                    type: "resume",
                    title: data.resume.resumeName,
                    payload: data.resume
                  });
                  setNotice("Audited resume content access logged.");
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed reading resume content.");
            }
          }}
        />
      )}

      {activeSubTab === "system" && (
        <AdminSystemSettingsSection
          currentUser={currentUser}
          health={systemHealth}
          settings={platformSettings}
          onRequestReason={setReasonPrompt}
          onSaveSettings={async (patch) => {
            try {
              await executeWithStepUp(
                (t) =>
                  adminFetch(
                    "/api/admin/settings",
                    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) },
                    t
                  ),
                async () => {
                  setNotice("Platform settings saved.");
                  await loadConsoleData();
                }
              );
            } catch (err: any) {
              setError(err?.message || "Failed saving platform settings.");
            }
          }}
        />
      )}

      {activeSubTab === "my_security" && (
        <AdminAccountMfaSection
          security={mySecurity}
          stepUpActive={Boolean(stepUpToken)}
          onOpenStepUp={() => {
            setStepUpError("");
            setPendingRetry(null);
            setStepUpOpen(true);
          }}
          onInitializeMfa={async () => {
            try {
              const res = await adminFetch("/api/admin/me/mfa/setup", { method: "POST" });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.error?.message || "Failed initializing MFA setup.");
              return { secret: data.secret, otpauthUri: data.otpauthUri, recoveryCodes: data.recoveryCodes };
            } catch (err: any) {
              setError(err?.message || "MFA initialization failed.");
              return null;
            }
          }}
          onConfirmMfa={async (code) => {
            try {
              const res = await adminFetch("/api/admin/me/mfa/confirm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code })
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.error?.message || "Invalid verification code.");
              if (data.stepUpToken) setStepUpToken(data.stepUpToken);
              setNotice(data.message || "TOTP MFA enabled.");
              await loadConsoleData();
            } catch (err: any) {
              setError(err?.message || "MFA activation failed.");
            }
          }}
          onDisableMfa={async (password, code) => {
            try {
              const res = await adminFetch("/api/admin/me/mfa/disable", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password, code })
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.error?.message || "Failed disabling MFA.");
              setNotice(data.message || "MFA disabled.");
              await loadConsoleData();
            } catch (err: any) {
              setError(err?.message || "Failed disabling MFA.");
            }
          }}
        />
      )}

      <StepUpModal
        open={stepUpOpen}
        mfaEnabled={mySecurity?.mfaEnabled ?? currentUser.mfaEnabled}
        isSubmitting={stepUpSubmitting}
        error={stepUpError}
        onClose={() => {
          setStepUpOpen(false);
          setPendingRetry(null);
        }}
        onConfirm={handleStepUpSubmit}
      />

      <ReasonModal
        prompt={
          reasonPrompt
            ? {
                ...reasonPrompt,
                onSubmit: async (reason) => {
                  setReasonSubmitting(true);
                  try {
                    await reasonPrompt.onSubmit(reason);
                    setReasonPrompt(null);
                  } finally {
                    setReasonSubmitting(false);
                  }
                }
              }
            : null
        }
        isSubmitting={reasonSubmitting}
        onClose={() => setReasonPrompt(null)}
      />
    </div>
  );
}
