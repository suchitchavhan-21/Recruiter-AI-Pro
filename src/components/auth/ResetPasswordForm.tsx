import React, { useState, useEffect } from "react";
import { KeyRound, Lock, Eye, EyeOff, ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { AuthInput } from "./AuthInput";
import { ResetPasswordRequest } from "../../features/auth/authTypes";

export interface ResetPasswordFormProps {
  initialToken?: string;
  successNotice?: string;
  isLoading: boolean;
  errorMessage?: string;
  onSubmit: (data: ResetPasswordRequest) => void;
  onNavigateLogin: () => void;
}

export function ResetPasswordForm({
  initialToken = "",
  successNotice,
  isLoading,
  errorMessage,
  onSubmit,
  onNavigateLogin
}: ResetPasswordFormProps) {
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setToken(initialToken);
  }, [initialToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    onSubmit({
      token,
      password,
      confirmPassword
    });
  };

  return (
    <div className="w-full max-w-[420px] mx-auto space-y-5 text-left relative z-10">
      <div className="space-y-1.5">
        <h2 className="text-[28px] font-medium text-[var(--text-primary)] tracking-tight leading-tight">
          Set new password
        </h2>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Enter your verification token and select a new secure password.
        </p>
      </div>

      {successNotice && (
        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--accent)]/40 text-xs text-[var(--accent-ink)] rounded-xl leading-relaxed">
          {successNotice}
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--negative)]/40 rounded-xl flex items-start gap-2.5 text-xs text-[var(--negative)]">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AuthInput
          id="reset-token"
          label="Reset token"
          required
          placeholder="Paste security reset token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          icon={KeyRound}
        />

        <AuthInput
          id="reset-new-password"
          type={showPassword ? "text" : "password"}
          label="New password"
          required
          placeholder="Min. 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={Lock}
        />

        <AuthInput
          id="reset-confirm-password"
          type={showPassword ? "text" : "password"}
          label="Confirm new password"
          required
          placeholder="Re-enter new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          icon={Lock}
          rightAction={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 cursor-pointer transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.5} /> : <Eye className="h-4 w-4" strokeWidth={1.5} />}
            </button>
          }
        />

        <button
          type="submit"
          disabled={isLoading}
          className="glass-btn-auth-primary mt-2"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              <span>Updating password...</span>
            </>
          ) : (
            <span>Update password</span>
          )}
        </button>
      </form>

      <div className="text-center pt-2">
        <button
          type="button"
          onClick={onNavigateLogin}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Cancel and return to sign in</span>
        </button>
      </div>
    </div>
  );
}
