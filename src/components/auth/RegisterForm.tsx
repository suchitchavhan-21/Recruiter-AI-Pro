import React, { useState } from "react";
import { User, Mail, Lock, Eye, EyeOff, Loader2, Upload } from "lucide-react";
import { AuthInput } from "./AuthInput";
import { RegisterRequest } from "../../features/auth/authTypes";
import { validatePassword } from "../../features/auth/authValidation";

export const COUNTRY_CODES = [
  { code: "+1", country: "US/CA", flag: "🇺🇸" },
  { code: "+44", country: "UK", flag: "🇬🇧" },
  { code: "+91", country: "IN", flag: "🇮🇳" },
  { code: "+61", country: "AU", flag: "🇦🇺" },
  { code: "+49", country: "DE", flag: "🇩🇪" },
  { code: "+33", country: "FR", flag: "🇫🇷" },
  { code: "+81", country: "JP", flag: "🇯🇵" },
  { code: "+86", country: "CN", flag: "🇨🇳" },
  { code: "+65", country: "SG", flag: "🇸🇬" },
  { code: "+971", country: "AE", flag: "🇦🇪" }
];

const PRESET_AVATARS = [
  "/assets/avatar-candidate.svg",
  "/assets/avatar-admin.svg",
  "/assets/avatar-tech.svg",
  "/assets/avatar-exec.svg"
];

export interface RegisterFormProps {
  isLoading: boolean;
  errors: string[];
  onSubmit: (data: RegisterRequest) => void;
  onNavigateLogin: () => void;
  onShowNotification: (msg: string, type: "success" | "error" | "info") => void;
}

export function RegisterForm({
  isLoading,
  errors: externalErrors,
  onSubmit,
  onNavigateLogin,
  onShowNotification
}: RegisterFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+1");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profilePhoto, setProfilePhoto] = useState(PRESET_AVATARS[0]);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [adminKey, setAdminKey] = useState("");
  const [showAdminField, setShowAdminField] = useState(false);
  const [localErrors, setLocalErrors] = useState<string[]>([]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        onShowNotification("Image size must be less than 2MB.", "error");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          setProfilePhoto(reader.result);
          onShowNotification("Profile picture updated.", "success");
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalErrors([]);

    const pwdIssues = validatePassword(password);
    if (pwdIssues.length > 0) {
      setLocalErrors(pwdIssues);
      onShowNotification("Please satisfy all password security requirements.", "error");
      return;
    }

    if (password !== confirmPassword) {
      setLocalErrors(["Passwords do not match."]);
      onShowNotification("Passwords must match.", "error");
      return;
    }

    if (!agreeTerms) {
      setLocalErrors(["You must agree to the Terms of Service."]);
      onShowNotification("Agreement to terms is required.", "error");
      return;
    }

    onSubmit({
      fullName,
      email,
      phoneNumber: `${countryCode} ${phoneNumber}`.trim(),
      password,
      confirmPassword,
      profilePhoto,
      agreeTerms,
      adminKey: showAdminField ? adminKey : undefined
    });
  };

  const combinedErrors = [...localErrors, ...externalErrors];

  return (
    <div className="w-full max-w-[440px] mx-auto space-y-5 text-left relative z-10">
      {/* Heading */}
      <div className="space-y-1">
        <h2 className="text-[28px] font-medium text-[var(--text-primary)] tracking-tight leading-tight">
          Create account
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Start practicing mock interviews and ATS resume audits.
        </p>
      </div>

      {/* Validation Errors */}
      {combinedErrors.length > 0 && (
        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--negative)]/40 rounded-xl space-y-1 text-xs text-[var(--negative)]">
          {combinedErrors.map((err, idx) => (
            <div key={idx} className="flex items-start gap-1.5">
              <span className="font-bold">•</span>
              <span>{err}</span>
            </div>
          ))}
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AuthInput
            id="register-fullname"
            label="Full name"
            required
            placeholder="Alex Mercer"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            icon={User}
          />
          <AuthInput
            id="register-email"
            type="email"
            label="Email address"
            required
            placeholder="alex@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={Mail}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Phone Field */}
          <div className="space-y-1.5">
            <label htmlFor="register-phone" className="block text-xs font-medium text-[var(--text-secondary)]">
              Phone number
            </label>
            <div className="flex gap-1.5">
              <select
                aria-label="Country Code"
                className="h-[44px] bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-[8px] px-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] shrink-0"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
              >
                {COUNTRY_CODES.map((item) => (
                  <option key={item.code} value={item.code} className="bg-[var(--bg-card)] text-[var(--text-primary)]">
                    {item.flag} {item.code}
                  </option>
                ))}
              </select>
              <input
                id="register-phone"
                type="tel"
                required
                placeholder="(555) 019-2834"
                className="flex-1 min-w-0 h-[44px] bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-[8px] px-3.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>
          </div>

          {/* Profile Photo */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Profile photo
            </label>
            <div className="flex items-center gap-2 h-[44px] glass-sub-panel px-3">
              <img
                src={profilePhoto}
                alt="Selected profile"
                className="w-7 h-7 rounded-full object-cover bg-[var(--bg-card)] shrink-0 border border-[var(--border-strong)]"
                referrerPolicy="no-referrer"
              />
              <div className="flex gap-1.5 items-center overflow-x-auto py-0.5">
                {PRESET_AVATARS.map((av, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Select preset avatar ${idx + 1}`}
                    onClick={() => setProfilePhoto(av)}
                    className={`w-6 h-6 rounded-full overflow-hidden border cursor-pointer shrink-0 transition-colors ${
                      profilePhoto === av ? "border-[var(--accent)] ring-1 ring-[var(--accent)]/50" : "border-[var(--border-hairline)]"
                    }`}
                  >
                    <img src={av} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </button>
                ))}
                <label className="w-6 h-6 rounded-full border border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] flex items-center justify-center cursor-pointer transition-colors shrink-0">
                  <Upload className="h-2.5 w-2.5 text-[var(--text-secondary)]" strokeWidth={1.5} />
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AuthInput
            id="register-password"
            type={showPassword ? "text" : "password"}
            label="Password"
            required
            placeholder="Min. 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            icon={Lock}
          />
          <AuthInput
            id="register-confirm-password"
            type={showPassword ? "text" : "password"}
            label="Confirm password"
            required
            placeholder="Re-enter password"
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
        </div>

        {/* Optional Admin Key */}
        <div className="pt-0.5">
          {!showAdminField ? (
            <button
              type="button"
              onClick={() => setShowAdminField(true)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-ink)] cursor-pointer transition-colors"
            >
              + Add administrator access key (optional)
            </button>
          ) : (
            <div className="p-3 glass-sub-panel space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="reg-admin-key" className="text-xs font-medium text-[var(--text-secondary)]">
                  Administrator Key
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminField(false);
                    setAdminKey("");
                  }}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Remove
                </button>
              </div>
              <input
                id="reg-admin-key"
                type="password"
                placeholder="Enter admin passkey"
                className="w-full h-[40px] bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-[8px] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Agree Terms */}
        <label className="flex items-start gap-2 cursor-pointer py-1 select-none">
          <input
            type="checkbox"
            checked={agreeTerms}
            onChange={(e) => setAgreeTerms(e.target.checked)}
            className="w-4 h-4 rounded border-[var(--border-strong)] bg-[var(--bg-app)] accent-[var(--accent)] mt-0.5 cursor-pointer"
          />
          <span className="text-xs text-[var(--text-secondary)] leading-normal">
            I agree to the Terms of Service and Privacy Policy.
          </span>
        </label>

        {/* Primary CTA */}
        <button
          type="submit"
          disabled={isLoading}
          className="glass-btn-auth-primary mt-2"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              <span>Creating account...</span>
            </>
          ) : (
            <span>Create account</span>
          )}
        </button>
      </form>

      {/* Back to Sign In */}
      <div className="text-center text-[13px] text-[var(--text-secondary)] pt-3 border-t border-[var(--border-hairline)]">
        <span>Already have an account? </span>
        <button
          type="button"
          onClick={onNavigateLogin}
          className="text-[var(--accent-ink)] hover:underline font-medium cursor-pointer transition-colors ml-1"
        >
          Sign in
        </button>
      </div>
    </div>
  );
}
