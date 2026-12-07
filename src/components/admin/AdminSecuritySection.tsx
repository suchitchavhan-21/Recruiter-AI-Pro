import React, { useState, useEffect } from "react";
import { ShieldAlert, LogOut, Lock, KeyRound, AlertTriangle, ShieldCheck } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, TableColumn } from "./AdminShared";

export interface AdminSessionRowUI {
  id: string;
  userId: string;
  userEmail: string;
  userRole: string;
  userName: string;
  device: string;
  browser: string;
  operatingSystem: string;
  ipAddress: string;
  loginTime: string;
  isActive: boolean;
  revokeReason?: string;
}

export interface SecurityPostureUI {
  totalAdmins: number;
  adminsWithMfa: number;
  lockedAccounts: number;
  passwordResetPending: number;
  failedLogins24h: number;
  deniedAuthz24h: number;
  tokenReuseAlerts7d: number;
  pendingInvitations: number;
}

export interface SecurityPolicyUI {
  require_admin_mfa: boolean;
  max_failed_logins: number;
  lockout_minutes: number;
  initial_setup_completed: boolean;
  dbResetEnabledInEnv: boolean;
}

export function AdminSecuritySection({
  currentUser,
  posture,
  policy,
  sessions,
  onSavePolicy,
  onRevokeSession,
  onRequestReason
}: {
  currentUser: UserProfile;
  posture: SecurityPostureUI | null;
  policy: SecurityPolicyUI | null;
  sessions: AdminSessionRowUI[];
  onSavePolicy: (patch: {
    require_admin_mfa: boolean;
    max_failed_logins: number;
    lockout_minutes: number;
    reason: string;
  }) => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [requireMfa, setRequireMfa] = useState(Boolean(policy?.require_admin_mfa));
  const [maxFailed, setMaxFailed] = useState(policy?.max_failed_logins ?? 5);
  const [lockoutMins, setLockoutMins] = useState(policy?.lockout_minutes ?? 15);
  const [sessionFilter, setSessionFilter] = useState("");

  useEffect(() => {
    if (policy) {
      setRequireMfa(policy.require_admin_mfa);
      setMaxFailed(policy.max_failed_logins);
      setLockoutMins(policy.lockout_minutes);
    }
  }, [policy]);

  const canConfigure = hasAdminPermission(currentUser, "security:configure");
  const canRevoke = hasAdminPermission(currentUser, "sessions:revoke");

  const filteredSessions = sessions.filter((s) => {
    if (!sessionFilter.trim()) return true;
    const q = sessionFilter.toLowerCase();
    return (
      s.userEmail.toLowerCase().includes(q) ||
      s.userRole.toLowerCase().includes(q) ||
      s.ipAddress.toLowerCase().includes(q) ||
      s.browser.toLowerCase().includes(q)
    );
  });

  const sessionColumns: TableColumn<AdminSessionRowUI>[] = [
    {
      key: "userEmail",
      label: "Account",
      sortable: true,
      sortValue: (s) => s.userEmail,
      render: (s) => (
        <div>
          <span className="font-mono text-[#F4F7FC]">{s.userEmail}</span>
          <p className="text-[11px] font-mono text-[#6E7F9B]">{s.userName}</p>
        </div>
      )
    },
    {
      key: "userRole",
      label: "Role",
      sortable: true,
      sortValue: (s) => s.userRole,
      render: (s) => (
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${s.userRole === "candidate" ? "neural-blue-pill" : "neural-gold-pill"}`}>
          {s.userRole}
        </span>
      )
    },
    {
      key: "device",
      label: "Client / IP",
      render: (s) => (
        <span className="text-[11px] font-mono text-[#A2AEC1]">
          {s.browser} · {s.operatingSystem} ({s.device}) · {s.ipAddress}
        </span>
      )
    },
    {
      key: "isActive",
      label: "State",
      sortable: true,
      sortValue: (s) => (s.isActive ? 1 : 0),
      render: (s) => (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-mono border ${
            s.isActive
              ? "bg-[rgba(52,211,153,0.12)] border-[rgba(52,211,153,0.34)] text-[#34D399]"
              : "bg-[rgba(148,179,232,0.08)] border-[rgba(148,179,232,0.18)] text-[#A2AEC1]"
          }`}
        >
          {s.isActive ? "Active" : s.revokeReason || "Closed"}
        </span>
      )
    },
    {
      key: "loginTime",
      label: "Issued",
      sortable: true,
      sortValue: (s) => s.loginTime,
      render: (s) => (
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
          {formatDisplayDateTime(s.loginTime)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (s) =>
        s.isActive && canRevoke ? (
          <button
            type="button"
            onClick={() => onRevokeSession(s.id)}
            className="h-8 px-2.5 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Revoke</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-[#6E7F9B]">—</span>
        )
    }
  ];

  return (
    <div className="space-y-6 neural-enter">
      {posture && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <NeuralStatCard
            label="Admin MFA Coverage"
            value={`${posture.adminsWithMfa} / ${posture.totalAdmins}`}
            sub={`${posture.pendingInvitations} pending invitations`}
            icon={ShieldCheck}
            tone="emerald"
          />
          <NeuralStatCard
            label="Failed Logins (24h)"
            value={posture.failedLogins24h}
            sub={`${posture.lockedAccounts} currently locked`}
            icon={KeyRound}
            tone="blue"
          />
          <NeuralStatCard
            label="Denied Authz (24h)"
            value={posture.deniedAuthz24h}
            sub={`${posture.passwordResetPending} reset required`}
            icon={ShieldAlert}
            tone="gold"
          />
          <NeuralStatCard
            label="Token Reuse Alerts (7d)"
            value={posture.tokenReuseAlerts7d}
            sub="Family revocation triggers"
            icon={AlertTriangle}
            tone={posture.tokenReuseAlerts7d > 0 ? "rose" : "emerald"}
          />
        </div>
      )}

      {policy && (
        <div className="neural-glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-[#F4F7FC] flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#60A5FA]" />
                <span>Security Policy Configuration</span>
              </h3>
              <p className="text-xs text-[#A2AEC1] mt-0.5">
                Bootstrap Locked: {policy.initial_setup_completed ? "Yes" : "Pending"} · DB Reset Env:{" "}
                {policy.dbResetEnabledInEnv ? "Enabled" : "Blocked"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="p-3.5 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[#F4F7FC]">Require Admin MFA for Critical Ops</span>
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={requireMfa}
                onChange={(e) => setRequireMfa(e.target.checked)}
                className="w-4 h-4 accent-[#3B82F6]"
              />
            </label>
            <div className="p-3.5 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] space-y-1.5">
              <label htmlFor="sec-max-failed" className="text-[#A2AEC1] font-mono text-[11px] block">
                Max Failed Logins Before Lockout
              </label>
              <input
                id="sec-max-failed"
                type="number"
                min={3}
                max={20}
                disabled={!canConfigure}
                value={maxFailed}
                onChange={(e) => setMaxFailed(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg neural-input text-xs"
              />
            </div>
            <div className="p-3.5 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] space-y-1.5">
              <label htmlFor="sec-lockout-mins" className="text-[#A2AEC1] font-mono text-[11px] block">
                Account Lockout Duration (Minutes)
              </label>
              <input
                id="sec-lockout-mins"
                type="number"
                min={1}
                max={120}
                disabled={!canConfigure}
                value={lockoutMins}
                onChange={(e) => setLockoutMins(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg neural-input text-xs"
              />
            </div>
          </div>

          {canConfigure && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  onRequestReason({
                    title: "Update Security Policy",
                    description: "Confirm changes to MFA and lockout threshold security settings.",
                    confirmLabel: "Apply Security Policy",
                    onSubmit: (reason) =>
                      onSavePolicy({
                        require_admin_mfa: requireMfa,
                        max_failed_logins: maxFailed,
                        lockout_minutes: lockoutMins,
                        reason
                      })
                  })
                }
                className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer"
              >
                Save Security Policy
              </button>
            </div>
          )}
        </div>
      )}

      <NeuralDataTable
        title="Tracked Authentication Sessions"
        subtitle="Active and historical refresh session families across accounts"
        icon={Lock}
        rows={filteredSessions}
        columns={sessionColumns}
        rowKey={(s) => s.id}
        searchValue={sessionFilter}
        onSearchChange={setSessionFilter}
        searchPlaceholder="Filter email, IP, role..."
        defaultSortKey="loginTime"
        defaultSortDir="desc"
      />
    </div>
  );
}
