import { UserRole } from "../../types";

export interface User {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  profilePhoto?: string;
  role: UserRole;
  roleTitle?: string;
  isAdmin?: boolean;
  permissions?: string[];
  mfaEnabled?: boolean;
  emailVerified: boolean;
  createdAt?: string;
  lastLogin?: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  requiresMfa?: boolean;
  mfaChallengeToken?: string;
  accessToken?: string;
  refreshToken?: string;
  user?: User;
  verificationLink?: string;
  resetLink?: string;
  resetToken?: string;
  resetGrant?: string;
  expiresInSeconds?: number;
  unverifiedUser?: {
    email: string;
    verificationLink?: string;
  };
  error?: {
    code: string;
    message: string;
  };
}

export interface LoginRequest {
  email: string;
  password: string;
  mfaCode?: string;
  recoveryCode?: string;
  rememberMe?: boolean;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  profilePhoto?: string;
  agreeTerms: boolean;
}

export interface AcceptInvitationRequest {
  token: string;
  fullName?: string;
  phoneNumber?: string;
  password: string;
  confirmPassword: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface AuthError {
  code?: string;
  message: string;
}

export type AuthView = "login" | "register" | "forgot" | "reset" | "mfa" | "invite";
