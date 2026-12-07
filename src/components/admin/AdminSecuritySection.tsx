import React, { useState, useEffect } from "react";
import { ShieldAlert, LogOut, Lock } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, ReasonPromptState } from "./AdminShared";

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
  onSavePolicy: (patch: { require_admin_mfa: boolean; max_failed_logins: number; lockout_minutes: number; reason: string }) => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [requireMfa, setRequireMfa] = useState(Boolean(policy?.require_admin_mfa));
  const [maxFailed, setMaxFailed] = useState(policy?.max_failed_logins ?? 5);
  const [lockoutMins, setLockoutMins] = useState(policy?.lockout_minutes ?? 15);

  useEffect(() => {
    if (policy) {
      setRequireMfa(policy.require_admin_mfa);
      setMaxFailed(policy.max_failed_logins);
      setLockoutMins(policy.lockout_minutes);
    }
  }, [policy]);

  const canConfigure = hasAdminPermission(currentUser, "security:configure");
  const canRevoke = hasAdminPermission(currentUser, "sessions:revoke");

  return (
    <div className="space-y-6">
      {posture && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
            <span className="text-xs font-mono text-[var(--text-muted)]">Admin MFA Coverage</span>
            <p className="text-xl font-semibold text-[var(--text-primary)] tabular-nums mt-1">
              {posture.adminsWithMfa} / {posture.totalAdmins}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
            <span className="text-xs font-mono text-[var(--text-muted)]">Failed Logins (24h)</span>
            <p className="text-xl font-semibold text-[var(--text-primary)] tabular-nums mt-1">
              {posture.failedLogins24h}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
            <span className="text-xs font-mono text-[var(--text-muted)]">Denied Authz (24h)</span>
            <p className="text-xl font-semibold text-[var(--warning)] tabular-nums mt-1">
              {posture.deniedAuthz24h}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
            <span className="text-xs font-mono text-[var(--text-muted)]">Reuse Alerts (7d)</span>
            <p className="text-xl font-semibold text-[var(--negative)] tabular-nums mt-1">
              {posture.tokenReuseAlerts7d}
            </p>
          </div>
        </div>
      )}

      {policy && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>Security Policy Controls</span>
            </h3>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              Bootstrap Locked: {policy.initial_setup_completed ? "Yes" : "Pending"} · DB Reset Env: {policy.dbResetEnabledInEnv ? "Enabled" : "Blocked"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[var(--text-primary)]">Require Admin MFA for Critical Ops</span>
              <input
                type="checkbox"
                disabled={!canConfigure}
                checked={requireMfa}
                onChange={(e) => setRequireMfa(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1">
              <label htmlFor="sec-max-failed" className="text-[var(--text-muted)] font-mono">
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
                className="w-full h-8 px-2 rounded bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)]"
              />
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1">
              <label htmlFor="sec-lockout-mins" className="text-[var(--text-muted)] font-mono">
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
                className="w-full h-8 px-2 rounded bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)]"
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
                className="h-9 px-4 rounded-lg btn-primary text-xs font-medium cursor-pointer"
              >
                Save Security Policy
              </button>
            </div>
          )}
        </div>
      )}

      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--accent-ink)]" />
          <span>Tracked Authentication Sessions ({sessions.length})</span>
        </h3>
        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[var(--text-primary)]">{s.userEmail}</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)] font-mono text-[11px]">
                    {s.userRole}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                      s.isActive
                        ? "border-[var(--positive)]/40 text-[var(--positive)]"
                        : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                    }`}
                  >
                    {s.isActive ? "Active" : s.revokeReason || "Closed"}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-[var(--text-muted)]">
                  {s.browser} · {s.operatingSystem} ({s.device}) · IP {s.ipAddress} · Login {formatDisplayDateTime(s.loginTime)}
                </p>
              </div>
              {s.isActive && canRevoke && (
                <button
                  type="button"
                  onClick={() => onRevokeSession(s.id)}
                  className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
