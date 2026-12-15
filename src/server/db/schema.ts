import type { PermissionKey, UserRole } from "../security/rbac";

export interface User {
  id: string; // UUID primary key
  fullName: string;
  email: string;
  phoneNumber: string;
  passwordHash: string;
  profilePhoto: string;
  role: UserRole;
  provider: "local" | "google" | "github" | "linkedin";
  emailVerified: boolean;
  verificationToken?: string; // SHA-256 hash of raw verification token
  verificationTokenExpires?: string;
  resetPasswordToken?: string; // SHA-256 hash of raw reset token
  resetPasswordExpires?: string;
  lastLogin?: string;
  accountStatus: "active" | "inactive" | "blocked";
  tokenVersion?: number;
  failedLoginAttempts?: number;
  lockedUntil?: string;
  passwordResetRequired?: boolean;
  mfaEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  id: string; // Session ID
  userId: string;
  device: string;
  browser: string;
  operatingSystem: string;
  ipAddress: string;
  country: string;
  loginTime: string;
  logoutTime?: string;
  refreshTokenHash: string;
  rotatedFromSessionId?: string;
  revokeReason?: string;
  mfaVerified?: boolean;
  authTime?: number;
  isActive: boolean;
  expiresAt: string;
}

export interface UserActivity {
  id: string;
  userId: string;
  activityType: string;
  activityName: string;
  description: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface InterviewSessionRecord {
  id: string;
  userId: string;
  company: string;
  role: string;
  difficulty: "Entry" | "Mid" | "Senior" | "Expert";
  interviewerCount: number;
  persona: string;
  state: "CREATED" | "PREPARING" | "READY" | "ACTIVE" | "PAUSED" | "EVALUATING" | "COMPLETED" | "CANCELLED";
  score: number;
  timeTaken: string;
  questions: Array<{
    id: number;
    text: string;
    type: "technical" | "behavioral";
    expectedFocus?: string;
    topic?: string;
    timeLimitSeconds?: number;
  }>;
  answers: Array<{
    questionId: number;
    questionText: string;
    type: "technical" | "behavioral";
    answerText: string;
    followUpQuestion?: string;
    followUpGap?: string;
    durationSeconds?: number;
    interrupted?: boolean;
    confidenceScore?: number;
  }>;
  evaluation: {
    overallRating: string;
    overallFeedback: string;
    strengths: string[];
    improvements: string[];
    score?: number;
    questionBreakdown?: Array<{
      questionText: string;
      critique: string;
      modelAnswer: string;
      score?: number;
      feedback?: string;
    }>;
    panelFeedback?: Record<string, any>;
    mistakesMade?: string[];
    idealAnswers?: string[];
    hiringRecommendation?: string;
    practicePlan?: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export type ResumeDocumentFormat = "pdf" | "docx" | "doc" | "txt" | "md";

export interface ResumeSuggestionState {
  status: "pending" | "accepted" | "rejected";
  customSuggested?: string;
  targetSection?: string;
  updatedAt: string;
}

export interface ResumeRecord {
  id: string;
  userId: string;
  resumeName: string;
  fileSize: number;
  fileMimeType: string;
  originalFormat?: ResumeDocumentFormat;
  originalExtension?: string;
  originalStorageKey?: string;
  editedStorageKey?: string;
  atsScore: number;
  matchScore?: number;
  baselineAtsScore?: number;
  baselineMatchScore?: number;
  targetRole?: string;
  parsedContent?: string;
  editorHtml?: string;
  editorText?: string;
  suggestionStates?: Record<string, ResumeSuggestionState>;
  analysis?: Record<string, any>;
  suggestions?: Array<Record<string, any>>;
  fileUrl?: string;
  lastSavedAt?: string;
  lastExportFormat?: string;
  lastExportedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeRevisionRecord {
  id: string;
  resumeId: string;
  userId: string;
  revisionNumber: number;
  label: string;
  editorHtml: string;
  editorText: string;
  suggestionStates?: Record<string, ResumeSuggestionState>;
  atsScore?: number;
  matchScore?: number;
  createdAt: string;
}

export interface JobApplicationRecord {
  id: string;
  userId: string;
  company: string;
  role: string;
  roleCategory: string;
  applicantName: string;
  applicantEmail: string;
  status: "Screening" | "Interview Scheduled" | "Rejected" | "Offer Extended" | "Submitted" | "Offered" | "Closed";
  coverLetter?: string;
  matchScore?: number;
  notes?: string;
  interviewDate?: string;
  appliedAt: string;
  updatedAt: string;
}

export interface SavedSTARStoryRecord {
  id: string;
  userId: string;
  role: string;
  company: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  expertStory: string;
  title?: string;
  coachingNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AuditResult = "SUCCESS" | "DENIED" | "FAILURE";

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  result: AuditResult;
  reason?: string;
  requestId: string;
  ipAddress: string;
  details: string;
  metadata?: Record<string, any>;
  timestamp: string;
}

export interface AdminInvitationRecord {
  id: string;
  email: string;
  targetRole: Exclude<UserRole, "candidate">;
  tokenHash: string;
  invitedBy: string;
  invitedByEmail: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  acceptedAt?: string;
  acceptedUserId?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface UserMfaRecord {
  userId: string;
  secretEncrypted: string;
  recoveryCodesHash: string[];
  enabled: boolean;
  verifiedAt?: string;
  updatedAt: string;
}

export interface RoleRecord {
  key: UserRole;
  name: string;
  description: string;
  rank: number;
  isSystem: boolean;
  permissions: PermissionKey[];
}

export interface PlatformSettingsMap {
  initial_setup_completed: boolean;
  maintenance_mode: boolean;
  allow_registration: boolean;
  require_admin_mfa: boolean;
  max_failed_logins: number;
  lockout_minutes: number;
  ai_daily_user_limit: number;
  default_ai_model: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AIUsageRecord {
  id: string;
  userId: string;
  action: string;
  model: string;
  estimatedTokens: number;
  createdAt: string;
}

export interface DatabaseState {
  users: User[];
  sessions: UserSession[];
  activities: UserActivity[];
  interviews: InterviewSessionRecord[];
  resumes: ResumeRecord[];
  applications: JobApplicationRecord[];
  starStories: SavedSTARStoryRecord[];
  auditLogs: AdminAuditLog[];
}
