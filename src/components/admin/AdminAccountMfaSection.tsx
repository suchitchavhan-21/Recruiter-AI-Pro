import React, { useState } from "react";
import { ShieldCheck, KeyRound } from "lucide-react";

export interface MyAdminSecurityUI {
  userId: string;
  email: string;
  role: string;
  roleTitle: string;
  permissions: string[];
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  freshAuthRemainingSeconds: number;
}

export function AdminAccountMfaSection({
  security,
  stepUpActive,
  onInitializeMfa,
  onConfirmMfa,
  onDisableMfa,
  onOpenStepUp
}: {
  security: MyAdminSecurityUI | null;
  stepUpActive: boolean;
  onInitializeMfa: () => Promise<{ secret: string; otpauthUri: string; recoveryCodes: string[] } | null>;
  onConfirmMfa: (code: string) => Promise<void>;
  onDisableMfa: (password: string, code: string) => Promise<void>;
  onOpenStepUp: () => void;
}) {
  const [setupData, setSetupData] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [disablePwd, setDisablePwd] = useState("");
  const [disableCode, setDisableCode] = useState("");

  if (!security) {
    return (
      <div className="p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-muted)]">
        Loading administrator security profile...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>My Administrator Security &amp; TOTP MFA</span>
            </h3>
            <p className="text-xs font-mono text-[var(--text-muted)] mt-1">
              Role: {security.roleTitle} ({security.role}) · Step-up window:{" "}
              {stepUpActive || security.freshAuthRemainingSeconds > 0 ? "Verified" : "Verification required on critical ops"}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStepUp}
            className="h-9 px-3.5 rounded-lg btn-secondary text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Re-authenticate Now</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-primary)]">
              TOTP Multi-Factor Authentication
            </span>
            <span
              className={`px-2 py-0.5 rounded font-mono border ${
                security.mfaEnabled
                  ? "border-[var(--positive)]/40 text-[var(--positive)]"
                  : "border-[var(--warning)]/40 text-[var(--warning)]"
              }`}
            >
              {security.mfaEnabled ? `Enabled (${security.recoveryCodesRemaining} recovery codes left)` : "Not Enrolled"}
            </span>
          </div>

          {!security.mfaEnabled && !setupData && (
            <button
              type="button"
              onClick={async () => {
                const res = await onInitializeMfa();
                if (res) setSetupData(res);
              }}
              className="h-9 px-4 rounded-lg btn-primary text-xs font-medium cursor-pointer"
            >
              Set Up Authenticator TOTP
            </button>
          )}

          {setupData && (
            <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)] text-xs">
              <p className="text-[var(--text-secondary)]">
                Add this secret to Google Authenticator / 1Password / Authy, save your recovery codes offline, then enter a 6-digit code to activate:
              </p>
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] font-mono break-all text-[var(--accent-ink)]">
                Secret: {setupData.secret}
              </div>
              <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-secondary)]">
                Recovery Codes: {setupData.recoveryCodes.join(" · ")}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onConfirmMfa(confirmCode);
                  setSetupData(null);
                  setConfirmCode("");
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  required
                  pattern="\d{6}"
                  value={confirmCode}
                  onChange={(e) => setConfirmCode(e.target.value)}
                  placeholder="Enter 6-digit TOTP code"
                  className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] font-mono text-xs text-[var(--text-primary)]"
                />
                <button type="submit" className="h-9 px-4 rounded-lg btn-primary text-xs font-medium cursor-pointer">
                  Confirm &amp; Activate MFA
                </button>
              </form>
            </div>
          )}

          {security.mfaEnabled && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onDisableMfa(disablePwd, disableCode);
                setDisablePwd("");
                setDisableCode("");
              }}
              className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-2 text-xs"
            >
              <input
                type="password"
                required
                value={disablePwd}
                onChange={(e) => setDisablePwd(e.target.value)}
                placeholder="Current password"
                className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="6-digit TOTP code"
                className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] font-mono text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs cursor-pointer"
              >
                Disable MFA
              </button>
            </form>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-mono text-[var(--text-muted)]">
            Granted RBAC Permissions ({security.permissions.length})
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {security.permissions.map((perm) => (
              <span
                key={perm}
                className="px-2 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-secondary)]"
              >
                {perm}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
