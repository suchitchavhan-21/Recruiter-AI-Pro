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
      <div className="neural-glass-card rounded-2xl p-6 text-xs font-mono text-[#A2AEC1]">
        Loading administrator security profile...
      </div>
    );
  }

  return (
    <div className="space-y-6 neural-enter">
      <div className="neural-glass-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-[#F4F7FC] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
              <span>My Administrator Security &amp; TOTP MFA</span>
            </h3>
            <p className="text-xs font-mono text-[#A2AEC1] mt-1">
              Role: <span className="text-[#E5C158]">{security.roleTitle}</span> ({security.role}) · Step-up window:{" "}
              {stepUpActive || security.freshAuthRemainingSeconds > 0
                ? "Verified"
                : "Verification required on critical ops"}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStepUp}
            className="h-9 px-4 rounded-xl neural-btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#E5C158]" />
            <span>Re-authenticate Now</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#F4F7FC]">TOTP Multi-Factor Authentication</span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] border ${
                security.mfaEnabled
                  ? "bg-[rgba(52,211,153,0.12)] border-[rgba(52,211,153,0.34)] text-[#34D399]"
                  : "bg-[rgba(229,193,88,0.12)] border-[rgba(229,193,88,0.34)] text-[#E5C158]"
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
              className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer"
            >
              Set Up Authenticator TOTP
            </button>
          )}

          {setupData && (
            <div className="space-y-3 pt-3 border-t border-[rgba(148,179,232,0.12)] text-xs">
              <p className="text-[#A2AEC1]">
                Add this secret to Google Authenticator / 1Password / Authy, store recovery codes offline, then confirm with a 6-digit code:
              </p>
              <div className="p-3 rounded-xl bg-[#050914] border border-[rgba(96,165,250,0.32)] font-mono break-all text-[#60A5FA]">
                Secret: {setupData.secret}
              </div>
              <div className="p-3 rounded-xl bg-[#050914] border border-[rgba(148,179,232,0.14)] font-mono text-[11px] text-[#E5C158]">
                Recovery Codes: {setupData.recoveryCodes.join(" · ")}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onConfirmMfa(confirmCode);
                  setSetupData(null);
                  setConfirmCode("");
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  required
                  pattern="\d{6}"
                  value={confirmCode}
                  onChange={(e) => setConfirmCode(e.target.value)}
                  placeholder="Enter 6-digit TOTP code"
                  className="h-9 px-3 rounded-xl neural-input font-mono text-xs"
                />
                <button type="submit" className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer">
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
              className="pt-3 border-t border-[rgba(148,179,232,0.12)] flex flex-wrap items-center gap-2 text-xs"
            >
              <input
                type="password"
                required
                value={disablePwd}
                onChange={(e) => setDisablePwd(e.target.value)}
                placeholder="Current password"
                className="h-9 px-3 rounded-xl neural-input text-xs"
              />
              <input
                type="text"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="6-digit TOTP code"
                className="h-9 px-3 rounded-xl neural-input font-mono text-xs"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-xl bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] text-xs cursor-pointer"
              >
                Disable MFA
              </button>
            </form>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-mono text-[#A2AEC1]">
            Granted RBAC Permissions ({security.permissions.length})
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {security.permissions.map((perm) => (
              <span
                key={perm}
                className="px-2.5 py-1 rounded-full neural-blue-pill font-mono text-[11px]"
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
