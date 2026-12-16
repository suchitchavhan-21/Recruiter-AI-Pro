import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { AuthBrandPanel } from "./AuthBrandPanel";
import { LoginForm } from "./LoginForm";
import { RegisterForm, COUNTRY_CODES } from "./RegisterForm";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { EmailVerification } from "./EmailVerification";
import { AuthService } from "../../features/auth/authService";
import { NeuralPathwayCanvas } from "../neural/NeuralPathwayCanvas";
import { NEURAL_EASE } from "../neural/NeuralPrimitives";
import { 
  AuthView, 
  AuthResponse,
  LoginRequest, 
  RegisterRequest, 
  ForgotPasswordRequest, 
  ResetPasswordRequest,
  User 
} from "../../features/auth/authTypes";

export { COUNTRY_CODES };

export interface AuthPageProps {
  onLoginSuccess: (user: User) => void;
  showNotification: (msg: string, type: "success" | "error" | "info") => void;
  initialView?: AuthView;
  initialResetToken?: string;
  onExitResetFlow?: () => void;
  onPasswordResetSuccess?: () => void;
}

function extractResetTokenFromResponse(res: AuthResponse): string {
  if (res.resetToken) return res.resetToken;
  if (res.resetLink && typeof window !== "undefined") {
    try {
      const parsed = new URL(res.resetLink, window.location.origin);
      return parsed.searchParams.get("token") || "";
    } catch {
      return "";
    }
  }
  return "";
}

export function AuthPage({
  onLoginSuccess,
  showNotification,
  initialView = "login",
  initialResetToken = "",
  onExitResetFlow,
  onPasswordResetSuccess
}: AuthPageProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginSuccess, setLoginSuccess] = useState("");
  const [registerErrors, setRegisterErrors] = useState<string[]>([]);
  const [forgotError, setForgotError] = useState("");
  const [resetError, setResetError] = useState("");
  
  // Recovery, verification, MFA & invitation state
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [forgotSuccessNotice, setForgotSuccessNotice] = useState("");
  const [unverifiedUser, setUnverifiedUser] = useState<{ email: string; verificationLink?: string } | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [mfaChallengeToken, setMfaChallengeToken] = useState("");
  const [mfaCodeInput, setMfaCodeInput] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [inviteFullName, setInviteFullName] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState("");
  const [inviteError, setInviteError] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const inv = params.get("invite");
      const token = params.get("token");
      if (inv) {
        setInviteToken(inv);
        setView("invite");
      }
      if (inv || token) {
        params.delete("invite");
        params.delete("token");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState({}, document.title, nextUrl);
      }
    }
  }, []);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
    }
  }, [initialResetToken]);

  // 1. Handle Login
  const handleLogin = async (data: LoginRequest) => {
    setLoginError("");
    setMfaError("");
    setIsLoading(true);
    try {
      const res = await AuthService.login(data);
      if (res.requiresMfa && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setMfaCodeInput("");
        setView("mfa");
        return;
      }
      if (res.user) {
        showNotification(`Welcome back, ${res.user.fullName}!`, "success");
        onLoginSuccess(res.user);
      }
    } catch (err: any) {
      if (err.unverifiedUser) {
        setUnverifiedUser(err.unverifiedUser);
        setTemporaryPassword(data.password);
      }
      setLoginError(err.message || "Failed to sign in. Please verify your credentials.");
    } finally {
      setIsLoading(false);
    }
  };

  // 1b. Handle MFA Challenge Submit
  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken || !mfaCodeInput.trim()) return;
    setMfaError("");
    setIsLoading(true);
    try {
      const cleaned = mfaCodeInput.trim();
      const res = await AuthService.verifyMfaLogin({
        mfaChallengeToken,
        ...(cleaned.includes("-") ? { recoveryCode: cleaned } : { code: cleaned })
      });
      if (res.user) {
        showNotification(`MFA verified. Welcome, ${res.user.fullName}!`, "success");
        setMfaChallengeToken("");
        setMfaCodeInput("");
        onLoginSuccess(res.user);
      }
    } catch (err: any) {
      setMfaError(err.message || "Invalid verification code.");
    } finally {
      setIsLoading(false);
    }
  };

  // 1c. Handle Admin Invitation Acceptance
  const handleAcceptInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError("");
    if (invitePassword !== inviteConfirmPassword) {
      setInviteError("Passwords do not match.");
      return;
    }
    setIsLoading(true);
    try {
      const res = await AuthService.acceptInvitation({
        token: inviteToken.trim(),
        fullName: inviteFullName.trim() || undefined,
        password: invitePassword,
        confirmPassword: inviteConfirmPassword
      });
      showNotification(res.message || "Administrator invitation accepted.", "success");
      setLoginSuccess("Invitation accepted. Sign in with your email and new password.");
      setInviteToken("");
      setInvitePassword("");
      setInviteConfirmPassword("");
      if (typeof window !== "undefined" && window.location.search.includes("invite=")) {
        window.history.replaceState({}, "", "/");
      }
      setView("login");
    } catch (err: any) {
      setInviteError(err.message || "Failed to accept administrator invitation.");
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Handle Register
  const handleRegister = async (data: RegisterRequest) => {
    setRegisterErrors([]);
    setIsLoading(true);
    try {
      const res = await AuthService.register(data);
      showNotification("Account created successfully! Please verify your email.", "success");
      setTemporaryPassword(data.password);
      if (res.verificationLink) {
        setUnverifiedUser({
          email: data.email,
          verificationLink: res.verificationLink
        });
      }
      setView("login");
    } catch (err: any) {
      const msg = err.message || "Registration failed.";
      setRegisterErrors([msg]);
      showNotification(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Handle Instant Verify & Login
  const handleInstantVerifyAndLogin = async () => {
    if (!unverifiedUser?.verificationLink) return;
    setIsLoading(true);
    try {
      const url = new URL(unverifiedUser.verificationLink, window.location.origin);
      const token = url.searchParams.get("token");
      if (!token) throw new Error("Invalid verification token link.");

      const verified = await AuthService.verifyEmail(token);
      if (!verified) throw new Error("Email verification failed. Please log in manually.");

      if (!temporaryPassword) {
        const verifiedMsg = "Email verified successfully! You can now sign in with your password.";
        setUnverifiedUser(null);
        setLoginError("");
        setLoginSuccess(verifiedMsg);
        showNotification(verifiedMsg, "success");
        return;
      }

      showNotification("Email verified successfully! Logging you in...", "success");

      const loginRes = await AuthService.login({
        email: unverifiedUser.email,
        password: temporaryPassword
      });

      if (loginRes.user) {
        setUnverifiedUser(null);
        setTemporaryPassword("");
        onLoginSuccess(loginRes.user);
      }
    } catch (err: any) {
      showNotification(err.message || "Verification failed. Please sign in manually.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Handle Forgot Password (OTP dispatch)
  const handleForgotPassword = async (data: ForgotPasswordRequest) => {
    setForgotError("");
    setResetError("");
    setLoginSuccess("");
    setIsLoading(true);
    try {
      await AuthService.forgotPassword(data);
      setRecoveryEmail(data.email.trim().toLowerCase());
      setResetToken("");
      setForgotSuccessNotice(
        "If an account exists for that email, an 8-digit verification code has been dispatched."
      );
      showNotification("Verification code dispatched.", "success");
      setView("reset");
    } catch (err: any) {
      setForgotError(err.message || "Failed to process password reset request.");
      showNotification(err.message || "Password reset failed.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyResetOtp = async (email: string, otp: string): Promise<string | null> => {
    const res = await AuthService.verifyResetOtp(email, otp);
    if (res.resetGrant) {
      setForgotSuccessNotice("Code verified. Enter and confirm your new password below.");
      return res.resetGrant;
    }
    return null;
  };

  const handleResendOtp = async (email: string) => {
    await AuthService.forgotPassword({ email });
    showNotification("If the account exists, a fresh verification code has been sent.", "info");
  };

  // 5. Handle Reset Password
  const handleResetPassword = async (data: ResetPasswordRequest) => {
    setResetError("");
    if (data.password !== data.confirmPassword) {
      setResetError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.resetPassword(data);
      const successMsg = "Password updated successfully. You can now sign in with your new password.";
      showNotification(successMsg, "success");
      setLoginSuccess(successMsg);
      setResetToken("");
      setRecoveryEmail("");
      setForgotSuccessNotice("");
      if (window.location.pathname === "/reset-password") {
        window.history.replaceState({}, "", "/");
      }
      onPasswordResetSuccess?.();
      setView("login");
    } catch (err: any) {
      setResetError(err.message || "Failed to update password.");
      showNotification(err.message || "Password update failed.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full glass-auth-root flex flex-col justify-center items-center p-3 sm:p-5 md:p-6 lg:p-8 xl:p-10 font-sans relative overflow-hidden">
      {/* Live Interactive Neural Pathway Backdrop */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <NeuralPathwayCanvas intensity="hero" />
      </div>

      {/* Master Centered Studio Container */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: NEURAL_EASE }}
        className="w-full max-w-[1200px] my-auto glass-auth-container overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10"
      >
        {/* Left Side: Brand Panel */}
        <div className="lg:col-span-5 flex flex-col">
          <AuthBrandPanel />
        </div>

        {/* Right Side: Dynamic Form Area */}
        <div className="lg:col-span-7 p-6 sm:p-8 md:p-10 lg:p-12 xl:p-14 flex flex-col justify-center items-center glass-form-panel relative">
          <div className="neural-pathway-accent-line absolute top-0 inset-x-0 opacity-60" aria-hidden="true" />
          <div className="w-full max-w-[420px] space-y-6">
            
            {/* Unverified Email Action Banner */}
            {unverifiedUser && (
              <EmailVerification
                email={unverifiedUser.email}
                verificationLink={unverifiedUser.verificationLink}
                isLoading={isLoading}
                onVerifyAndLogin={handleInstantVerifyAndLogin}
                onDismiss={() => {
                  setUnverifiedUser(null);
                  setTemporaryPassword("");
                }}
              />
            )}

            <motion.div
              key={view}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: NEURAL_EASE }}
            >
                {/* View 1: Sign In Form */}
                {view === "login" && (
                  <LoginForm
                    isLoading={isLoading}
                    errorMessage={loginError}
                    successMessage={loginSuccess}
                    onSubmit={(data) => {
                      setLoginSuccess("");
                      handleLogin(data);
                    }}
                    onNavigateRegister={() => {
                      setLoginError("");
                      setLoginSuccess("");
                      setView("register");
                    }}
                    onNavigateForgot={() => {
                      setLoginError("");
                      setLoginSuccess("");
                      setForgotError("");
                      setResetError("");
                      setResetToken("");
                      setForgotSuccessNotice("");
                      setView("forgot");
                    }}
                  />
                )}

                {/* View 2: Register Form */}
                {view === "register" && (
                  <RegisterForm
                    isLoading={isLoading}
                    errors={registerErrors}
                    onSubmit={handleRegister}
                    onNavigateLogin={() => {
                      setRegisterErrors([]);
                      setView("login");
                    }}
                    onShowNotification={showNotification}
                  />
                )}

                {/* View 3: Forgot Password Form */}
                {view === "forgot" && (
                  <ForgotPasswordForm
                    isLoading={isLoading}
                    errorMessage={forgotError}
                    onSubmit={handleForgotPassword}
                    onNavigateLogin={() => {
                      setForgotError("");
                      setView("login");
                    }}
                  />
                )}

                {/* View 4: Reset Password / Email OTP Verification Form */}
                {view === "reset" && (
                  <ResetPasswordForm
                    initialToken={resetToken}
                    recoveryEmail={recoveryEmail}
                    successNotice={forgotSuccessNotice}
                    isLoading={isLoading}
                    errorMessage={resetError}
                    onVerifyOtp={handleVerifyResetOtp}
                    onResendOtp={handleResendOtp}
                    onSubmit={handleResetPassword}
                    onNavigateLogin={() => {
                      setResetError("");
                      setResetToken("");
                      setRecoveryEmail("");
                      setForgotSuccessNotice("");
                      if (window.location.pathname === "/reset-password") {
                        window.history.replaceState({}, "", "/");
                      }
                      onExitResetFlow?.();
                      setView("login");
                    }}
                  />
                )}

                {/* View 5: Second-Step MFA Verification */}
                {view === "mfa" && (
                  <form onSubmit={handleVerifyMfa} className="w-full max-w-[420px] mx-auto space-y-5 text-left">
                    <div className="space-y-1">
                      <h2
                        className="text-[26px] font-semibold text-[var(--text-primary)] tracking-tight"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        Two-Factor Verification
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Enter your 6-digit authenticator code or one-time recovery code.
                      </p>
                    </div>
                    {mfaError && (
                      <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
                        {mfaError}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <label htmlFor="mfa-login-code" className="text-xs font-medium text-[var(--text-secondary)]">
                        Authenticator / Recovery Code
                      </label>
                      <input
                        id="mfa-login-code"
                        type="text"
                        required
                        autoComplete="one-time-code"
                        placeholder="123456 or ABCDEF-123456"
                        value={mfaCodeInput}
                        onChange={(e) => setMfaCodeInput(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl glass-auth-input text-sm font-mono text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="submit" disabled={isLoading} className="glass-btn-auth-primary flex-1">
                        {isLoading ? "Verifying..." : "Verify & Sign in"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMfaChallengeToken("");
                          setView("login");
                        }}
                        className="h-11 px-4 rounded-xl btn-secondary text-xs cursor-pointer"
                      >
                        Back
                      </button>
                    </div>
                  </form>
                )}

                {/* View 6: Administrator Invitation Acceptance */}
                {view === "invite" && (
                  <form onSubmit={handleAcceptInvitation} className="w-full max-w-[420px] mx-auto space-y-4 text-left">
                    <div className="space-y-1">
                      <h2
                        className="text-[26px] font-semibold text-[var(--text-primary)] tracking-tight"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        Accept Admin Invitation
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Activate your assigned administrator role with a strong password.
                      </p>
                    </div>
                    {inviteError && (
                      <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
                        {inviteError}
                      </div>
                    )}
                    <input
                      type="text"
                      required
                      placeholder="Invitation token"
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl glass-auth-input text-xs font-mono text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      placeholder="Full name (optional for existing user)"
                      value={inviteFullName}
                      onChange={(e) => setInviteFullName(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl glass-auth-input text-xs text-[var(--text-primary)]"
                    />
                    <input
                      type="password"
                      required
                      placeholder="New strong password (min 8 chars, upper/lower/digit/symbol)"
                      value={invitePassword}
                      onChange={(e) => setInvitePassword(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl glass-auth-input text-xs text-[var(--text-primary)]"
                    />
                    <input
                      type="password"
                      required
                      placeholder="Confirm password"
                      value={inviteConfirmPassword}
                      onChange={(e) => setInviteConfirmPassword(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl glass-auth-input text-xs text-[var(--text-primary)]"
                    />
                    <div className="flex items-center gap-3">
                      <button type="submit" disabled={isLoading} className="glass-btn-auth-primary flex-1">
                        {isLoading ? "Activating..." : "Activate Role"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setView("login")}
                        className="h-11 px-4 rounded-xl btn-secondary text-xs cursor-pointer"
                      >
                        Sign in
                      </button>
                    </div>
                  </form>
                )}
            </motion.div>

          </div>

        </div>

      </motion.div>

    </div>
  );
}

export default AuthPage;
