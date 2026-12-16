import { useState, useCallback } from "react";
import { apiFetch } from "../lib/api";
import {
  FeedbackReport,
  InterviewSession,
  InterviewerPersona,
  JDAnalysis,
  QAHistory,
  Question
} from "../types";
import { ReplayMeta, mapBackendInterview } from "./useAuthWorkspace";

interface SimulationConfig {
  company: string;
  role: string;
  jdText: string;
  style: "behavioral" | "technical" | "system_design" | "coding" | "leadership" | "hybrid" | "custom";
  customStyleFocus?: string;
  difficulty: "Entry" | "Mid" | "Senior" | "Expert";
  seniorityLevel?: string;
  persona: "mentor" | "architect" | "product_leader";
  interviewerCount?: number;
  useRagContext?: boolean;
  resumeContext?: string;
  resumeGaps?: string[];
}

interface UseInterviewFlowOptions {
  showNotification: (message: string, type: "success" | "error" | "info") => void;
  navigateToInterview: (interviewId?: string) => void;
  onSessionCompleted: (session: InterviewSession) => void;
}

/**
 * Orchestrates live mock interview simulation state: JD analysis, question stepping,
 * AI rubric evaluation, and saved session replay hydration.
 */
export function useInterviewFlow({
  showNotification,
  navigateToInterview,
  onSessionCompleted
}: UseInterviewFlowOptions) {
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
  const [activeResumeGaps, setActiveResumeGaps] = useState<string[]>([]);

  const [isEvaluationLoading, setIsEvaluationLoading] = useState(false);
  const [latestFeedbackReport, setLatestFeedbackReport] = useState<FeedbackReport | null>(null);
  const [activeReplayMeta, setActiveReplayMeta] = useState<ReplayMeta | null>(null);

  const hydrateReplayFromSession = useCallback((session: InterviewSession) => {
    setLatestFeedbackReport(session.evaluation);
    setActiveAnswers(session.answers);
    setActiveReplayMeta({
      company: session.company,
      role: session.role,
      persona: session.persona,
      interviewerCount: session.interviewerCount,
      timestamp: session.timestamp
    });
  }, []);

  const clearReplayAndActiveSession = useCallback(() => {
    setLatestFeedbackReport(null);
    setActiveReplayMeta(null);
    setActiveSessionQuestions(null);
  }, []);

  const clearReplayReport = useCallback(() => {
    setLatestFeedbackReport(null);
    setActiveReplayMeta(null);
  }, []);

  const handleStartSimulation = async (config: SimulationConfig) => {
    setIsWizardAnalyzing(true);
    setActiveCompany(config.company);
    setActiveRole(config.role);
    setActiveDifficulty(config.difficulty);
    setActiveInterviewerPersona(config.persona);
    setActiveResumeGaps(Array.isArray(config.resumeGaps) ? config.resumeGaps : []);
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
          ...(config.style === "custom" && config.customStyleFocus
            ? { customStyleFocus: config.customStyleFocus }
            : {}),
          difficulty: config.difficulty,
          ...(config.seniorityLevel ? { seniorityLevel: config.seniorityLevel } : {}),
          persona: config.persona,
          interviewerCount: count,
          useRagContext: config.useRagContext,
          ...(config.resumeContext ? { resumeContext: config.resumeContext } : {}),
          ...(config.resumeGaps?.length ? { resumeGaps: config.resumeGaps } : {})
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
      showNotification("Interview simulation compiled. Let's begin!", "success");
    } catch (err: any) {
      showNotification(err.message || "Failed to start simulation. Check connectivity.", "error");
    } finally {
      setIsWizardAnalyzing(false);
    }
  };

  const handleNextQuestion = (
    answerText: string,
    followUpMeta?: { followUpQuestion?: string; followUpGap?: string }
  ) => {
    if (!activeSessionQuestions || currentQuestionIndex < 0 || currentQuestionIndex >= activeSessionQuestions.length) return;
    const currentQ = activeSessionQuestions[currentQuestionIndex];
    const newAnswer: QAHistory = {
      questionId: currentQ.id,
      questionText: currentQ.text,
      type: currentQ.type,
      answerText,
      ...(followUpMeta?.followUpQuestion ? { followUpQuestion: followUpMeta.followUpQuestion } : {}),
      ...(followUpMeta?.followUpGap ? { followUpGap: followUpMeta.followUpGap } : {})
    };
    setActiveAnswers((prev) => [...prev, newAnswer]);
    setCurrentQuestionIndex((prev) => prev + 1);
  };

  const handleFinishInterview = async (
    answerText: string,
    followUpMeta?: { followUpQuestion?: string; followUpGap?: string }
  ) => {
    if (!activeSessionQuestions || isEvaluationLoading) return;
    if (currentQuestionIndex < 0 || currentQuestionIndex >= activeSessionQuestions.length) return;

    const currentQ = activeSessionQuestions[currentQuestionIndex];
    const finalAnswers: QAHistory[] = [
      ...activeAnswers,
      {
        questionId: currentQ.id,
        questionText: currentQ.text,
        type: currentQ.type,
        answerText,
        ...(followUpMeta?.followUpQuestion ? { followUpQuestion: followUpMeta.followUpQuestion } : {}),
        ...(followUpMeta?.followUpGap ? { followUpGap: followUpMeta.followUpGap } : {})
      }
    ];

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

      const report: FeedbackReport & { id?: string; interview?: any } = await res.json();
      setActiveAnswers(finalAnswers);
      setActiveSessionQuestions(null);
      setLatestFeedbackReport(report);

      let computedScore = Number(report.score);
      if (isNaN(computedScore) && report.questionBreakdown && report.questionBreakdown.length > 0) {
        const valid = report.questionBreakdown.map((q) => Number(q.score)).filter((s) => !isNaN(s));
        if (valid.length > 0) {
          computedScore = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
        }
      }
      computedScore = isNaN(computedScore) ? 0 : Math.max(0, Math.min(100, Math.round(computedScore)));

      const persistedId = report.interview?.id || report.id || "session-" + Date.now();
      const newSession: InterviewSession = report.interview
        ? mapBackendInterview(report.interview)
        : {
            id: persistedId,
            timestamp:
              new Date().toLocaleDateString() +
              " " +
              new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            company: activeCompany,
            role: activeRole,
            persona: activeInterviewerPersona,
            analysis: activeAnalysis || { difficulty: "Senior", skills: [], companyTrends: "", questions: [] },
            answers: finalAnswers,
            evaluation: report,
            score: computedScore,
            interviewerCount: activeInterviewerCount
          };

      onSessionCompleted(newSession);
      setActiveReplayMeta({
        company: newSession.company,
        role: newSession.role,
        persona: newSession.persona,
        interviewerCount: newSession.interviewerCount,
        timestamp: newSession.timestamp
      });
      navigateToInterview(persistedId);
      showNotification("Interview evaluation completed!", "success");
    } catch (err: any) {
      showNotification(
        err?.message || "Interview evaluation service is temporarily unavailable. Please try submitting again.",
        "error"
      );
    } finally {
      setIsEvaluationLoading(false);
    }
  };

  const handlePracticeJobDirect = (company: string, role: string, jdText: string) => {
    const resolvedJd =
      jdText && jdText.trim().length >= 10
        ? jdText
        : `Target Role: ${role} at ${company}. Evaluate technical architecture, problem solving, scalability trade-offs, and STAR behavioral leadership for this role.`;

    setActiveCompany(company);
    setActiveRole(role);
    setLatestFeedbackReport(null);
    navigateToInterview();

    void handleStartSimulation({
      company,
      role,
      jdText: resolvedJd,
      style: "hybrid",
      difficulty: "Senior",
      persona: "mentor"
    });
  };

  return {
    activeSessionQuestions,
    setActiveSessionQuestions,
    currentQuestionIndex,
    activeAnswers,
    setActiveAnswers,
    isWizardAnalyzing,
    activeInterviewerPersona,
    activeCompany,
    activeRole,
    activeInterviewerCount,
    activeResumeGaps,
    isEvaluationLoading,
    latestFeedbackReport,
    setLatestFeedbackReport,
    activeReplayMeta,
    setActiveReplayMeta,
    hydrateReplayFromSession,
    clearReplayAndActiveSession,
    clearReplayReport,
    handleStartSimulation,
    handleNextQuestion,
    handleFinishInterview,
    handlePracticeJobDirect
  };
}
