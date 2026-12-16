import React, { useState } from "react";
import { ShieldCheck, KeyRound } from "lucide-react";
import { SectionFetchState, SectionStateGate } from "./AdminShared";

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
  fetchState,
  onRetry,
  onInitializeMfa,
  onConfirmMfa,
  onDisableMfa,
  onOpenStepUp
}: {
  security: MyAdminSecurityUI | null;
  stepUpActive: boolean;
  fetchState?: SectionFetchState;
  onRetry?: () => void;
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
      <SectionStateGate
        state={fetchState}
        hasData={false}
        loadingLabel="Loading administrator security profile…"
        onRetry={onRetry}
      >
        <></>
      </SectionStateGate>
    );
  }

  return (
    <div className="space-y-8 neural-enter">
      <div className="neural-glass-card rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
              <ShieldCheck className="h-4.5 w-4.5 text-[#7BB0FF]" />
              <span>My Administrator Security &amp; TOTP MFA</span>
            </h3>
            <p className="text-[13px] text-[#A6B4CB]">
              Role: <span className="text-[#DFB95B] font-medium">{security.roleTitle}</span>{" "}
              <span className="font-mono text-xs text-[#8494B0]">({security.role})</span> · Step-up window:{" "}
              <span className="text-[#F5F7FB]">
                {stepUpActive || security.freshAuthRemainingSeconds > 0
                  ? "Verified"
                  : "Verification required on critical ops"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStepUp}
            className="h-10 px-4 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="h-4 w-4 text-[#DFB95B]" />
            <span>Re-authenticate Now</span>
          </button>
        </div>

        <div className="p-5 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-medium text-[#F5F7FB]">TOTP Multi-Factor Authentication</span>
            <span
              className={`text-xs font-medium ${
                security.mfaEnabled ? "text-[#34D399]" : "text-[#DFB95B]"
              }`}
            >
              {security.mfaEnabled
                ? `Enabled · ${security.recoveryCodesRemaining} recovery codes left`
                : "Not Enrolled"}
            </span>
          </div>

          {!security.mfaEnabled && !setupData && (
            <button
              type="button"
              onClick={async () => {
                const res = await onInitializeMfa();
                if (res) setSetupData(res);
              }}
              className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer"
            >
              Set Up Authenticator TOTP
            </button>
          )}

          {setupData && (
            <div className="space-y-4 pt-4 border-t border-[rgba(186,206,240,0.09)] text-[13px]">
              <p className="text-[#A6B4CB] leading-relaxed">
                Add this secret to Google Authenticator, 1Password, or Authy, store your recovery codes offline, then confirm with a 6-digit code:
              </p>
              <div className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(123,176,255,0.28)] font-mono text-xs break-all text-[#7BB0FF]">
                Secret: {setupData.secret}
              </div>
              <div className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] font-mono text-xs text-[#DFB95B]">
                Recovery Codes: {setupData.recoveryCodes.join(" · ")}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onConfirmMfa(confirmCode);
                  setSetupData(null);
                  setConfirmCode("");
                }}
                className="flex flex-wrap gap-3"
              >
                <input
                  type="text"
                  required
                  pattern="\d{6}"
                  value={confirmCode}
                  onChange={(e) => setConfirmCode(e.target.value)}
                  placeholder="Enter 6-digit TOTP code"
                  className="h-10 px-3.5 rounded-xl neural-input font-mono text-[13px]"
                />
                <button type="submit" className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer">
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
              className="pt-4 border-t border-[rgba(186,206,240,0.09)] flex flex-wrap items-center gap-3"
            >
              <input
                type="password"
                required
                value={disablePwd}
                onChange={(e) => setDisablePwd(e.target.value)}
                placeholder="Current password"
                className="h-10 px-3.5 rounded-xl neural-input text-[13px]"
              />
              <input
                type="text"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="6-digit TOTP code"
                className="h-10 px-3.5 rounded-xl neural-input font-mono text-[13px]"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] text-[13px] font-medium cursor-pointer"
              >
                Disable MFA
              </button>
            </form>
          )}
        </div>

        <div className="space-y-3 pt-2 border-t border-[rgba(186,206,240,0.09)]">
          <h4 className="text-[13px] font-medium text-[#A6B4CB]">
            Granted RBAC Permissions ({security.permissions.length})
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-2.5 pt-1">
            {security.permissions.map((perm) => (
              <span key={perm} className="font-mono text-xs text-[#7BB0FF] truncate">
                {perm}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
