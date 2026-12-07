import React, { useState } from "react";
import { ShieldCheck, KeyRound, X } from "lucide-react";
import { UserProfile } from "../../types";

export function hasAdminPermission(user: UserProfile, permission: string): boolean {
  const perms = user.permissions || [];
  if (perms.includes(permission)) return true;
  if (user.role === "super_admin") return true;
  return false;
}

export interface StepUpModalProps {
  open: boolean;
  mfaEnabled?: boolean;
  isSubmitting: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (password: string, mfaCode?: string) => Promise<void>;
}

export function StepUpModal({
  open,
  mfaEnabled,
  isSubmitting,
  error,
  onClose,
  onConfirm
}: StepUpModalProps) {
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(password, mfaEnabled ? mfaCode : undefined);
    setPassword("");
    setMfaCode("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Step-up authentication"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-2xl p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-raised)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--accent-ink)]">
              <KeyRound className="h-4 w-4" strokeWidth={1.6} />
            </div>
            <div>
              <h3 className="text-base font-medium text-[var(--text-primary)]">Confirm Identity</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Fresh re-authentication required for sensitive admin operation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="stepup-password" className="text-xs font-medium text-[var(--text-secondary)]">
              Current Password
            </label>
            <input
              id="stepup-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {mfaEnabled && (
            <div className="space-y-1">
              <label htmlFor="stepup-mfa" className="text-xs font-medium text-[var(--text-secondary)]">
                6-Digit TOTP Code
              </label>
              <input
                id="stepup-mfa"
                type="text"
                required
                pattern="\d{6}"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl btn-secondary text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-4 rounded-xl btn-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isSubmitting ? "Verifying..." : "Verify & Continue"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface ReasonPromptState {
  title: string;
  description: string;
  confirmLabel: string;
  minLength?: number;
  destructive?: boolean;
  onSubmit: (reason: string) => Promise<void>;
}

export function ReasonModal({
  prompt,
  isSubmitting,
  onClose
}: {
  prompt: ReasonPromptState | null;
  isSubmitting: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState("");

  if (!prompt) return null;
  const minLen = prompt.minLength ?? 5;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < minLen) {
      setLocalError(`Provide an audit reason (minimum ${minLen} characters).`);
      return;
    }
    setLocalError("");
    await prompt.onSubmit(reason.trim());
    setReason("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={prompt.title}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-2xl p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-medium text-[var(--text-primary)]">{prompt.title}</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">{prompt.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reason dialog"
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {localError && (
          <div className="p-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
            {localError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="audit-reason-input" className="text-xs font-medium text-[var(--text-secondary)]">
              Audit Justification Reason
            </label>
            <textarea
              id="audit-reason-input"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Document why this action is being performed (recorded immutably)"
              className="w-full p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl btn-secondary text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`h-9 px-4 rounded-xl text-xs font-medium cursor-pointer border ${
                prompt.destructive
                  ? "bg-[var(--bg-app)] border-[var(--negative)]/50 text-[var(--negative)] hover:bg-[var(--bg-raised)]"
                  : "btn-primary"
              }`}
            >
              {isSubmitting ? "Processing..." : prompt.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
