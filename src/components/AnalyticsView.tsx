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
import { formatDisplayDate } from "../lib/dateUtils";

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
    currentStreak?: number;
    weakArea?: string;
    resumeCount?: number;
    latestResumeName?: string | null;
    latestResumeTargetRole?: string | null;
  };
  competencies?: BackendCompetency[];
  improvements?: string[];
}

interface AnalyticsViewProps {
  currentUser: UserProfile | null;
  sessionsHistory?: InterviewSession[];
  onStartInterview: () => void;
  onDeleteSession?: (id: string) => void;
  onClearAllSessions?: () => void;
  onViewFeedback?: (feedback: any, sessionId?: string) => void;
}

export default function AnalyticsView({
  currentUser,
  sessionsHistory = [],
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
            return Number.isNaN(d.getTime())
              ? Number.NaN
              : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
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

  const currentStreak =
    typeof analyticsData?.stats?.currentStreak === "number"
      ? analyticsData.stats.currentStreak
      : calculateStreak(sessionsHistory);

  let weakArea = analyticsData?.stats?.weakArea || "Not assessed yet";
  if (!analyticsData?.stats?.weakArea && sessionsHistory.length > 0) {
    const sortedByScore = [...sessionsHistory].sort((a, b) => (a.score || 0) - (b.score || 0));
    const lowestSession = sortedByScore[0];
    if (lowestSession) {
      if (lowestSession.persona === "architect") weakArea = "System Design";
      else if (lowestSession.persona === "mentor") weakArea = "Behavioral Pitch";
      else if (lowestSession.persona === "product_leader") weakArea = "Product Strategy";
      else weakArea = "Technical Depth";
    }
  }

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
    <div className="space-y-6 animate-fade-in">
      {/* Page Header & Segmented View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <h2 className="text-2xl font-medium text-[var(--text-primary)] tracking-tight leading-tight">
            Candidate Analytics
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Verified metrics aggregated from your persisted interviews and resume audits
          </p>
        </div>

        <div className="inline-flex bg-[var(--bg-card)] border border-[var(--border-hairline)] p-1 rounded-full gap-1 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className={`h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              activeSubTab === "overview"
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Compass className="h-4 w-4" strokeWidth={1.5} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("performance")}
            className={`h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              activeSubTab === "performance"
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <BarChart3 className="h-4 w-4" strokeWidth={1.5} />
            <span>Performance</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("ats")}
            className={`h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              activeSubTab === "ats"
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <FileText className="h-4 w-4" strokeWidth={1.5} />
            <span>Resume Scan</span>
          </button>
        </div>
      </div>

      {/* 1. OVERVIEW */}
      {activeSubTab === "overview" && (
        <div className="space-y-6 animate-fade-in">
          <div className="bento-card p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                  <span>Preparation summary</span>
                </div>
                <h1 className="text-xl md:text-2xl font-medium text-[var(--text-primary)] tracking-tight mt-1">
                  Interview & resume readiness
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartInterview}
                  className="h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center gap-2 cursor-pointer"
                >
                  <span>Start Practice Interview</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("performance")}
                  className="h-9 px-4 btn-secondary rounded-lg text-[13px] font-medium cursor-pointer"
                >
                  View Measured Breakdown
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-4 rounded-xl space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] block">Sessions run</span>
                <span className="text-xl sm:text-2xl font-medium text-[var(--text-primary)] tabular-nums block">
                  {totalInterviews} Completed
                </span>
              </div>
              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-4 rounded-xl space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] block">Average score</span>
                <span className="text-xl sm:text-2xl font-medium text-[var(--positive)] tabular-nums block">
                  {totalInterviews > 0 ? `${averageScore}% Proficiency` : "No runs yet"}
                </span>
              </div>
              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-4 rounded-xl space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] block">Current streak</span>
                <span className="text-xl sm:text-2xl font-medium text-[var(--text-primary)] tabular-nums block">
                  {currentStreak} {currentStreak === 1 ? "Day" : "Days"}
                </span>
              </div>
              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-4 rounded-xl space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] block">Weakest track</span>
                <span className="text-base sm:text-lg font-medium text-[var(--text-primary)] block pt-1 truncate">
                  {weakArea}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex items-center justify-between gap-6">
              <div className="space-y-2 min-w-0">
                <span className="text-xs font-mono text-[var(--text-muted)] block">Latest persisted scan</span>
                <h4 className="text-base font-medium text-[var(--text-primary)] truncate">
                  {latestResumeName || "Resume Compatibility Index"}
                </h4>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed max-w-md">
                  {resumeScore > 0 ? (
                    <>
                      Latest audited score: <strong className="font-medium text-[var(--text-primary)] tabular-nums">{resumeScore}% ATS</strong> with{" "}
                      <strong className="font-medium text-[var(--positive)] tabular-nums">{atsMatch}% role match</strong>.
                    </>
                  ) : (
                    <>No saved resume scan yet. Upload your resume under Resume Scan to compute an ATS audit.</>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("ats")}
                  className="text-[13px] font-medium text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer pt-1"
                >
                  <span>{resumeScore > 0 ? "Open Resume Scanner" : "Scan Resume Now"}</span>
                  <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
              <div className="w-20 h-20 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] flex flex-col items-center justify-center shrink-0">
                <span className="text-2xl font-medium text-[var(--text-primary)] tabular-nums leading-none">
                  {resumeScore}
                </span>
                <span className="text-xs text-[var(--text-muted)] font-mono mt-1">ATS %</span>
              </div>
            </div>

            <div className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-3">
              <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>Feedback-derived focus items</span>
              </h3>

              {measuredImprovements.length > 0 ? (
                <ul className="space-y-2">
                  {measuredImprovements.map((imp, idx) => (
                    <li
                      key={idx}
                      className="p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg text-[13px] text-[var(--text-secondary)]"
                    >
                      {imp}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-4 rounded-lg flex gap-3 items-start">
                  <AlertCircle className="h-4 w-4 text-[var(--text-muted)] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                    Complete a mock interview to collect identified improvement gaps here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. PERFORMANCE */}
      {activeSubTab === "performance" && (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Primary Chart Moment: Competency Radar (5 cols) */}
            <div className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col justify-between space-y-4">
              <div>
                <span className="text-xs font-mono text-[var(--text-muted)]">Measured track radar</span>
                <h3 className="text-base font-medium text-[var(--text-primary)] mt-1">
                  Assessed Competency Profile
                </h3>
              </div>

              <div className="flex items-center justify-center py-2 select-none">
                <svg viewBox="0 0 300 260" className="w-full max-w-[280px] h-auto">
                  {[20, 40, 60, 80, 100].map((level) => (
                    <circle
                      key={level}
                      cx={cx}
                      cy={cy}
                      r={(level / 100) * r}
                      fill="none"
                      stroke="currentColor"
                      className="text-[var(--border-strong)]"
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
                        stroke="currentColor"
                        className="text-[var(--border-hairline)]"
                        strokeWidth="1"
                      />
                    );
                  })}
                  <polygon
                    points={polyPoints}
                    fill="var(--accent-soft)"
                    stroke="var(--accent)"
                    strokeWidth="2"
                  />
                  {angles.map((_, idx) => {
                    const coords = getCoordinates(idx, radarValues[idx]);
                    return (
                      <circle
                        key={idx}
                        cx={coords.x}
                        cy={coords.y}
                        r="3.5"
                        fill="var(--accent)"
                        stroke="var(--bg-card)"
                        strokeWidth="1.5"
                      />
                    );
                  })}
                  {angles.map((angle, idx) => {
                    const angleRad = (angle * Math.PI) / 180 - Math.PI / 2;
                    const labelRadius = r + 18;
                    const lx = cx + labelRadius * Math.cos(angleRad);
                    const ly = cy + labelRadius * Math.sin(angleRad);
                    const shortLabels = ["Tech", "STAR", "Arch", "Product", "ATS"];
                    return (
                      <text
                        key={`lbl-${idx}`}
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="var(--text-muted)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {shortLabels[idx]}
                      </text>
                    );
                  })}
                </svg>
              </div>

              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                {measuredCompetencies.map((comp) => (
                  <div key={comp.subject} className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[var(--text-secondary)]">{comp.subject}</span>
                    <span
                      className={
                        comp.score !== null
                          ? "text-[var(--accent-ink)] font-medium tabular-nums"
                          : "text-[var(--text-muted)]"
                      }
                    >
                      {comp.score !== null ? `${comp.score}% (${comp.sampleCount})` : "Not assessed"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl">
                  <span className="text-xs font-mono text-[var(--text-muted)]">Historical band</span>
                  <div className="mt-2">
                    <span className="text-2xl font-medium text-[var(--text-primary)]">
                      {totalInterviews === 0
                        ? "Not Calibrated"
                        : averageScore >= 85
                        ? "Strong Hire"
                        : averageScore >= 70
                        ? "Lean Hire"
                        : "Needs Practice"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                    Computed from {totalInterviews} completed evaluation rubric score(s).
                  </p>
                </div>

                <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl">
                  <span className="text-xs font-mono text-[var(--text-muted)]">Completed sessions</span>
                  <div className="mt-2">
                    <span className="text-2xl font-medium text-[var(--text-primary)] tabular-nums">
                      {totalInterviews} Mock Runs
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed tabular-nums">
                    Latest Resume ATS: {resumeScore > 0 ? `${resumeScore}%` : "No scan uploaded"}
                  </p>
                </div>
              </div>

              <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-3">
                <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
                  <Award className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                  <span>Milestones</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    className={`p-3.5 bg-[var(--bg-app)] border rounded-lg ${
                      currentStreak >= 1
                        ? "border-[var(--border-strong)]"
                        : "border-[var(--border-hairline)] opacity-50"
                    }`}
                  >
                    <h4 className="text-[13px] font-medium text-[var(--text-primary)]">Active practice</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                      {currentStreak >= 1 ? `${currentStreak} day streak` : "Run 1 session"}
                    </p>
                  </div>
                  <div
                    className={`p-3.5 bg-[var(--bg-app)] border rounded-lg ${
                      totalInterviews >= 1 && averageScore >= 80
                        ? "border-[var(--border-strong)]"
                        : "border-[var(--border-hairline)] opacity-50"
                    }`}
                  >
                    <h4 className="text-[13px] font-medium text-[var(--text-primary)]">80%+ average</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                      {totalInterviews >= 1 && averageScore >= 80 ? "Achieved" : "Score >= 80%"}
                    </p>
                  </div>
                  <div
                    className={`p-3.5 bg-[var(--bg-app)] border rounded-lg ${
                      totalInterviews >= 3
                        ? "border-[var(--border-strong)]"
                        : "border-[var(--border-hairline)] opacity-50"
                    }`}
                  >
                    <h4 className="text-[13px] font-medium text-[var(--text-primary)]">Consistent loop</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                      {totalInterviews >= 3 ? "3+ runs finished" : `${totalInterviews}/3 mocks`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Historical Logs */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-medium text-[var(--text-primary)]">Mock simulation history</h3>
              {sessionsHistory.length > 0 && onClearAllSessions && (
                <button
                  type="button"
                  onClick={onClearAllSessions}
                  className="h-8 px-3 text-xs font-mono text-[var(--negative)] bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] rounded-lg transition-colors cursor-pointer"
                >
                  Clear History
                </button>
              )}
            </div>

            {sessionsHistory.length === 0 ? (
              <div className="text-center py-10 bg-[var(--bg-app)] rounded-xl border border-dashed border-[var(--border-strong)] space-y-3">
                <h4 className="text-sm font-medium text-[var(--text-primary)]">No mock interviews recorded</h4>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                  Complete a guided interview session to see your rubric scores here.
                </p>
                <button
                  type="button"
                  onClick={onStartInterview}
                  className="h-9 px-4 btn-primary rounded-lg text-[13px] font-medium cursor-pointer inline-flex items-center gap-2"
                >
                  <span>Start Interview</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                {sessionsHistory.map((s, idx) => {
                  const hasFeedback = !!s.evaluation;
                  const scoreVal = s.score ?? 0;
                  return (
                    <div key={s.id || idx} className="flex items-center justify-between py-2.5 gap-3">
                      <button
                        type="button"
                        disabled={!hasFeedback || !onViewFeedback}
                        onClick={() => {
                          if (hasFeedback && onViewFeedback) onViewFeedback(s.evaluation, s.id);
                        }}
                        className="flex-1 flex items-center gap-3 text-left py-1 px-2 -mx-2 rounded-lg hover:bg-[var(--bg-raised)] transition-colors cursor-pointer min-w-0"
                      >
                        <div className="w-8 h-8 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-mono text-[var(--text-secondary)] tabular-nums shrink-0">
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                            {s.role} at {s.company}
                          </h4>
                          <span className="text-xs text-[var(--text-muted)] font-mono">
                            {formatDisplayDate(s.timestamp)} · {hasFeedback ? "View Scorecard" : "Pending"}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-xs font-mono font-medium tabular-nums ${
                            scoreVal >= 85
                              ? "text-[var(--positive)]"
                              : scoreVal >= 70
                              ? "text-[var(--warning)]"
                              : "text-[var(--negative)]"
                          }`}
                        >
                          {scoreVal}% Score
                        </span>
                        {onDeleteSession && (
                          <button
                            type="button"
                            onClick={() => onDeleteSession(s.id)}
                            aria-label={`Delete ${s.role} session`}
                            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--negative)] transition-colors cursor-pointer"
                            title="Delete Session"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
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
