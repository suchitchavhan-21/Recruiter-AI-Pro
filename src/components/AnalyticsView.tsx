import React, { useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  FileText,
  ChevronRight,
  ArrowRight,
  Compass,
  Trash2,
  AlertCircle
} from "lucide-react";
import { UserProfile, InterviewSession } from "../types";
import EnterpriseResumeScanner from "./EnterpriseResumeScanner";
import { apiFetch } from "../lib/api";

interface BackendCompetency {
  subject: string;
  score: number | null;
  sampleCount: number;
  fullMark: number;
}

interface BackendAnalyticsPayload {
  stats?: {
    totalInterviews: number;
    avgScore: number;
    atsScore: number;
    matchScore?: number;
    resumeCount?: number;
    latestResumeName?: string | null;
    latestResumeTargetRole?: string | null;
  };
  competencies?: BackendCompetency[];
  improvements?: string[];
}

interface AnalyticsViewProps {
  currentUser: UserProfile | null;
  sessionsHistory: InterviewSession[];
  onStartInterview: () => void;
  onDeleteSession?: (id: string) => void;
  onClearAllSessions?: () => void;
  onViewFeedback?: (feedback: any, sessionId?: string) => void;
}

export default function AnalyticsView({
  currentUser,
  sessionsHistory,
  onStartInterview,
  onDeleteSession,
  onClearAllSessions,
  onViewFeedback
}: AnalyticsViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<"overview" | "performance" | "ats">("overview");
  const [analyticsData, setAnalyticsData] = useState<BackendAnalyticsPayload | null>(null);

  const loadAnalytics = async () => {
    try {
      const res = await apiFetch("/api/analytics");
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch {
      // Fall back gracefully to sessionsHistory prop
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [sessionsHistory.length]);

  const calculateStreak = (history: InterviewSession[]): number => {
    if (!history || history.length === 0) return 0;
    try {
      const dates = Array.from(
        new Set(
          history.map((s) => {
            const d = new Date(s.timestamp);
            return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          })
        )
      )
        .filter((ts) => Number.isFinite(ts))
        .sort((a, b) => b - a);

      if (dates.length === 0) return 0;
      const today = new Date();
      const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
      const oneDayMs = 24 * 60 * 60 * 1000;
      if (todayMidnight - dates[0] > oneDayMs) return 0;

      let streak = 1;
      for (let i = 0; i < dates.length - 1; i++) {
        if (dates[i] - dates[i + 1] === oneDayMs) streak++;
        else if (dates[i] - dates[i + 1] > oneDayMs) break;
      }
      return streak;
    } catch {
      return history.length > 0 ? 1 : 0;
    }
  };

  const propTotalInterviews = sessionsHistory.length;
  const propAverageScore =
    propTotalInterviews > 0
      ? Math.round(sessionsHistory.reduce((acc, s) => acc + (s.score || 0), 0) / propTotalInterviews)
      : 0;

  const totalInterviews = analyticsData?.stats?.totalInterviews ?? propTotalInterviews;
  const averageScore = analyticsData?.stats?.avgScore ?? propAverageScore;
  const resumeScore = analyticsData?.stats?.atsScore ?? 0;
  const atsMatch = analyticsData?.stats?.matchScore ?? resumeScore;
  const latestResumeName = analyticsData?.stats?.latestResumeName || null;

  const userFirstName = currentUser?.name?.split(" ")[0] || "Candidate";
  const currentStreak = calculateStreak(sessionsHistory);

  // Derive weakest assessed area strictly from actual sessions — never guessed
  let weakArea = "Not assessed yet";
  if (sessionsHistory.length > 0) {
    const sortedByScore = [...sessionsHistory].sort((a, b) => (a.score || 0) - (b.score || 0));
    const lowestSession = sortedByScore[0];
    if (lowestSession) {
      if (lowestSession.persona === "architect") weakArea = "System Design";
      else if (lowestSession.persona === "mentor") weakArea = "Behavioral Pitch";
      else if (lowestSession.persona === "product_leader") weakArea = "Product Strategy";
      else weakArea = "Technical Depth";
    }
  }

  // Real measured competencies (fallback computes strict per-track average, null when 0 runs)
  const fallbackAverage = (items: InterviewSession[]): number | null => {
    if (items.length === 0) return null;
    return Math.round(items.reduce((acc, s) => acc + (s.score || 0), 0) / items.length);
  };

  const measuredCompetencies: BackendCompetency[] =
    analyticsData?.competencies && analyticsData.competencies.length > 0
      ? analyticsData.competencies
      : [
          {
            subject: "Technical Depth",
            score: totalInterviews > 0 ? averageScore : null,
            sampleCount: totalInterviews,
            fullMark: 100
          },
          {
            subject: "Behavioral STAR",
            score: fallbackAverage(sessionsHistory.filter((s) => s.persona === "mentor")),
            sampleCount: sessionsHistory.filter((s) => s.persona === "mentor").length,
            fullMark: 100
          },
          {
            subject: "System Architecture",
            score: fallbackAverage(sessionsHistory.filter((s) => s.persona === "architect")),
            sampleCount: sessionsHistory.filter((s) => s.persona === "architect").length,
            fullMark: 100
          },
          {
            subject: "Product & Leadership",
            score: fallbackAverage(sessionsHistory.filter((s) => s.persona === "product_leader")),
            sampleCount: sessionsHistory.filter((s) => s.persona === "product_leader").length,
            fullMark: 100
          },
          {
            subject: "Resume ATS Readiness",
            score: resumeScore > 0 ? resumeScore : null,
            sampleCount: analyticsData?.stats?.resumeCount ?? (resumeScore > 0 ? 1 : 0),
            fullMark: 100
          }
        ];

  // Radar SVG coordinates (unassessed metrics plot at 0, clearly badged in legend)
  const cx = 150;
  const cy = 130;
  const r = 80;
  const angles = [0, 72, 144, 216, 288];

  const getCoordinates = (index: number, value: number) => {
    const angleRad = ((angles[index] ?? 0) * Math.PI) / 180 - Math.PI / 2;
    const currentRadius = (value / 100) * r;
    return {
      x: cx + currentRadius * Math.cos(angleRad),
      y: cy + currentRadius * Math.sin(angleRad)
    };
  };

  const radarValues = angles.map((_, idx) => measuredCompetencies[idx]?.score ?? 0);
  const polyPoints = angles
    .map((_, idx) => {
      const coords = getCoordinates(idx, radarValues[idx]);
      return `${coords.x},${coords.y}`;
    })
    .join(" ");

  const measuredImprovements = (analyticsData?.improvements || []).slice(0, 3);

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/60 dark:border-white/10 pb-5">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight font-sans">
            Candidate Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Verified metrics strictly aggregated from your persisted interviews and resume scans.
          </p>
        </div>

        <div className="flex glass-dock p-1.5 rounded-2xl gap-1">
          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === "overview"
                ? "bg-[#6D5EF8] text-white shadow-md"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Overview</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("performance")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === "performance"
                ? "bg-[#6D5EF8] text-white shadow-md"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Performance</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("ats")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === "ats"
                ? "bg-[#6D5EF8] text-white shadow-md"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Resume Scan</span>
          </button>
        </div>
      </div>

      {/* 1. OVERVIEW */}
      {activeSubTab === "overview" && (
        <div className="space-y-6 animate-fade-in">
          <div className="rounded-2xl glass-panel p-6 md:p-8 relative overflow-hidden">
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#6D5EF8]" />
                <span className="text-[9px] font-mono tracking-wider text-slate-500 dark:text-slate-400 uppercase font-bold">
                  Database Preparation Summary
                </span>
              </div>

              <h1 className="text-xl md:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                Welcome back, {userFirstName}
              </h1>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
                <div className="glass-card p-4 rounded-xl space-y-1">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Sessions Run</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">{totalInterviews} Completed</span>
                </div>
                <div className="glass-card p-4 rounded-xl space-y-1">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Average Score</span>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 block">
                    {totalInterviews > 0 ? `${averageScore}% Proficiency` : "No runs yet"}
                  </span>
                </div>
                <div className="glass-card p-4 rounded-xl space-y-1">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Current Streak</span>
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 block">{currentStreak} Days</span>
                </div>
                <div className="glass-card p-4 rounded-xl space-y-1">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Weakest Track</span>
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400 block">{weakArea}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-200/60 dark:border-white/10">
                <button
                  type="button"
                  onClick={onStartInterview}
                  className="px-5 py-2.5 bg-[#6D5EF8] hover:bg-[#6D5EF8]/90 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-[#6D5EF8]/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Start Practice Interview</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("performance")}
                  className="px-5 py-2.5 glass-pill hover:bg-slate-200/50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer text-center"
                >
                  View Measured Breakdown
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              <div className="glass-panel p-6 rounded-2xl flex items-center justify-between gap-6 h-full">
                <div className="space-y-2">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Latest Persisted Scan</span>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {latestResumeName || "Resume Compatibility Index"}
                  </h4>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-normal max-w-md">
                    {resumeScore > 0 ? (
                      <>
                        Latest audited score: <strong className="text-slate-900 dark:text-white">{resumeScore}% ATS</strong> with{" "}
                        <strong className="text-emerald-600 dark:text-emerald-400">{atsMatch}% role match</strong>.
                      </>
                    ) : (
                      <>No saved resume scan yet. Upload your resume under Resume Scan to compute an ATS audit.</>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("ats")}
                    className="text-xs font-bold text-[#6D5EF8] hover:underline flex items-center gap-1 cursor-pointer pt-1"
                  >
                    <span>{resumeScore > 0 ? "Open Resume Scanner" : "Scan Resume Now"}</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-[#6D5EF8]/20 flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-bold text-slate-900 dark:text-white">{resumeScore}</span>
                  <span className="text-[7px] text-[#6D5EF8] font-bold font-mono">ATS %</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="glass-panel p-6 rounded-2xl space-y-3 h-full">
                <h3 className="text-xs font-bold tracking-wider uppercase font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#22C55E]" />
                  Feedback-Derived Focus Items
                </h3>

                {measuredImprovements.length > 0 ? (
                  <ul className="space-y-2">
                    {measuredImprovements.map((imp, idx) => (
                      <li key={idx} className="p-3 glass-card rounded-xl text-[11px] text-slate-700 dark:text-slate-300">
                        {imp}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="glass-card p-3.5 rounded-xl flex gap-2.5 items-start">
                    <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Complete a mock interview to collect AI-identified improvement gaps here.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. PERFORMANCE */}
      {activeSubTab === "performance" && (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#111827] border border-[#27272A] p-6 rounded-[18px] flex flex-col justify-between space-y-4">
              <div>
                <span className="text-[9px] font-bold text-slate-500 uppercase font-mono tracking-wider">Measured Track Radar</span>
                <h3 className="text-white text-sm font-bold tracking-tight font-sans mt-1">Assessed Competency Profile</h3>
              </div>

              <div className="flex items-center justify-center py-2 select-none">
                <svg viewBox="0 0 300 260" className="w-full max-w-[260px] h-auto">
                  {[20, 40, 60, 80, 100].map((level) => (
                    <circle
                      key={level}
                      cx={cx}
                      cy={cy}
                      r={(level / 100) * r}
                      fill="none"
                      stroke="#27272A"
                      strokeWidth="0.8"
                      strokeDasharray={level === 100 ? "0" : "2,2"}
                    />
                  ))}
                  {angles.map((angle, idx) => {
                    const angleRad = (angle * Math.PI) / 180 - Math.PI / 2;
                    return (
                      <line
                        key={idx}
                        x1={cx}
                        y1={cy}
                        x2={cx + r * Math.cos(angleRad)}
                        y2={cy + r * Math.sin(angleRad)}
                        stroke="#27272A"
                        strokeWidth="1"
                      />
                    );
                  })}
                  <polygon points={polyPoints} fill="rgba(109, 94, 248, 0.15)" stroke="#6D5EF8" strokeWidth="2" />
                  {angles.map((_, idx) => {
                    const coords = getCoordinates(idx, radarValues[idx]);
                    return <circle key={idx} cx={coords.x} cy={coords.y} r="4" fill="#6D5EF8" stroke="#FFFFFF" strokeWidth="1" />;
                  })}
                </svg>
              </div>

              <div className="space-y-1.5 border-t border-[#27272A] pt-3">
                {measuredCompetencies.map((comp) => (
                  <div key={comp.subject} className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-slate-300">{comp.subject}</span>
                    <span className={comp.score !== null ? "text-indigo-300 font-bold" : "text-slate-500"}>
                      {comp.score !== null ? `${comp.score}% (${comp.sampleCount})` : "Not assessed"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px]">
                  <span className="text-[9px] font-bold text-slate-500 uppercase font-mono tracking-wider">Historical Band</span>
                  <div className="flex items-baseline gap-2.5 mt-2">
                    <span className="text-xl font-bold text-white">
                      {totalInterviews === 0
                        ? "Not Calibrated"
                        : averageScore >= 85
                        ? "Strong Hire"
                        : averageScore >= 70
                        ? "Lean Hire"
                        : "Needs Practice"}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
                    Computed from your {totalInterviews} completed evaluation rubric score(s).
                  </p>
                </div>

                <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px]">
                  <span className="text-[9px] font-bold text-slate-500 uppercase font-mono tracking-wider">Completed Sessions</span>
                  <div className="flex items-baseline gap-2.5 mt-2">
                    <span className="text-xl font-bold text-white">{totalInterviews} Mock Runs</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
                    Latest Resume ATS: {resumeScore > 0 ? `${resumeScore}%` : "No scan uploaded"}
                  </p>
                </div>
              </div>

              <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-3">
                <h3 className="text-xs font-bold tracking-wider uppercase font-mono text-slate-400 flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#6D5EF8]" />
                  Milestones
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className={`p-3 bg-[#09090B] border border-[#27272A] rounded-xl ${currentStreak >= 1 ? "opacity-100 border-amber-500/30" : "opacity-40"}`}>
                    <h4 className="text-[10px] font-bold text-white">Active Practice</h4>
                    <p className="text-[8.5px] text-slate-500">{currentStreak >= 1 ? `${currentStreak} day streak` : "Run 1 session"}</p>
                  </div>
                  <div className={`p-3 bg-[#09090B] border border-[#27272A] rounded-xl ${totalInterviews >= 1 && averageScore >= 80 ? "opacity-100 border-violet-500/30" : "opacity-40"}`}>
                    <h4 className="text-[10px] font-bold text-white">80%+ Average</h4>
                    <p className="text-[8.5px] text-slate-500">{totalInterviews >= 1 && averageScore >= 80 ? "Achieved" : "Score >= 80%"}</p>
                  </div>
                  <div className={`p-3 bg-[#09090B] border border-[#27272A] rounded-xl ${totalInterviews >= 3 ? "opacity-100 border-emerald-500/30" : "opacity-40"}`}>
                    <h4 className="text-[10px] font-bold text-white">Consistent Loop</h4>
                    <p className="text-[8.5px] text-slate-500">{totalInterviews >= 3 ? "3+ runs finished" : `${totalInterviews}/3 mocks`}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Historical Logs */}
          <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-bold tracking-wider uppercase font-mono text-slate-400">Mock Simulation History</h3>
              {sessionsHistory.length > 0 && onClearAllSessions && (
                <button
                  type="button"
                  onClick={onClearAllSessions}
                  className="px-2.5 py-1 text-[10px] font-mono text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-500/30 border border-rose-500/20 rounded-md transition-all cursor-pointer"
                >
                  Clear History
                </button>
              )}
            </div>

            {sessionsHistory.length === 0 ? (
              <div className="text-center py-8 bg-[#09090B]/30 rounded-xl border border-dashed border-[#27272A] space-y-2">
                <h4 className="text-xs font-bold text-white">No Mock Interviews Recorded</h4>
                <p className="text-[10px] text-slate-500 max-w-xs mx-auto">Complete a guided interview session to see your rubric scores here.</p>
                <button
                  type="button"
                  onClick={onStartInterview}
                  className="px-3.5 py-1.5 bg-[#6D5EF8] text-white rounded-lg text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <span>Start Interview</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#27272A]">
                {sessionsHistory.map((s, idx) => {
                  const hasFeedback = !!s.evaluation;
                  return (
                    <div key={s.id || idx} className="flex items-center justify-between py-2 gap-3">
                      <button
                        type="button"
                        disabled={!hasFeedback || !onViewFeedback}
                        onClick={() => {
                          if (hasFeedback && onViewFeedback) onViewFeedback(s.evaluation, s.id);
                        }}
                        className="flex-1 flex items-center gap-3 text-left py-1.5 px-2 rounded-xl hover:bg-slate-900/60 transition-all cursor-pointer min-w-0"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#27272A] flex items-center justify-center text-xs text-[#6D5EF8] font-bold shrink-0">
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-white truncate">
                            {s.role} at {s.company}
                          </h4>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {new Date(s.timestamp).toLocaleDateString()} • {hasFeedback ? "View Scorecard" : "Pending"}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider font-mono ${
                            (s.score ?? 0) >= 85
                              ? "bg-emerald-500/10 text-emerald-400"
                              : (s.score ?? 0) >= 70
                              ? "bg-amber-500/10 text-amber-400"
                              : "bg-rose-500/10 text-rose-400"
                          }`}
                        >
                          {s.score ?? 0}% Score
                        </span>
                        {onDeleteSession && (
                          <button
                            type="button"
                            onClick={() => onDeleteSession(s.id)}
                            aria-label={`Delete ${s.role} session`}
                            className="p-1 hover:text-rose-400 text-slate-500 transition-colors cursor-pointer"
                            title="Delete Session"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. RESUME SCANNER */}
      {activeSubTab === "ats" && (
        <div className="space-y-6 animate-fade-in">
          <EnterpriseResumeScanner
            currentUser={currentUser}
            onActivityLog={() => {
              loadAnalytics();
            }}
          />
        </div>
      )}
    </div>
  );
}
