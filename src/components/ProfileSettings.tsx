import React, { useState, useEffect } from "react";
import { apiFetch } from "../lib/api";
import { 
  User, 
  Trash2, 
  Users, 
  Settings, 
  ShieldAlert, 
  Lock, 
  Eye, 
  EyeOff, 
  Plus, 
  KeyRound,
  CheckCircle2,
  Info,
  Calendar,
  Mail,
  Award,
  BookOpen,
  Briefcase,
  LogOut,
  Phone,
  RefreshCw,
  Camera,
  Upload,
  X
} from "lucide-react";
import VoiceCalibrator from "./VoiceCalibrator";
import { COUNTRY_CODES } from "./AuthPage";
import { formatDisplayDate, formatDisplayDateTime } from "../lib/dateUtils";
import { useEscapeClose } from "../hooks/useEscapeClose";
import { validatePassword } from "../features/auth/authValidation";

interface ActiveSessionItem {
  id: string;
  device?: string;
  browser?: string;
  operatingSystem?: string;
  ipAddress?: string;
  loginTime?: string;
  isActive?: boolean;
  isCurrent?: boolean;
}

function parsePhoneNumber(phone: string) {
  if (!phone) return { countryCode: "+1", nationalNumber: "" };
  const matched = COUNTRY_CODES.find(item => phone.startsWith(item.code));
  if (matched) {
    return {
      countryCode: matched.code,
      nationalNumber: phone.substring(matched.code.length).trim()
    };
  }
  return {
    countryCode: "+1",
    nationalNumber: phone
  };
}

interface ProfileSettingsProps {
  currentUser: any;
  sessionsHistory?: any[];
  savedStarStories?: any[];
  applications?: any[];
  onLogout?: () => void;
  onUpdateUser?: (updated: any) => void;
  onAccountDeleted?: () => void;
}

export default function ProfileSettings({
  currentUser,
  sessionsHistory = [],
  savedStarStories = [],
  applications = [],
  onLogout,
  onUpdateUser,
  onAccountDeleted
}: ProfileSettingsProps) {
  // Input states for current user profile edits
  const [fullName, setFullName] = useState(currentUser?.name || currentUser?.fullName || "");
  const [countryCode, setCountryCode] = useState("+1");
  const [nationalNumber, setNationalNumber] = useState("");
  const [profilePhoto, setProfilePhoto] = useState(currentUser?.profilePhoto || "/assets/avatar-candidate.svg");
  
  // Security & Password states
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);

  const [editStatus, setEditStatus] = useState<{ message: string; type: "success" | "error" | "" }>({ message: "", type: "" });
  const [isUpdating, setIsUpdating] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  useEscapeClose(isPreviewOpen, () => setIsPreviewOpen(false));

  // Active Sessions & Account Deletion
  const [activeSessions, setActiveSessions] = useState<ActiveSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [accountActionMessage, setAccountActionMessage] = useState("");

  const loadActiveSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await apiFetch("/api/sessions");
      if (res.ok) {
        const data = await res.json();
        setActiveSessions(Array.isArray(data.sessions) ? data.sessions : []);
      }
    } catch {
      // Fail quietly when offline or unauthenticated in isolated render
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.id) {
      void loadActiveSessions();
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.name || currentUser.fullName || "");
      const { countryCode: c, nationalNumber: n } = parsePhoneNumber(currentUser.phoneNumber || "");
      setCountryCode(c);
      setNationalNumber(n);
      setProfilePhoto(currentUser.profilePhoto || "/assets/avatar-candidate.svg");
    }
  }, [currentUser]);

  // Custom photo upload handler (PNG, JPEG, WEBP only; blocks SVG scripts)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
      if (!allowedTypes.includes(file.type)) {
        setEditStatus({ message: "Unsupported format. Upload PNG, JPG, or WEBP only.", type: "error" });
        return;
      }
      if (file.size > 450 * 1024) {
        setEditStatus({ message: "Image size must be under 450KB.", type: "error" });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          setProfilePhoto(reader.result);
          setEditStatus({ message: "Custom profile picture selected. Click 'Save Profile Settings' to apply.", type: "success" });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditStatus({ message: "", type: "" });
    setIsUpdating(true);

    if (!fullName.trim()) {
      setEditStatus({ message: "Full Name is required.", type: "error" });
      setIsUpdating(false);
      return;
    }

    if (newPassword.trim()) {
      if (!currentPassword) {
        setEditStatus({ message: "Please provide your current password to authorize password change.", type: "error" });
        setIsUpdating(false);
        return;
      }
      const pwdErrors = validatePassword(newPassword);
      if (pwdErrors.length > 0) {
        setEditStatus({ message: pwdErrors[0] || "New password does not meet complexity requirements.", type: "error" });
        setIsUpdating(false);
        return;
      }
      if (newPassword !== confirmPassword) {
        setEditStatus({ message: "New password and confirmation password do not match.", type: "error" });
        setIsUpdating(false);
        return;
      }
    }

    try {
      const finalPhone = nationalNumber.trim() ? `${countryCode} ${nationalNumber.trim()}` : "";
      const payload: any = {
        fullName: fullName.trim(),
        phoneNumber: finalPhone,
        profilePhoto
      };

      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
        if (currentUser?.mfaEnabled && mfaCode.trim()) {
          payload.mfaCode = mfaCode.trim();
        }
      }

      const res = await apiFetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        let errorMsg = "Failed to update profile details.";
        if (data?.error?.message) {
          errorMsg = data.error.message;
        } else if (typeof data?.error === "string") {
          errorMsg = data.error;
        } else if (data?.message) {
          errorMsg = data.message;
        }
        throw new Error(errorMsg);
      }

      setEditStatus({ message: "Your profile has been updated successfully!", type: "success" });
      
      const userObj = data.user || data;
      if (onUpdateUser && userObj) {
        onUpdateUser(userObj);
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMfaCode("");
      setShowPasswordSection(false);

    } catch (err: any) {
      setEditStatus({ message: err.message || "Failed to update profile.", type: "error" });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    setAccountActionMessage("");
    try {
      const res = await apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: "DELETE"
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to revoke session.");
      }
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setAccountActionMessage("Session revoked successfully.");
      if (data?.revokedCurrentSession) {
        onLogout?.();
      }
    } catch (err: any) {
      setAccountActionMessage(err?.message || "Failed to revoke session.");
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setAccountActionMessage("Please type DELETE to confirm permanent account removal.");
      return;
    }
    setIsDeletingAccount(true);
    setAccountActionMessage("");
    try {
      const res = await apiFetch("/api/account", {
        method: "DELETE"
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error?.message || "Failed to delete account.");
      }
      if (onAccountDeleted) {
        onAccountDeleted();
      } else {
        onLogout?.();
      }
    } catch (err: any) {
      setAccountActionMessage(err?.message || "Account deletion failed.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const presetPhotos = [
    "/assets/avatar-candidate.svg",
    "/assets/avatar-admin.svg",
    "/assets/avatar-tech.svg",
    "/assets/avatar-exec.svg"
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="bento-card relative overflow-hidden p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div>
          <span className="text-xs font-mono text-[var(--accent-ink)] block mb-1">
            Account &amp; hardware configuration
          </span>
          <h2
            className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Candidate Profile
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-xl">
            Update personal details, manage active device sessions, and calibrate voice settings.
          </p>
        </div>
        {onLogout && (
          <button
            onClick={onLogout}
            className="w-full sm:w-auto h-9 px-3.5 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--negative)] border border-[var(--negative)]/40 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Log Out Session</span>
          </button>
        )}
      </div>

      {/* ACTIVE CANDIDATE PROFILE CARD */}
      {currentUser && (
        <div className="bento-card relative overflow-hidden p-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-6">
          <div className="neural-pathway-accent-line" />
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
            <div
              onClick={() => setIsPreviewOpen(true)}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-[var(--border-strong)] hover:border-[var(--accent)] relative shrink-0 select-none cursor-pointer transition-colors group/avatar bg-[var(--bg-app)]"
              title="Click to view full size"
            >
              <img
                src={profilePhoto}
                alt="Candidate Avatar"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover/avatar:opacity-100 flex flex-col items-center justify-center text-white text-xs transition-opacity duration-150">
                <Camera className="h-4 w-4 mb-1" strokeWidth={1.5} />
                <span>View</span>
              </div>
            </div>

            <div className="text-center sm:text-left space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h3
                  className="text-lg font-semibold text-[var(--text-primary)] tracking-tight"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {currentUser.name || currentUser.fullName}
                </h3>
                <span className="text-xs font-mono text-[var(--positive)]">
                  · Verified
                </span>
              </div>

              <div className="space-y-1 text-[var(--text-secondary)]">
                <p className="text-xs font-medium flex items-center justify-center sm:justify-start gap-1.5">
                  <Award className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
                  <span>
                    Track:{" "}
                    <strong className="font-medium text-[var(--accent-ink)]">
                      {currentUser.roleTitle || (currentUser.role && currentUser.role !== "candidate" ? "Administrator" : "Candidate Engineer")}
                    </strong>
                  </span>
                </p>
                <p className="text-xs text-[var(--text-secondary)] flex items-center justify-center sm:justify-start gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>{currentUser.email}</span>
                </p>
              </div>

              <div className="pt-1.5 text-xs text-[var(--text-muted)] flex items-center justify-center sm:justify-start gap-1.5 font-mono">
                <Calendar className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>
                  Joined: {formatDisplayDate(currentUser.joinedAt, "Recently")}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full md:w-auto md:border-l md:border-[var(--border-hairline)] md:pl-6 pt-4 md:pt-0">
            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg text-center md:text-left min-w-[92px]">
              <span className="text-xs font-mono text-[var(--text-muted)] block">Simulations</span>
              <span className="text-lg font-medium text-[var(--text-primary)] font-mono tabular-nums mt-0.5 block">
                {sessionsHistory?.length || 0}
              </span>
            </div>

            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg text-center md:text-left min-w-[92px]">
              <span className="text-xs font-mono text-[var(--text-muted)] block">Avg score</span>
              <span className="text-lg font-medium text-[var(--positive)] font-mono tabular-nums mt-0.5 block">
                {sessionsHistory && sessionsHistory.length > 0
                  ? `${Math.round(
                      sessionsHistory.reduce((acc, curr) => acc + (curr.score || 0), 0) / sessionsHistory.length
                    )}%`
                  : "—"}
              </span>
            </div>

            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg text-center md:text-left min-w-[92px]">
              <span className="text-xs font-mono text-[var(--text-muted)] block">STAR stories</span>
              <span className="text-lg font-medium text-[var(--accent-ink)] font-mono tabular-nums mt-0.5 block">
                {savedStarStories?.length || 0}
              </span>
            </div>

            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg text-center md:text-left min-w-[92px]">
              <span className="text-xs font-mono text-[var(--text-muted)] block">Applications</span>
              <span className="text-lg font-medium text-[var(--text-primary)] font-mono tabular-nums mt-0.5 block">
                {applications?.length || 0}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Edit Profile Forms */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bento-card p-6 space-y-5">
            <h3
              className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <Settings className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <span>Candidate Profile Settings</span>
            </h3>

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs text-[var(--text-secondary)] font-mono">Full name *</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                    <input
                      type="text"
                      className="w-full surface-input rounded-lg h-9 pl-9 pr-3 text-xs"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-[var(--text-secondary)] font-mono">Phone number</label>
                  <div className="flex gap-2">
                    <div className="relative w-24 shrink-0">
                      <select
                        className="w-full h-9 surface-input rounded-lg px-2 text-xs appearance-none cursor-pointer"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                      >
                        {COUNTRY_CODES.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.flag} {item.code}
                          </option>
                        ))}
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[var(--text-muted)]">
                        <svg className="fill-current h-3 w-3" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                          <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                        </svg>
                      </div>
                    </div>
                    <div className="relative flex-1">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                      <input
                        type="text"
                        placeholder="(555) 019-2834"
                        className="w-full surface-input rounded-lg h-9 pl-9 pr-3 text-xs"
                        value={nationalNumber}
                        onChange={(e) => setNationalNumber(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Avatar Selector */}
              <div className="space-y-2">
                <label className="block text-xs text-[var(--text-secondary)] font-mono">Profile avatar</label>
                <div className="flex flex-wrap items-center gap-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-3 w-full sm:w-fit">
                  <div
                    onClick={() => setIsPreviewOpen(true)}
                    className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--border-strong)] hover:border-[var(--accent)] cursor-pointer transition-colors relative group/preview shrink-0 bg-[var(--bg-card)]"
                    title="Click to view full size"
                  >
                    <img
                      src={profilePhoto}
                      alt="Selection Preview"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/preview:opacity-100 flex items-center justify-center transition-opacity duration-150">
                      <Camera className="h-4 w-4 text-white" strokeWidth={1.5} />
                    </div>
                  </div>
                  <div className="flex gap-2 items-center flex-wrap">
                    {presetPhotos.map((photo, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setProfilePhoto(photo)}
                        className={`w-9 h-9 rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                          profilePhoto === photo
                            ? "border-[var(--accent)]"
                            : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <img src={photo} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      </button>
                    ))}
                    <label className="w-9 h-9 rounded-lg border border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] bg-[var(--bg-card)] flex items-center justify-center cursor-pointer transition-colors shrink-0">
                      <Upload className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handlePhotoUpload} />
                    </label>
                  </div>
                </div>
              </div>

              {/* Password & Security Section */}
              <div className="pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setShowPasswordSection(!showPasswordSection)}
                  className="text-xs font-medium text-[var(--accent-ink)] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{showPasswordSection ? "Hide Password Settings" : "Change Password"}</span>
                </button>

                {showPasswordSection && (
                  <div className="mt-3 p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-3 animate-fade-in">
                    <div className="space-y-1">
                      <label className="block text-xs text-[var(--text-secondary)] font-mono">Current password</label>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                        <input
                          type={showCurrentPass ? "text" : "password"}
                          placeholder="Enter your current password"
                          className="w-full surface-input rounded-lg h-9 pl-9 pr-9 text-xs"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPass(!showCurrentPass)}
                          className="absolute right-3 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {showCurrentPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs text-[var(--text-secondary)] font-mono">New password</label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                          <input
                            type={showNewPass ? "text" : "password"}
                            placeholder="At least 8 characters"
                            className="w-full surface-input rounded-lg h-9 pl-9 pr-9 text-xs"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPass(!showNewPass)}
                            className="absolute right-3 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {showNewPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs text-[var(--text-secondary)] font-mono">Confirm new password</label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                          <input
                            type={showNewPass ? "text" : "password"}
                            placeholder="Re-enter new password"
                            className="w-full surface-input rounded-lg h-9 pl-9 pr-3 text-xs"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {currentUser?.mfaEnabled && (
                      <div className="space-y-1">
                        <label className="block text-xs text-[var(--text-secondary)] font-mono">
                          Authenticator / recovery code (MFA required)
                        </label>
                        <input
                          type="text"
                          placeholder="123456 or recovery code"
                          className="w-full surface-input rounded-lg h-9 px-3 text-xs font-mono"
                          value={mfaCode}
                          onChange={(e) => setMfaCode(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {editStatus.message && (
                <div
                  className={`p-3 rounded-lg border text-xs font-mono leading-relaxed flex gap-2 items-start bg-[var(--bg-app)] ${
                    editStatus.type === "success"
                      ? "border-[var(--positive)]/40 text-[var(--positive)]"
                      : "border-[var(--negative)]/40 text-[var(--negative)]"
                  }`}
                >
                  {editStatus.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  )}
                  <span>{editStatus.message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isUpdating}
                className="w-full h-9 btn-primary rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-2"
              >
                {isUpdating ? "Saving changes..." : "Save Profile Settings"}
              </button>
            </form>
          </div>

          {/* Active Sessions Management */}
          <div className="bento-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3
                className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2"
                style={{ fontFamily: "var(--font-display)" }}
              >
                <Users className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <span className="tabular-nums">Active device sessions ({activeSessions.length})</span>
              </h3>
              <button
                type="button"
                onClick={loadActiveSessions}
                disabled={sessionsLoading}
                className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sessionsLoading ? "animate-spin" : ""}`} strokeWidth={1.5} />
                <span>Refresh</span>
              </button>
            </div>

            {activeSessions.length > 0 ? (
              <div className="space-y-2.5">
                {activeSessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {sess.browser || "Browser"} · {sess.operatingSystem || sess.device || "Workspace Device"}
                        {sess.isCurrent ? " (Current)" : ""}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] font-mono truncate tabular-nums">
                        IP {sess.ipAddress || "local"} · Started {formatDisplayDateTime(sess.loginTime)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={revokingSessionId === sess.id}
                      onClick={() => handleRevokeSession(sess.id)}
                      className="h-7 px-2.5 rounded-md bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs font-mono cursor-pointer shrink-0 transition-colors"
                    >
                      {revokingSessionId === sess.id ? "Revoking..." : "Revoke"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] font-mono">
                {sessionsLoading
                  ? "Checking active sessions..."
                  : "Only your current verified workspace session is registered."}
              </p>
            )}

            {accountActionMessage && (
              <p className="text-xs text-[var(--warning)] font-mono">{accountActionMessage}</p>
            )}
          </div>

          {/* Danger Zone: Account Deletion */}
          <div className="bento-card p-6 border-[var(--negative)]/30 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  className="text-sm font-semibold text-[var(--negative)] flex items-center gap-2"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  <ShieldAlert className="h-4 w-4" strokeWidth={1.5} />
                  <span>Delete Account</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Permanently remove your profile, interview evaluations, resumes, and application history.
                </p>
              </div>
              {!showDeleteConfirm && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="h-9 px-3.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--negative)]/40 text-[var(--negative)] rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Delete Account</span>
                </button>
              )}
            </div>

            {showDeleteConfirm && (
              <div className="p-4 rounded-lg bg-[var(--bg-app)] border border-[var(--negative)]/40 space-y-3">
                <p className="text-xs text-[var(--text-primary)] font-mono">
                  Type <strong>DELETE</strong> to permanently delete <strong>{currentUser?.email}</strong>:
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="flex-1 surface-input rounded-lg px-3 h-9 text-xs"
                  />
                  <button
                    type="button"
                    disabled={isDeletingAccount}
                    onClick={handleDeleteAccount}
                    className="h-9 px-4 bg-[var(--negative)] text-white rounded-lg text-xs font-medium cursor-pointer"
                  >
                    {isDeletingAccount ? "Deleting..." : "Confirm Permanent Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setDeleteConfirmText("");
                    }}
                    className="h-9 px-3 btn-secondary rounded-lg text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Voice Settings */}
        <div className="lg:col-span-5 space-y-6">
          <VoiceCalibrator />
        </div>
      </div>

      {/* PHOTO PREVIEW LIGHTBOX MODAL */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#02050c]/85 backdrop-blur-md p-4">
          <div className="absolute inset-0 cursor-zoom-out" onClick={() => setIsPreviewOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Profile photo preview"
            className="relative liquid-glass-strong rounded-2xl max-w-lg w-full overflow-hidden flex flex-col z-10"
          >
            <div className="neural-pathway-accent-line" />
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
              <span
                className="text-xs font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Profile photo preview
              </span>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 hover:bg-[var(--bg-raised)] rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="p-6 flex justify-center items-center bg-[var(--bg-app)]">
              <div className="w-64 h-64 sm:w-80 sm:h-80 rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-card)]">
                <img
                  src={profilePhoto}
                  alt="Large Profile Pic"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
