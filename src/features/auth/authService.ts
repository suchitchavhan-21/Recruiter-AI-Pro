import { apiFetch } from "../../lib/api";
import {
  AcceptInvitationRequest,
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest
} from "./authTypes";

export class AuthService {
  /**
   * Log in user with email & password (plus optional MFA code)
   */
  static async login(data: LoginRequest): Promise<AuthResponse> {
    const res = await apiFetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: data.email.trim(),
        password: data.password,
        ...(typeof data.rememberMe === "boolean" ? { rememberMe: data.rememberMe } : {}),
        ...(data.mfaCode ? { mfaCode: data.mfaCode.trim() } : {}),
        ...(data.recoveryCode ? { recoveryCode: data.recoveryCode.trim() } : {})
      })
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error?.message || body?.message || "Invalid email or password.";
      const errorObj = new Error(message) as Error & { code?: string; unverifiedUser?: any };
      errorObj.code = body?.error?.code;
      if (body?.unverifiedUser) {
        errorObj.unverifiedUser = body.unverifiedUser;
      }
      throw errorObj;
    }

    return body as AuthResponse;
  }

  /**
   * Complete second-step MFA challenge during sign-in
   */
  static async verifyMfaLogin(payload: {
    mfaChallengeToken: string;
    code?: string;
    recoveryCode?: string;
  }): Promise<AuthResponse> {
    const res = await apiFetch("/api/auth/mfa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message || body?.message || "Invalid MFA verification code.");
    }
    return body as AuthResponse;
  }

  /**
   * Accept single-use administrator invitation token
   */
  static async acceptInvitation(data: AcceptInvitationRequest): Promise<AuthResponse> {
    const res = await apiFetch("/api/auth/accept-invitation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message || body?.message || "Failed to accept administrator invitation.");
    }
    return body as AuthResponse;
  }

  /**
   * Register candidate account
   */
  static async register(data: RegisterRequest): Promise<AuthResponse> {
    const res = await apiFetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: data.fullName.trim(),
        email: data.email.toLowerCase().trim(),
        phoneNumber: data.phoneNumber.trim(),
        password: data.password,
        confirmPassword: data.confirmPassword,
        profilePhoto: data.profilePhoto,
        agreeTerms: data.agreeTerms
      })
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error?.message || body?.message || "Registration failed.";
      const errorObj = new Error(message) as Error & { code?: string };
      errorObj.code = body?.error?.code;
      throw errorObj;
    }

    return body as AuthResponse;
  }

  /**
   * Request password reset instructions
   */
  static async forgotPassword(data: ForgotPasswordRequest): Promise<AuthResponse> {
    const res = await apiFetch("/api/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: data.email.toLowerCase().trim()
      })
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error?.message || body?.message || "Failed to process password reset.";
      throw new Error(message);
    }

    return body as AuthResponse;
  }

  /**
   * Verify 8-digit email OTP to obtain single-use reset grant
   */
  static async verifyResetOtp(email: string, otp: string): Promise<AuthResponse> {
    const res = await apiFetch("/api/auth/verify-reset-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.toLowerCase().trim(),
        otp: otp.trim()
      })
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message || body?.message || "Invalid or expired verification code.");
    }

    return body as AuthResponse;
  }

  /**
   * Reset password with issued single-use reset grant or admin recovery token
   */
  static async resetPassword(data: ResetPasswordRequest): Promise<AuthResponse> {
    const res = await apiFetch("/api/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grantToken: data.token.trim(),
        token: data.token.trim(),
        password: data.password,
        confirmPassword: data.confirmPassword
      })
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error?.message || body?.message || "Failed to update password.";
      throw new Error(message);
    }

    return body as AuthResponse;
  }

  /**
   * Verify email address with token
   */
  static async verifyEmail(token: string): Promise<boolean> {
    const res = await apiFetch(`/api/verify-email?token=${encodeURIComponent(token)}`);
    return res.ok;
  }

  /**
   * Log out active session
   */
  static async logout(): Promise<void> {
    await apiFetch("/api/logout", { method: "POST" });
  }
}
