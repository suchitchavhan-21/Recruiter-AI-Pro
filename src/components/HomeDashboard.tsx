import React from "react";
import {
  ArrowRight,
  Mic,
  Briefcase,
  FileText,
  BookOpen
} from "lucide-react";
import { UserProfile, InterviewSession } from "../types";

interface HomeDashboardProps {
  currentUser?: UserProfile | null;
  sessionsHistory?: InterviewSession[];
  onStartInterview: () => void;
  onExploreCompanies?: () => void;
  onNavigateToStudy?: () => void;
  onNavigateToResume?: () => void;
  onNavigateToCalibrate?: () => void;
}

export default function HomeDashboard({
  sessionsHistory = [],
  onStartInterview,
  onExploreCompanies,
  onNavigateToStudy,
  onNavigateToResume,
  onNavigateToCalibrate
}: HomeDashboardProps) {
  const validScores = sessionsHistory
    .map((s) => Number(s.score))
    .filter((s) => Number.isFinite(s) && s >= 0);
  const averageScore =
    validScores.length > 0
      ? Math.round(validScores.reduce((sum, val) => sum + val, 0) / validScores.length)
      : null;

  const latestSession = sessionsHistory[0] || null;

  const targetCompanies = [
    { name: "Google", code: "G", focus: "L5/L6 Systems" },
    { name: "Stripe", code: "S", focus: "API & Reliability" },
    { name: "OpenAI", code: "O", focus: "Applied ML & Scale" },
    { name: "Amazon", code: "A", focus: "Leadership & Distributed" },
    { name: "Meta", code: "M", focus: "Product Architecture" },
    { name: "Netflix", code: "N", focus: "Streaming & Edge" }
  ];

  // Calm audio-pace cadence bars representing target 130-160 WPM window
  const cadenceSamples = [28, 42, 64, 58, 76, 84, 72, 90, 68, 54, 78, 86, 62, 48, 70, 52];

  const workflows = [
    {
      title: "Mock interview boardroom",
      description: "Voice-driven technical, system design, and behavioral rounds with live follow-ups.",
      meta: "Speech + STAR",
      icon: Mic,
      action: onStartInterview
    },
    {
      title: "ATS resume audit",
      description: "Score your resume against a target job description and surface missing role signals.",
      meta: "PDF / DOCX",
      icon: FileText,
      action: onNavigateToResume
    },
    {
      title: "Roles & application tracker",
      description: "Launch company-calibrated mock interviews and track application pipeline stages.",
      meta: "CRM + Presets",
      icon: Briefcase,
      action: onExploreCompanies
    },
    {
      title: "STAR story bank & study hub",
      description: "Organize verified behavioral examples and domain rubrics before live rounds.",
      meta: "Prep notes",
      icon: BookOpen,
      action: onNavigateToStudy
    }
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Primary Asymmetric Workspace Header + Studio Telemetry Moment */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-2xl p-6 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span>Interview studio</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl md:text-[36px] font-medium text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12]">
                Structured mock interviews and ATS resume audits
              </h1>
              <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Practice technical, system design, and behavioral rounds with live speech pace tracking and rubric scoring tailored to your target role.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onStartInterview}
                className="h-10 px-5 btn-primary rounded-lg text-[14px] font-medium flex items-center gap-2 cursor-pointer"
                id="btn-start-simulation"
              >
                <Mic className="h-4 w-4" strokeWidth={1.5} />
                <span>Start mock interview</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>

              <button
                onClick={onNavigateToResume}
                className="h-10 px-5 btn-secondary rounded-lg text-[14px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
                <span>Audit resume</span>
              </button>

              <button
                onClick={onExploreCompanies}
                className="h-10 px-3 text-[14px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1.5"
                id="btn-explore-companies"
              >
                <span>Explore roles</span>
              </button>
            </div>
          </div>

          {/* Product Moment: Studio Readiness & Cadence Console */}
          <div className="lg:col-span-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <span className="text-xs font-mono text-[var(--text-muted)]">Studio telemetry</span>
              <span className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                {averageScore !== null
                  ? `${averageScore}% Avg (${validScores.length} runs)`
                  : "No sessions yet"}
              </span>
            </div>

            {/* Key Figure */}
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div className="text-xs text-[var(--text-muted)]">Latest benchmark</div>
                <div className="text-[28px] font-medium text-[var(--text-primary)] tabular-nums leading-none mt-1.5">
                  {averageScore !== null ? `${averageScore}%` : "—"}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[var(--text-muted)]">Active track</div>
                <div className="text-sm font-medium text-[var(--text-primary)] mt-1 truncate max-w-[180px]">
                  {latestSession ? `${latestSession.company} · ${latestSession.role}` : "General engineering"}
                </div>
              </div>
            </div>

            {/* Cadence Meter */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-[var(--text-muted)]">
                <span>Target speaking pace</span>
                <span className="tabular-nums text-[var(--accent-ink)]">130–160 WPM</span>
              </div>
              <div className="h-14 flex items-end gap-1 pt-2 px-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                {cadenceSamples.map((height, idx) => {
                  const isInTargetBand = idx >= 4 && idx <= 11;
                  return (
                    <div
                      key={idx}
                      className={`flex-1 rounded-t-sm ${
                        isInTargetBand ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
                      }`}
                      style={{ height: `${Math.round(height * 0.45)}px` }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
              <span>Live voice & whiteboard ready</span>
              <div className="flex items-center gap-3">
                {onNavigateToCalibrate && (
                  <button
                    type="button"
                    onClick={onNavigateToCalibrate}
                    className="font-mono text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                  >
                    Audio check
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartInterview}
                  className="font-mono text-xs text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  Open boardroom
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Grid: Asymmetric 8 / 4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preparation Modules List (8 cols) */}
        <section className="lg:col-span-8 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[var(--text-primary)]">Preparation tools</h2>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">4 modules</span>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {workflows.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.action}
                  className="w-full py-3.5 px-2 -mx-2 rounded-lg flex items-center gap-4 text-left hover:bg-[var(--bg-raised)] transition-colors cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <p className="text-[13px] text-[var(--text-secondary)] line-clamp-2 mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                  <span className="hidden sm:inline-block text-xs font-mono text-[var(--text-muted)] shrink-0">
                    {item.meta}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0"
                    strokeWidth={1.5}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Curated Company Tracks (4 cols) */}
        <section className="lg:col-span-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-medium text-[var(--text-primary)]">Role patterns</h2>
              <Briefcase className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            </div>

            <div className="space-y-1.5">
              {targetCompanies.map((company) => (
                <button
                  key={company.name}
                  type="button"
                  onClick={onExploreCompanies || onStartInterview}
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex items-center justify-between gap-3 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] flex items-center justify-center text-[11px] font-mono text-[var(--text-primary)] shrink-0">
                      {company.code}
                    </span>
                    <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                      {company.name}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-[var(--text-muted)] truncate">
                    {company.focus}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onExploreCompanies}
            className="w-full h-9 btn-secondary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse all role templates</span>
          </button>
        </section>
      </div>
    </div>
  );
}
