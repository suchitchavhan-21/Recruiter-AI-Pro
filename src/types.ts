export type Phase = 
  | "PHASE1_INPUT" 
  | "PHASE1_SUMMARY" 
  | "PHASE2_INTERVIEW" 
  | "PHASE3_FEEDBACK" 
  | "PHASE4_COACHING";

export type InterviewQuestionType =
  | "technical"
  | "behavioral"
  | "coding"
  | "system-design"
  | "leadership"
  | "situational";

export interface Question {
  id: number;
  text: string;
  type: InterviewQuestionType;
  expectedFocus: string;
}

export interface JDAnalysis {
  difficulty: "Entry" | "Mid" | "Senior" | "Expert" | string;
  skills: string[];
  companyTrends: string;
  questions: Question[];
  searchSources?: { title: string; uri: string }[];
}

export interface QAHistory {
  questionId: number;
  questionText: string;
  type: InterviewQuestionType;
  answerText: string;
  followUpQuestion?: string;
  followUpGap?: string;
}

export interface PanelInterviewerFeedback {
  score: number;
  feedback: string;
  strengths: string[];
  weaknesses: string[];
}

export interface FeedbackReport {
  overallRating: "Strong Hire" | "Lean Hire" | "No Hire" | string;
  overallFeedback: string;
  strengths: string[];
  improvements: string[];
  score?: number;
  questionBreakdown: {
    questionText: string;
    critique: string;
    modelAnswer: string;
    questionId?: number;
    score?: number;
    feedback?: string;
    modelAnswerSuggestion?: string;
  }[];
  // AI Panel Simulator fields:
  interviewerCount?: number;
  panelFeedback?: {
    hr?: PanelInterviewerFeedback;
    technical?: PanelInterviewerFeedback;
    hiringManager?: PanelInterviewerFeedback;
  };
  mistakesMade?: string[];
  idealAnswers?: string[];
  hiringRecommendation?: string;
  practicePlan?: string[];
}

export interface CoachingData {
  feedback: string;
  modelAnswerSuggestion: string;
}

export type InterviewerPersona = "mentor" | "architect" | "product_leader";

export interface SavedSTARStory {
  id: string;
  timestamp: string;
  role: string;
  company: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  expertStory: string;
  // Optional extension fields for redesigned layout
  title?: string;
  createdAt?: string;
  coachingNotes?: string;
  modelAnswer?: string;
}

export interface InterviewSession {
  id: string;
  timestamp: string;
  role: string;
  company: string;
  persona: InterviewerPersona;
  analysis: JDAnalysis;
  answers: QAHistory[];
  evaluation: FeedbackReport;
  score: number; // calculated overall rating score (e.g. 92) for charting
  interviewerCount?: number;
}

export interface JobApplication {
  id: string;
  timestamp: string;
  companyId: string;
  companyName: string;
  roleTitle: string;
  roleCategory: string;
  applicantName: string;
  applicantEmail: string;
  selectedStoryId?: string;
  coverLetter: string;
  status: "Submitted" | "Screening" | "Interview Scheduled" | "Offered" | "Closed";
  appliedSlot: string;
  screeningFeedback: string;
  matchScore: number;
  jdFullText?: string;
  skillsRequired?: string[];
  location?: string;
  salaryRange?: string;
  remoteBadge?: boolean;
  difficultyBadge?: string;
  category?: string;
  industryContext?: string;
  department?: string;
}

export type UserRole =
  | "candidate"
  | "support_admin"
  | "ai_ops_admin"
  | "security_auditor"
  | "platform_admin"
  | "super_admin";

export function isClientAdminRole(role?: string | null): boolean {
  return Boolean(
    role &&
      role !== "candidate" &&
      ["support_admin", "ai_ops_admin", "security_auditor", "platform_admin", "super_admin", "admin"].includes(role)
  );
}

export interface UserProfile {
  id: string;
  name: string;
  fullName?: string;
  email: string;
  roleTitle: string;
  joinedAt: string;
  avatarEmoji: string;
  role?: UserRole;
  isAdmin?: boolean;
  permissions?: string[];
  mfaEnabled?: boolean;
  profilePhoto?: string;
  phoneNumber?: string;
}

export interface UserActivity {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  type: string; // "interview_started" | "interview_evaluated" | "star_story_saved" | "job_applied" | "profile_created"
  timestamp: string;
  details: string;
  metadata?: any;
}



