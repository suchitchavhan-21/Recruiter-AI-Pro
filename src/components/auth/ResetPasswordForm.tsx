import React, { useState, useEffect } from "react";
import { KeyRound, Lock, Eye, EyeOff, ArrowLeft, Loader2, AlertCircle, Mail, RefreshCw } from "lucide-react";
import { AuthInput } from "./AuthInput";
import { ResetPasswordRequest } from "../../features/auth/authTypes";

export interface ResetPasswordFormProps {
  initialToken?: string;
  recoveryEmail?: string;
  successNotice?: string;
  isLoading: boolean;
  errorMessage?: string;
  onVerifyOtp?: (email: string, otp: string) => Promise<string | null>;
  onResendOtp?: (email: string) => Promise<void>;
  onSubmit: (data: ResetPasswordRequest) => void;
  onNavigateLogin: () => void;
}

export function ResetPasswordForm({
  initialToken = "",
  recoveryEmail = "",
  successNotice,
  isLoading,
  errorMessage,
  onVerifyOtp,
  onResendOtp,
  onSubmit,
  onNavigateLogin
}: ResetPasswordFormProps) {
  const [token, setToken] = useState(initialToken);
  const [email, setEmail] = useState(recoveryEmail);
  const [otp, setOtp] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [cooldownSec, setCooldownSec] = useState(recoveryEmail ? 60 : 0);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setToken(initialToken);
  }, [initialToken]);

  useEffect(() => {
    if (recoveryEmail) setEmail(recoveryEmail);
  }, [recoveryEmail]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => setCooldownSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  const hasGrant = Boolean(token && token.trim().length > 0);
  const needsOtpStep = !hasGrant && Boolean(onVerifyOtp);

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onVerifyOtp || otpVerifying) return;
    setOtpError("");
    const cleaned = otp.trim();
    if (!/^\d{8}$/.test(cleaned)) {
      setOtpError("Enter the 8-digit numeric verification code from your email.");
      return;
    }
    setOtpVerifying(true);
    try {
      const grant = await onVerifyOtp(email, cleaned);
      if (grant) {
        setToken(grant);
      }
    } catch (err: any) {
      setOtpError(err?.message || "Invalid or expired verification code.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!onResendOtp || cooldownSec > 0 || !email.trim()) return;
    setOtpError("");
    try {
      await onResendOtp(email.trim());
      setCooldownSec(60);
    } catch (err: any) {
      setOtpError(err?.message || "Failed to resend verification code.");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || !token.trim()) return;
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
          {needsOtpStep ? "Verify email code" : "Set new password"}
        </h2>
        <p className="text-[14px] text-[var(--text-secondary)]">
          {needsOtpStep
            ? "Enter the 8-digit verification code dispatched to your registered email address."
            : "Choose a strong new password to complete account recovery."}
        </p>
      </div>

      {successNotice && (
        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--accent)]/40 text-xs text-[var(--accent-ink)] rounded-xl leading-relaxed">
          {successNotice}
        </div>
      )}

      {(errorMessage || otpError) && (
        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--negative)]/40 rounded-xl flex items-start gap-2.5 text-xs text-[var(--negative)]">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>{otpError || errorMessage}</span>
        </div>
      )}

      {needsOtpStep ? (
        <form onSubmit={handleOtpSubmit} className="space-y-4">
          <AuthInput
            id="reset-otp-email"
            type="email"
            label="Email address"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={Mail}
          />
          <AuthInput
            id="reset-otp-code"
            type="text"
            inputMode="numeric"
            maxLength={8}
            label="8-digit verification code"
            required
            placeholder="12345678"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
            icon={KeyRound}
          />
          <button type="submit" disabled={otpVerifying} className="glass-btn-auth-primary mt-1">
            {otpVerifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                <span>Verifying code...</span>
              </>
            ) : (
              <span>Verify 8-digit code</span>
            )}
          </button>

          {onResendOtp && (
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldownSec > 0}
              className="w-full h-10 rounded-xl btn-secondary text-xs font-medium flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{cooldownSec > 0 ? `Resend code in ${cooldownSec}s` : "Resend verification code"}</span>
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {!recoveryEmail && (
            <AuthInput
              id="reset-token"
              label="Recovery authorization token"
              required
              placeholder="Paste recovery token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              icon={KeyRound}
            />
          )}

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

          <button type="submit" disabled={isLoading} className="glass-btn-auth-primary mt-2">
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
      )}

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
