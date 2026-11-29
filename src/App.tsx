import React, { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { apiFetch } from "./lib/api";
import { AppTab, parseAppRoute, routeToPath } from "./lib/router";
import { 
  Sparkles, 
  Terminal, 
  FileText, 
  Send, 
  Building, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Briefcase, 
  Radio, 
  Compass, 
  Search, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Award, 
  RotateCcw, 
  Info, 
  Check, 
  ChevronRight, 
  HelpCircle, 
  BookOpen, 
  Sliders, 
  ExternalLink,
  Clock,
  Activity,
  Trash2,
  Plus,
  Bookmark,
  Zap,
  Smile,
  Copy,
  User,
  Users,
  Lock,
  KeyRound,
  ShieldAlert,
  Loader,
  Sun,
  Moon
} from "lucide-react";

import { 
  Phase, 
  Question, 
  JDAnalysis, 
  QAHistory, 
  FeedbackReport as FeedbackType, 
  CoachingData,
  InterviewerPersona,
  SavedSTARStory,
  InterviewSession,
  JobApplication,
  UserProfile,
  UserActivity
} from "./types";

import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import HomeDashboard from "./components/HomeDashboard";
import AuthPage from "./components/AuthPage";

const InterviewWizard = lazy(() => import("./components/InterviewWizard"));
const ActiveInterview = lazy(() => import("./components/ActiveInterview"));
const JobsExplorer = lazy(() => import("./components/JobsExplorer"));
const AnalyticsView = lazy(() => import("./components/AnalyticsView"));
const StudyHub = lazy(() => import("./components/StudyHub"));
const ProfileSettings = lazy(() => import("./components/ProfileSettings"));
const FeedbackReport = lazy(() => import("./components/FeedbackReport"));
const EnterpriseResumeScanner = lazy(() => import("./components/EnterpriseResumeScanner"));
const VoiceCalibrator = lazy(() => import("./components/VoiceCalibrator"));
const RAGKnowledgeHub = lazy(() => import("./components/RAGKnowledgeHub"));

function mapBackendInterview(rec: any): InterviewSession {
  const created = rec.createdAt || new Date().toISOString();
  return {
    id: rec.id,
    timestamp: new Date(created).toLocaleDateString() + " " + new Date(created).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    company: rec.company || "Target Company",
    role: rec.role || "Software Engineer",
    persona: rec.persona || "mentor",
    analysis: {
      difficulty: rec.difficulty || "Senior",
      skills: [],
      companyTrends: "",
      questions: Array.isArray(rec.questions) ? rec.questions : []
    },
    answers: Array.isArray(rec.answers) ? rec.answers : [],
    evaluation: rec.evaluation || {
      overallRating: "No Hire",
      overallFeedback: "",
      strengths: [],
      improvements: [],
      questionBreakdown: []
    },
    score: typeof rec.score === "number" ? rec.score : 0,
    interviewerCount: rec.interviewerCount || 1
  };
}

function mapBackendStory(rec: any): SavedSTARStory {
  const created = rec.createdAt || new Date().toISOString();
  return {
    id: rec.id,
    timestamp: new Date(created).toLocaleDateString(),
    role: rec.role || rec.title || "STAR Story",
    company: rec.company || "Self Drafted Story",
    situation: rec.situation || "",
    task: rec.task || "",
    action: rec.action || "",
    result: rec.result || "",
    expertStory: rec.expertStory || "",
    title: rec.title,
    createdAt: rec.createdAt
  };
}

function mapBackendApplication(rec: any): JobApplication {
  const companyName = rec.company || "Company";
  return {
    id: rec.id,
    timestamp: rec.appliedAt || rec.createdAt || new Date().toISOString(),
    companyId: companyName.toLowerCase().replace(/[^a-z0-9]+/g, ""),
    companyName,
    roleTitle: rec.role || "Software Engineer",
    roleCategory: rec.roleCategory || "Engineering",
    applicantName: rec.applicantName || "Candidate",
    applicantEmail: rec.applicantEmail || "",
    coverLetter: rec.coverLetter || "",
    status: rec.status || "Submitted",
    appliedSlot: "SQLite Tracked Application",
    screeningFeedback: rec.notes || "",
    matchScore: typeof rec.matchScore === "number" ? rec.matchScore : 0
  };
}

export default function App() {
  const initialRoute = React.useMemo(
    () => parseAppRoute(window.location.pathname, window.location.search),
    []
  );

  // Navigation Tabs & URL-synced routing
  const [activeTab, setActiveTab] = useState<AppTab>(initialRoute.tab);
  const [deepLinkedInterviewId, setDeepLinkedInterviewId] = useState<string | null>(
    initialRoute.interviewId || null
  );
  const [authResetRoute, setAuthResetRoute] = useState<{ active: boolean; token: string }>(() => ({
    active: initialRoute.authMode === "reset",
    token: initialRoute.resetToken || ""
  }));
  
  // Real Authentication states
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [sessionsHistory, setSessionsHistory] = useState<InterviewSession[]>([]);
  const [savedStarStories, setSavedStarStories] = useState<SavedSTARStory[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);

  // Active Simulation variables
  const [activeSessionQuestions, setActiveSessionQuestions] = useState<Question[] | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [activeAnswers, setActiveAnswers] = useState<QAHistory[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<JDAnalysis | null>(null);
  const [isWizardAnalyzing, setIsWizardAnalyzing] = useState(false);
  const [activeInterviewerPersona, setActiveInterviewerPersona] = useState<InterviewerPersona>("mentor");
  const [activeCompany, setActiveCompany] = useState("");
  const [activeRole, setActiveRole] = useState("");
  const [activeDifficulty, setActiveDifficulty] = useState<"Entry" | "Mid" | "Senior" | "Expert">("Senior");
  const [activeInterviewerCount, setActiveInterviewerCount] = useState<number>(1);

  // Post-Interview Evaluation & Replay metadata states
  const [isEvaluationLoading, setIsEvaluationLoading] = useState(false);
  const [latestFeedbackReport, setLatestFeedbackReport] = useState<FeedbackType | null>(null);
  const [activeReplayMeta, setActiveReplayMeta] = useState<{
    company?: string;
    role?: string;
    persona?: string;
    interviewerCount?: number;
    timestamp?: string;
  } | null>(null);

  // Priority Referral Slot modal
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [selectedJobForApply, setSelectedJobForApply] = useState<JobApplication | null>(null);
  const [applyCandidateName, setApplyCandidateName] = useState("Candidate Engineer");
  const [applyCandidateEmail, setApplyCandidateEmail] = useState("candidate@example.com");
  const [applySelectedSlot, setApplySelectedSlot] = useState("Fast-Track Referral Slot (Priority A)");
  const [applySelectedStoryId, setApplySelectedStoryId] = useState("custom");
  const [applyCoverLetter, setApplyCoverLetter] = useState("");
  const [isSubmittingReferral, setIsSubmittingReferral] = useState(false);

  // Toast notifications
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Active Unified Design Theme
  const [theme, setTheme] = useState<"cosmic-dark" | "nordic-slate">(() => {
    return (localStorage.getItem("recruiter_theme") as any) || "cosmic-dark";
  });

  const handleSetTheme = (newTheme: "cosmic-dark" | "nordic-slate") => {
    setTheme(newTheme);
    localStorage.setItem("recruiter_theme", newTheme);
    showNotification(`UI Theme switched to ${newTheme === "nordic-slate" ? "Light Mode" : "Present (Dark) Mode"}`, "success");
  };

  const showNotification = (message: string, type: "success" | "error" | "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Fetch persisted workspace data from SQLite backend
  const loadWorkspaceData = useCallback(async (targetInterviewId?: string | null) => {
    try {
      const [intRes, storyRes, appsRes] = await Promise.all([
        apiFetch("/api/interviews"),
        apiFetch("/api/star-stories"),
        apiFetch("/api/applications")
      ]);

      let mappedSessions: InterviewSession[] = [];
      if (intRes.ok) {
        const intData = await intRes.json();
        if (Array.isArray(intData.interviews)) {
          mappedSessions = intData.interviews.map(mapBackendInterview);
          setSessionsHistory(mappedSessions);
        }
      }

      if (storyRes.ok) {
        const storyData = await storyRes.json();
        if (Array.isArray(storyData.stories)) {
          setSavedStarStories(storyData.stories.map(mapBackendStory));
        }
      }

      if (appsRes.ok) {
        const appsData = await appsRes.json();
        if (Array.isArray(appsData.applications)) {
          setApplications(appsData.applications.map(mapBackendApplication));
        }
      }

      if (targetInterviewId) {
        const matched = mappedSessions.find((s) => s.id === targetInterviewId);
        if (matched) {
          setLatestFeedbackReport(matched.evaluation);
          setActiveAnswers(matched.answers);
          setActiveReplayMeta({
            company: matched.company,
            role: matched.role,
            persona: matched.persona,
            interviewerCount: matched.interviewerCount,
            timestamp: matched.timestamp
          });
        } else {
          const singleRes = await apiFetch(`/api/interviews/${encodeURIComponent(targetInterviewId)}`);
          if (singleRes.ok) {
            const singleData = await singleRes.json();
            if (singleData?.interview) {
              const singleMapped = mapBackendInterview(singleData.interview);
              setLatestFeedbackReport(singleMapped.evaluation);
              setActiveAnswers(singleMapped.answers);
              setActiveReplayMeta({
                company: singleMapped.company,
                role: singleMapped.role,
                persona: singleMapped.persona,
                interviewerCount: singleMapped.interviewerCount,
                timestamp: singleMapped.timestamp
              });
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed loading workspace data from SQLite:", err);
    }
  }, []);

  // Fetch active auth session on mount / login
  const checkActiveAuthSession = useCallback(async (targetInterviewId?: string | null) => {
    try {
      const res = await apiFetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        const userObj = data.user || data;
        if (userObj && (userObj.id || userObj.email || userObj.fullName || userObj.name)) {
          const mappedUser: UserProfile = {
            id: userObj.id,
            name: userObj.fullName || userObj.name || "Candidate",
            email: userObj.email || "",
            roleTitle: userObj.role === "admin" ? "System Administrator" : "Candidate Engineer",
            joinedAt: userObj.createdAt || userObj.joinedAt || new Date().toISOString(),
            avatarEmoji: userObj.role === "admin" ? "🛡️" : "🦊",
            role: userObj.role || "candidate",
            profilePhoto: userObj.profilePhoto || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120",
            phoneNumber: userObj.phoneNumber || ""
          };
          setCurrentUser(mappedUser);
          setApplyCandidateName(mappedUser.name);
          setApplyCandidateEmail(mappedUser.email);
          await loadWorkspaceData(targetInterviewId);
          return;
        }
      }
      setCurrentUser(null);
    } catch (err) {
      console.error("Auth session check failed:", err);
      setCurrentUser(null);
    }
  }, [loadWorkspaceData]);

  const navigateTo = useCallback((tab: AppTab, interviewId?: string) => {
    setActiveTab(tab);
    setDeepLinkedInterviewId(interviewId || null);
    const nextPath = routeToPath(tab, interviewId);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ tab, interviewId }, "", nextPath);
    }
  }, []);

  const handleUpdateCurrentUser = (updated: any) => {
    const userObj = updated.user || updated;
    setCurrentUser((prev: any) => ({
      ...prev,
      ...userObj,
      name: userObj.fullName || userObj.name || prev?.name || "Candidate",
      fullName: userObj.fullName || userObj.name || prev?.fullName || "Candidate",
      phoneNumber: typeof userObj.phoneNumber !== "undefined" ? userObj.phoneNumber : prev?.phoneNumber,
      profilePhoto: userObj.profilePhoto || prev?.profilePhoto
    }));
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/logout", { method: "POST" });
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      setCurrentUser(null);
      setSessionsHistory([]);
      setSavedStarStories([]);
      setApplications([]);
      setLatestFeedbackReport(null);
      setActiveReplayMeta(null);
      setActiveSessionQuestions(null);
      navigateTo("home");
      showNotification("Session logged out successfully.", "success");
    }
  };

  // Mount logic + URL popstate listener
  useEffect(() => {
    if (initialRoute.verifiedEmail !== undefined) {
      showNotification(
        `Email verified${initialRoute.verifiedEmail ? ` for ${initialRoute.verifiedEmail}` : ""}! You can now sign in.`,
        "success"
      );
      window.history.replaceState({}, "", routeToPath(initialRoute.tab, initialRoute.interviewId));
    }

    checkActiveAuthSession(initialRoute.interviewId);

    const onPopState = () => {
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      setAuthResetRoute({
        active: parsed.authMode === "reset",
        token: parsed.resetToken || ""
      });
      setActiveTab(parsed.tab);
      setDeepLinkedInterviewId(parsed.interviewId || null);
      if (parsed.tab === "interview" && parsed.interviewId) {
        setSessionsHistory((current) => {
          const found = current.find((s) => s.id === parsed.interviewId);
          if (found) {
            setLatestFeedbackReport(found.evaluation);
            setActiveAnswers(found.answers);
            setActiveReplayMeta({
              company: found.company,
              role: found.role,
              persona: found.persona,
              interviewerCount: found.interviewerCount,
              timestamp: found.timestamp
            });
          }
          return current;
        });
      } else {
        setLatestFeedbackReport(null);
        setActiveReplayMeta(null);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [checkActiveAuthSession, initialRoute]);

  const handleDeleteSession = async (id: string) => {
    try {
      const res = await apiFetch(`/api/interviews/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete interview session.");
      }
      setSessionsHistory((prev) => prev.filter((s) => s.id !== id));
      if (deepLinkedInterviewId === id) {
        setLatestFeedbackReport(null);
        navigateTo("dashboard");
      }
      showNotification("Previous mock session deleted.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to delete mock session.", "error");
    }
  };

  const handleClearAllSessions = async () => {
    try {
      const res = await apiFetch("/api/interviews", { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to clear interview history.");
      }
      setSessionsHistory([]);
      setLatestFeedbackReport(null);
      showNotification("All previous mock sessions cleared.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to clear interview history.", "error");
    }
  };

  const handleSaveStarStory = async (story: SavedSTARStory): Promise<boolean> => {
    try {
      const res = await apiFetch("/api/star-stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: story.role,
          company: story.company || "Self Drafted Story",
          situation: story.situation,
          task: story.task || "",
          action: story.action || "",
          result: story.result || "",
          expertStory: story.expertStory || "",
          title: story.title || story.role
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || "Failed to save STAR story.");
      }
      const data = await res.json();
      const persisted = data?.story ? mapBackendStory(data.story) : story;
      setSavedStarStories((prev) => [persisted, ...prev]);
      return true;
    } catch (err: any) {
      showNotification(err?.message || "Failed to save STAR story.", "error");
      return false;
    }
  };

  const handleDeleteStarStory = async (id: string) => {
    try {
      const res = await apiFetch(`/api/star-stories/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete STAR story.");
      }
      setSavedStarStories((prev) => prev.filter((s) => s.id !== id));
      showNotification("STAR story removed.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to delete STAR story.", "error");
    }
  };

  const handleApplicationPersisted = (newApp: JobApplication) => {
    setApplications((prev) => [newApp, ...prev]);
  };

  // Trigger JD analysis & formulate questions
  const handleStartSimulation = async (config: {
    company: string;
    role: string;
    jdText: string;
    style: "technical" | "behavioral" | "hybrid";
    difficulty: "Entry" | "Mid" | "Senior" | "Expert";
    persona: "mentor" | "architect" | "product_leader";
    interviewerCount?: number;
  }) => {
    setIsWizardAnalyzing(true);
    setActiveCompany(config.company);
    setActiveRole(config.role);
    setActiveDifficulty(config.difficulty);
    setActiveInterviewerPersona(config.persona);
    const count = config.interviewerCount !== undefined ? config.interviewerCount : 1;
    setActiveInterviewerCount(count);

    try {
      const res = await apiFetch("/api/analyze-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          jd: config.jdText, 
          role: config.role,
          companyName: config.company,
          style: config.style,
          difficulty: config.difficulty,
          persona: config.persona,
          interviewerCount: count
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = errorData?.error?.message || errorData?.error || errorData?.message || "Analysis failed";
        throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
      }

      const data: JDAnalysis = await res.json();
      setActiveAnalysis(data);
      setActiveSessionQuestions(data.questions);
      setCurrentQuestionIndex(0);
      setActiveAnswers([]);

      showNotification("SaaS dynamic simulation compiled. Let's begin!", "success");

    } catch (err: any) {
      showNotification(err.message || "Failed to start simulation. Check connectivity.", "error");
    } finally {
      setIsWizardAnalyzing(false);
    }
  };

  // Move forward through active questions
  const handleNextQuestion = (answerText: string) => {
    if (!activeSessionQuestions) return;
    
    const currentQ = activeSessionQuestions[currentQuestionIndex];
    const newAnswer: QAHistory = {
      questionId: currentQ.id,
      questionText: currentQ.text,
      type: currentQ.type,
      answerText: answerText
    };

    const updatedAnswers = [...activeAnswers, newAnswer];
    setActiveAnswers(updatedAnswers);
    setCurrentQuestionIndex(prev => prev + 1);
  };

  // Submit all answers for grade compilation
  const handleFinishInterview = async (answerText: string) => {
    if (!activeSessionQuestions) return;

    const currentQ = activeSessionQuestions[currentQuestionIndex];
    const finalAnswers = [...activeAnswers, {
      questionId: currentQ.id,
      questionText: currentQ.text,
      type: currentQ.type,
      answerText: answerText
    }];

    // If we finished early (i.e. currentQuestionIndex is not the last index),
    // append remaining questions as "[Skipped/Ended interview early]" so they appear in the final report
    if (currentQuestionIndex < activeSessionQuestions.length - 1) {
      for (let i = currentQuestionIndex + 1; i < activeSessionQuestions.length; i++) {
        finalAnswers.push({
          questionId: activeSessionQuestions[i].id,
          questionText: activeSessionQuestions[i].text,
          type: activeSessionQuestions[i].type,
          answerText: "[Skipped/Ended interview early]"
        });
      }
    }

    setIsEvaluationLoading(true);

    try {
      const res = await apiFetch("/api/evaluate-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: activeRole || "Software Engineer",
          company: activeCompany || "Target Company",
          jd: activeAnalysis?.skills?.join(", ") || activeRole || "Software Engineer",
          companyName: activeCompany,
          difficulty: activeAnalysis?.difficulty || activeDifficulty || "Senior",
          qaPairs: finalAnswers,
          qaList: finalAnswers,
          persona: activeInterviewerPersona,
          interviewerCount: activeInterviewerCount
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = errorData?.error?.message || errorData?.error || errorData?.message || "Evaluation request failed.";
        throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
      }

      const report: FeedbackType & { id?: string; interview?: any } = await res.json();
      setActiveAnswers(finalAnswers);
      setActiveSessionQuestions(null);
      setLatestFeedbackReport(report);

      let computedScore = Number(report.score);
      if (isNaN(computedScore) && report.questionBreakdown && report.questionBreakdown.length > 0) {
        const valid = report.questionBreakdown.map(q => Number(q.score)).filter(s => !isNaN(s));
        if (valid.length > 0) {
          computedScore = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
        }
      }
      computedScore = isNaN(computedScore) ? 0 : Math.max(0, Math.min(100, Math.round(computedScore)));

      // Persist in local state using the authoritative SQLite ID returned by /api/evaluate-interview
      const persistedId = report.interview?.id || report.id || ("session-" + Date.now());
      const newSession: InterviewSession = report.interview
        ? mapBackendInterview(report.interview)
        : {
            id: persistedId,
            timestamp: new Date().toLocaleDateString() + " " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            company: activeCompany,
            role: activeRole,
            persona: activeInterviewerPersona,
            analysis: activeAnalysis || { difficulty: "Senior", skills: [], companyTrends: "", questions: [] },
            answers: finalAnswers,
            evaluation: report,
            score: computedScore,
            interviewerCount: activeInterviewerCount
          };

      setSessionsHistory((prev) => [newSession, ...prev]);
      setActiveReplayMeta({
        company: newSession.company,
        role: newSession.role,
        persona: newSession.persona,
        interviewerCount: newSession.interviewerCount,
        timestamp: newSession.timestamp
      });
      navigateTo("interview", persistedId);
      showNotification("Interview evaluation completed!", "success");

    } catch (err: any) {
      // Do NOT invent scores using word-count heuristics on AI failure; preserve the session so user can retry.
      showNotification(err?.message || "Interview evaluation service is temporarily unavailable. Please try submitting again.", "error");
    } finally {
      setIsEvaluationLoading(false);
    }
  };

  // Launch positions from Careers Search Explorer
  const handlePracticeJobDirect = (company: string, role: string, jdText: string) => {
    const resolvedJd =
      jdText && jdText.trim().length >= 10
        ? jdText
        : `Target Role: ${role} at ${company}. Evaluate technical architecture, problem solving, scalability trade-offs, and STAR behavioral leadership for this role.`;

    setActiveCompany(company);
    setActiveRole(role);
    setLatestFeedbackReport(null);
    navigateTo("interview");
    
    handleStartSimulation({
      company: company,
      role: role,
      jdText: resolvedJd,
      style: "hybrid",
      difficulty: "Senior",
      persona: "mentor"
    });
  };

  // Handle priority referral submit (persisted to SQLite)
  const handleReferralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobForApply) return;

    setIsSubmittingReferral(true);

    try {
      const isAttached = applySelectedStoryId !== "custom";
      const attachedStory = savedStarStories.find(s => s.id === applySelectedStoryId);
      const avgSessionScore = sessionsHistory.length > 0
        ? Math.round(sessionsHistory.reduce((acc, s) => acc + (s.score || 0), 0) / sessionsHistory.length)
        : 0;
      const computedMatchScore = Math.min(100, avgSessionScore > 0 ? avgSessionScore + (isAttached ? 5 : 0) : (isAttached ? 85 : 70));
      const feedbackText = isAttached
        ? `Fast-Track Channel: Attached STAR Story ('${attachedStory?.title || attachedStory?.role || "Story"}').`
        : `Submitted via ${applySelectedSlot}.`;

      const res = await apiFetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: selectedJobForApply.companyName,
          role: selectedJobForApply.roleTitle,
          roleCategory: selectedJobForApply.roleCategory || "Engineering",
          applicantName: applyCandidateName.trim() || currentUser?.name || "Candidate",
          applicantEmail: applyCandidateEmail.trim() || currentUser?.email || "",
          status: isAttached ? "Interview Scheduled" : "Screening",
          coverLetter: applyCoverLetter,
          matchScore: computedMatchScore,
          notes: applyCoverLetter || feedbackText,
          interviewDate: ""
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || "Failed to submit application.");
      }

      showNotification(`Priority application submitted for ${selectedJobForApply.roleTitle}!`, "success");
      const resApps = await apiFetch("/api/applications");
      if (resApps.ok) {
        const appsData = await resApps.json();
        if (Array.isArray(appsData?.applications)) {
          setApplications(appsData.applications.map(mapBackendApplication));
        }
      }
      setIsApplyModalOpen(false);
    } catch (err: any) {
      console.error("Referral submit error:", err);
      showNotification(err?.message || "Failed to submit application.", "error");
    } finally {
      setIsSubmittingReferral(false);
    }
  };

  const handleOpenReferralModal = (job: JobApplication) => {
    setSelectedJobForApply(job);
    setApplySelectedSlot("Fast-Track Referral Slot (Priority A)");
    setApplyCoverLetter("");
    setIsApplyModalOpen(true);
  };

  const handleSetTab = (tab: string) => {
    setLatestFeedbackReport(null);
    navigateTo(tab as AppTab);
  };

  if (!currentUser || authResetRoute.active) {
    return (
      <>
        {notification && (
          <div className={`fixed top-5 right-6 z-50 p-4 rounded-xl border shadow-lg max-w-sm animate-slide-up flex gap-3 items-start text-xs font-mono backdrop-blur-md ${
            notification.type === "success" 
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" 
              : notification.type === "error" 
              ? "bg-rose-500/15 border-rose-500/30 text-rose-300" 
              : "bg-indigo-500/15 border-indigo-500/30 text-indigo-300"
          }`}>
            <span className="w-2 h-2 rounded-full bg-current mt-1.5 shrink-0" />
            <p>{notification.message}</p>
          </div>
        )}
        <AuthPage 
          onLoginSuccess={() => {
            setAuthResetRoute({ active: false, token: "" });
            checkActiveAuthSession(deepLinkedInterviewId);
          }} 
          showNotification={showNotification}
          initialView={authResetRoute.active ? "reset" : "login"}
          initialResetToken={authResetRoute.token}
          onExitResetFlow={() => {
            setAuthResetRoute({ active: false, token: "" });
          }}
          onPasswordResetSuccess={() => {
            setCurrentUser(null);
            setAuthResetRoute({ active: false, token: "" });
          }}
        />
      </>
    );
  }

  if (currentUser && activeSessionQuestions) {
    return (
      <>
        {notification && (
          <div className={`fixed top-5 right-6 z-50 p-4 rounded-xl border shadow-lg max-w-sm animate-slide-up flex gap-3 items-start text-xs font-mono ${
            notification.type === "success" 
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
              : notification.type === "error" 
              ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
              : "bg-indigo-500/10 border-indigo-500/20 text-indigo-400"
          }`}>
            <span className="w-2 h-2 rounded-full bg-current mt-1.5 shrink-0" />
            <p>{notification.message}</p>
          </div>
        )}
        {isEvaluationLoading && (
          <div className="fixed inset-0 z-50 bg-[#09090B]/95 backdrop-blur-xl flex items-center justify-center p-6">
            <div className="text-center max-w-xl mx-auto space-y-5 animate-fade-in">
              <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
                <Loader className="h-10 w-10 text-[#6D5EF8] animate-spin" />
                <Sparkles className="h-4 w-4 text-[#6D5EF8] absolute m-auto animate-pulse" />
              </div>
              <h3 className="text-base font-bold text-white">Compiling AI Evaluation Scorecard...</h3>
              <p className="text-xs text-slate-400 font-mono leading-relaxed">
                Aggregating system design trade-offs, quantifying communication pace, measuring keyword metrics, and rating answers against elite hiring bars. One moment...
              </p>
            </div>
          </div>
        )}
        <ActiveInterview 
          questions={activeSessionQuestions} 
          currentQuestionIndex={currentQuestionIndex} 
          onNextQuestion={handleNextQuestion} 
          onFinishInterview={handleFinishInterview} 
          persona={activeInterviewerPersona} 
          companyName={activeCompany} 
          roleName={activeRole} 
          interviewerCount={activeInterviewerCount}
          currentUser={currentUser}
          onExitSession={() => {
            setActiveSessionQuestions(null);
            navigateTo("home");
            showNotification("Exited live simulation session.", "info");
          }}
        />
      </>
    );
  }

  return (
    <div className={`flex min-h-screen text-[var(--text-main,#F4F4F5)] font-sans theme-${theme} bg-[var(--bg-app,#09090B)]`}>
      
      {/* Sidebar navigation */}
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={handleSetTab} 
        currentUser={currentUser}
        onOpenProfile={() => handleSetTab("profile")}
      />

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
        
        {/* Top Header */}
        <header className="sticky top-0 z-40 bg-[#09090B]/70 backdrop-blur-xl border-b border-white/10 px-6 py-3.5 flex items-center justify-between shadow-[0_4px_20px_0_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-2 glass-pill px-3 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]" />
            <span className="text-[10px] font-bold text-slate-300 uppercase font-mono tracking-wider">Recruiter Agent Active</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Elegant Sun / Moon Toggle Button */}
            <div className="flex items-center gap-1 glass-pill p-1 rounded-xl">
              <button
                onClick={() => handleSetTheme("nordic-slate")}
                title="Light Mode (Sun)"
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                  theme === "nordic-slate"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => handleSetTheme("cosmic-dark")}
                title="Present Mode (Moon)"
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                  theme === "cosmic-dark"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 glass-pill px-3 py-1 rounded-xl">
              <div className="w-5 h-5 rounded-full overflow-hidden bg-slate-800 border border-white/20 flex items-center justify-center shrink-0">
                {currentUser?.profilePhoto ? (
                  <img src={currentUser.profilePhoto} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <span className="text-[10px]">{currentUser?.avatarEmoji || "🦊"}</span>
                )}
              </div>
              <span className="text-[10.5px] font-bold text-slate-200 font-mono">
                Candidate: {currentUser.name}
              </span>
            </div>
          </div>
        </header>

        {/* Workspace body */}
        <main className="flex-1 flex flex-col p-6 max-w-7xl w-full mx-auto space-y-6">
          
          {/* Toast Notification */}
          {notification && (
            <div className={`fixed top-18 right-6 z-50 p-4 rounded-xl border shadow-lg max-w-sm animate-slide-up flex gap-3 items-start text-xs font-mono ${
              notification.type === "success" 
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                : notification.type === "error" 
                ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                : "bg-indigo-500/10 border-indigo-500/20 text-indigo-400"
            }`}>
              <span className="w-2 h-2 rounded-full bg-current mt-1.5 shrink-0" />
              <p>{notification.message}</p>
            </div>
          )}

          {/* AI Scorecard compile status */}
          {isEvaluationLoading && (
            <div className="py-24 text-center max-w-xl mx-auto space-y-5 animate-fade-in">
              <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
                <Loader className="h-10 w-10 text-[#6D5EF8] animate-spin" />
                <Sparkles className="h-4 w-4 text-[#6D5EF8] absolute m-auto animate-pulse" />
              </div>
              <h3 className="text-base font-bold text-white">Compiling AI Evaluation Scorecard...</h3>
              <p className="text-xs text-slate-400 font-mono leading-relaxed">
                Aggregating system design trade-offs, quantifying communication pace, measuring keyword metrics, and rating answers against elite hiring bars. One moment...
              </p>
            </div>
          )}

          {/* TAB 1: HOME PANEL */}
          {!isEvaluationLoading && activeTab === "home" && (
            <HomeDashboard 
              currentUser={currentUser} 
              sessionsHistory={sessionsHistory} 
              onStartInterview={() => handleSetTab("interview")}
              onExploreCompanies={() => handleSetTab("jobs")}
              onNavigateToStudy={() => handleSetTab("study")}
              onNavigateToResume={() => handleSetTab("resume")}
              onNavigateToCalibrate={() => handleSetTab("calibrate")}
            />
          )}

          <Suspense
            fallback={
              <div className="py-20 text-center space-y-3 animate-fade-in">
                <Loader className="h-7 w-7 text-[#6D5EF8] animate-spin mx-auto" />
                <p className="text-xs text-slate-400 font-mono">Loading workspace module...</p>
              </div>
            }
          >
            {/* TAB 2: INTERVIEW SIMULATOR */}
            {!isEvaluationLoading && activeTab === "interview" && (
              <>
                {!activeSessionQuestions && !latestFeedbackReport && (
                  <InterviewWizard 
                    onStartSimulation={handleStartSimulation} 
                    isAnalyzing={isWizardAnalyzing} 
                    sessionsHistory={sessionsHistory}
                  />
                )}

                {activeSessionQuestions && (
                  <ActiveInterview 
                    questions={activeSessionQuestions} 
                    currentQuestionIndex={currentQuestionIndex} 
                    onNextQuestion={handleNextQuestion} 
                    onFinishInterview={handleFinishInterview} 
                    persona={activeInterviewerPersona} 
                    companyName={activeCompany} 
                    roleName={activeRole} 
                    interviewerCount={activeInterviewerCount}
                  />
                )}

                {latestFeedbackReport && !activeSessionQuestions && (
                  <FeedbackReport 
                    evaluation={latestFeedbackReport} 
                    onBackToDashboard={() => {
                      setLatestFeedbackReport(null);
                      setActiveReplayMeta(null);
                      navigateTo("home");
                    }} 
                    onNavigateToStudy={() => {
                      setLatestFeedbackReport(null);
                      setActiveReplayMeta(null);
                      navigateTo("study");
                    }} 
                    questions={activeAnswers.map(ans => ({ id: ans.questionId, text: ans.questionText, expectedFocus: "", type: ans.type }))}
                    answers={activeAnswers}
                    sessionMeta={activeReplayMeta || undefined}
                  />
                )}
              </>
            )}

            {/* TAB 3: JOBS BOARD */}
            {!isEvaluationLoading && activeTab === "jobs" && (
              <JobsExplorer 
                applications={applications} 
                onPracticeJob={handlePracticeJobDirect} 
                onOpenApplyModal={handleOpenReferralModal} 
                onApplicationSubmitted={handleApplicationPersisted}
                savedStarStories={savedStarStories}
                currentUser={currentUser}
              />
            )}

            {/* TAB 4: CALIBRATION METRICS / ANALYTICS */}
            {!isEvaluationLoading && activeTab === "dashboard" && (
              <AnalyticsView 
                currentUser={currentUser} 
                sessionsHistory={sessionsHistory} 
                onStartInterview={() => handleSetTab("interview")}
                onDeleteSession={handleDeleteSession}
                onClearAllSessions={handleClearAllSessions}
                onViewFeedback={(feedback, sessionId) => {
                  const matched = sessionId ? sessionsHistory.find(s => s.id === sessionId) : undefined;
                  if (matched) {
                    setActiveAnswers(matched.answers);
                    setActiveReplayMeta({
                      company: matched.company,
                      role: matched.role,
                      persona: matched.persona,
                      interviewerCount: matched.interviewerCount,
                      timestamp: matched.timestamp
                    });
                  }
                  setLatestFeedbackReport(feedback);
                  navigateTo("interview", sessionId);
                }}
              />
            )}

            {/* TAB 5: STUDY WORKBOOK CORE */}
            {!isEvaluationLoading && activeTab === "study" && (
              <StudyHub 
                currentUser={currentUser} 
                savedStarStories={savedStarStories} 
                onSaveStarStory={handleSaveStarStory} 
                onDeleteStarStory={handleDeleteStarStory} 
                onUseTemplate={handlePracticeJobDirect}
              />
            )}

            {/* TAB 6: SETTINGS PROFILE */}
            {!isEvaluationLoading && activeTab === "profile" && (
              <ProfileSettings 
                currentUser={currentUser} 
                sessionsHistory={sessionsHistory}
                savedStarStories={savedStarStories}
                applications={applications}
                onLogout={handleLogout}
                onUpdateUser={handleUpdateCurrentUser}
              />
            )}

            {/* TAB 7: ATS RESUME SCANNER */}
            {!isEvaluationLoading && activeTab === "resume" && (
              <EnterpriseResumeScanner currentUser={currentUser} />
            )}

            {/* TAB 8: VOICE CALIBRATOR */}
            {!isEvaluationLoading && activeTab === "calibrate" && (
              <VoiceCalibrator />
            )}

            {/* TAB 9: RAG KNOWLEDGE BASE & RETRIEVAL HUB */}
            {!isEvaluationLoading && activeTab === "rag" && (
              <RAGKnowledgeHub />
            )}
          </Suspense>

          {/* Copyright Footer */}
          {activeTab === "profile" && (
            <footer id="recruiter-footer" className="mt-auto pt-6 pb-2 border-t border-[#1F2937]/40 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 font-mono tracking-wide gap-2">
              <span>&copy; {new Date().getFullYear()} Recruiter AI Pro. All rights reserved.</span>
              <div className="flex gap-3 text-[10px] text-slate-600">
                <span>Security Shield Active</span>
                <span>•</span>
                <span>v2.5 Production</span>
              </div>
            </footer>
          )}

        </main>
      </div>

      {/* Mobile bottom navigation bar */}
      <BottomNav 
        activeTab={activeTab} 
        setActiveTab={handleSetTab} 
        currentUser={currentUser}
      />

      {/* MODAL 2: PRIORITY REFERRAL APPLICATION FORM */}
      {isApplyModalOpen && selectedJobForApply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#111827] border border-[#27272A] max-w-lg w-full rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div>
              <span className="text-[9px] font-bold text-[#6D5EF8] uppercase font-mono tracking-wider">Direct Recruiting Loop</span>
              <h3 className="text-sm font-bold text-white font-sans mt-0.5">Priority Referral Submission</h3>
              <p className="text-[10px] text-slate-500 mt-1">Applying for: <strong>{selectedJobForApply.roleTitle}</strong> at <strong>{selectedJobForApply.companyName}</strong></p>
            </div>

            <form onSubmit={handleReferralSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono mb-1.5">Candidate Name</label>
                  <input
                    type="text"
                    className="w-full bg-[#09090B] border border-[#27272A] text-slate-300 rounded-lg p-2.5 text-xs focus:outline-none"
                    value={applyCandidateName}
                    onChange={(e) => setApplyCandidateName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono mb-1.5">Email Address</label>
                  <input
                    type="email"
                    className="w-full bg-[#09090B] border border-[#27272A] text-slate-300 rounded-lg p-2.5 text-xs focus:outline-none"
                    value={applyCandidateEmail}
                    onChange={(e) => setApplyCandidateEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono mb-1.5">Attach Practiced Behavioral Story (Boosts ATS Score to 90%+)</label>
                <select
                  value={applySelectedStoryId}
                  onChange={(e) => setApplySelectedStoryId(e.target.value)}
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-300 rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#6D5EF8]"
                >
                  <option value="custom">No attached story (Apply with resume only)</option>
                  {savedStarStories.map(story => (
                    <option key={story.id} value={story.id}>
                      {story.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono mb-1.5">Selected Referral Priority Channel</label>
                <select
                  value={applySelectedSlot}
                  onChange={(e) => setApplySelectedSlot(e.target.value)}
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-300 rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#6D5EF8]"
                >
                  <option value="Fast-Track Referral Slot (Priority A)">Fast-Track Referral Slot (Priority A) - Instant partner screening</option>
                  <option value="Standard Direct Application Slot">Standard Direct Application Slot - Standard queue review</option>
                </select>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono mb-1.5">Brief Cover Commentary / Career Objective</label>
                <textarea
                  rows={3}
                  placeholder="Tell our recruiting coordinator why you're a standout systems engineer fit..."
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-300 rounded-xl p-3 text-xs focus:outline-none focus:border-[#6D5EF8] leading-relaxed"
                  value={applyCoverLetter}
                  onChange={(e) => setApplyCoverLetter(e.target.value)}
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 border border-[#27272A] text-slate-400 hover:text-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReferral}
                  className="flex-1 py-2.5 bg-[#6D5EF8] hover:bg-[#6D5EF8]/90 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {isSubmittingReferral ? "Submitting Referral..." : "Submit Priority Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
