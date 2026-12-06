import React, { useState } from "react";
import { Mail, Lock, Eye, EyeOff, Loader2, Shield, AlertCircle, CheckCircle2 } from "lucide-react";
import { AuthInput } from "./AuthInput";
import { AdminLogin } from "./AdminLogin";
import { LoginRequest } from "../../features/auth/authTypes";

export interface LoginFormProps {
  isLoading: boolean;
  errorMessage?: string;
  successMessage?: string;
  onSubmit: (data: LoginRequest) => void;
  onNavigateRegister: () => void;
  onNavigateForgot: () => void;
}

export function LoginForm({
  isLoading,
  errorMessage,
  successMessage,
  onSubmit,
  onNavigateRegister,
  onNavigateForgot
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [adminKey, setAdminKey] = useState("");
  const [showAdminLogin, setShowAdminLogin] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    onSubmit({
      email,
      password,
      adminKey: showAdminLogin ? adminKey : undefined,
      rememberMe
    });
  };

  return (
    <div className="w-full max-w-[420px] mx-auto space-y-6 text-left relative z-10">
      
      {/* Heading & Subtitle */}
      <div className="space-y-1.5">
        <h2 className="text-[28px] font-medium text-[#ededed] tracking-tight leading-tight">
          Sign in
        </h2>
        <p className="text-[14px] text-[#a1a1a6]">
          Access your Recruiter AI Pro studio workspace
        </p>
      </div>

      {/* Success Announcement */}
      {successMessage && (
        <div className="p-3.5 bg-[#141415] border border-[#4cc38a]/35 rounded-xl flex items-start gap-2.5 text-xs text-[#4cc38a]">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Error Announcement */}
      {errorMessage && (
        <div className="p-3.5 bg-[#141415] border border-[#e5484d]/35 rounded-xl flex items-start gap-2.5 text-xs text-[#e5484d]">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Login Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        
        {/* Email Address */}
        <AuthInput
          id="login-email"
          type="email"
          label="Email address"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          icon={Mail}
        />

        {/* Password */}
        <AuthInput
          id="login-password"
          type={showPassword ? "text" : "password"}
          label="Password"
          labelRight={
            <button
              type="button"
              onClick={onNavigateForgot}
              className="text-xs text-[#60a5fa] hover:text-[#93c5fd] font-medium cursor-pointer transition-colors"
            >
              Forgot password?
            </button>
          }
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={Lock}
          rightAction={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-[#85858b] hover:text-[#ededed] p-1 cursor-pointer transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.5} /> : <Eye className="h-4 w-4" strokeWidth={1.5} />}
            </button>
          }
        />

        {/* Options Row */}
        <div className="flex items-center justify-between pt-0.5">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-white/15 bg-[#141415] accent-[#3b82f6] cursor-pointer"
            />
            <span className="text-xs text-[#a1a1a6]">Remember me</span>
          </label>

          {/* Discrete Admin Link */}
          <button
            type="button"
            onClick={() => setShowAdminLogin(!showAdminLogin)}
            className="text-xs text-[#85858b] hover:text-[#60a5fa] cursor-pointer transition-colors"
          >
            {showAdminLogin ? "Candidate access" : "Administrator access"}
          </button>
        </div>

        {/* Conditional Admin Key Entry */}
        {showAdminLogin && (
          <AdminLogin
            adminKey={adminKey}
            onAdminKeyChange={setAdminKey}
            onClose={() => {
              setShowAdminLogin(false);
              setAdminKey("");
            }}
          />
        )}

        {/* Primary CTA Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="glass-btn-auth-primary mt-2"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#141415]" strokeWidth={1.75} />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Sign in</span>
          )}
        </button>

      </form>

      {/* Bottom Registration Link */}
      <div className="text-center text-[13px] text-[#a1a1a6] pt-3 border-t border-white/8">
        <span>Don't have an account? </span>
        <button
          type="button"
          onClick={onNavigateRegister}
          className="text-[#60a5fa] hover:text-[#93c5fd] font-medium cursor-pointer transition-colors ml-1"
        >
          Create account
        </button>
      </div>

      {/* Security Trust Indicator */}
      <div className="flex items-center justify-center gap-1.5 text-xs text-[#85858b]">
        <Shield className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
        <span>Secure authentication and protected account access.</span>
      </div>

    </div>
  );
}
