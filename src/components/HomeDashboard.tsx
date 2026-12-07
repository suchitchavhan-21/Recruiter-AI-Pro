import React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Mic,
  Briefcase,
  FileText,
  BookOpen,
  Sliders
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
  currentUser,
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
  const firstName = (currentUser?.name || "Candidate").split(" ")[0];

  const targetCompanies = [
    { name: "Google", code: "G", focus: "L5/L6 Systems" },
    { name: "Stripe", code: "S", focus: "API & Reliability" },
    { name: "OpenAI", code: "O", focus: "Applied ML & Scale" },
    { name: "Amazon", code: "A", focus: "Leadership & Distributed" },
    { name: "Meta", code: "M", focus: "Product Architecture" },
    { name: "Netflix", code: "N", focus: "Streaming & Edge" }
  ];

  // Cadence envelope representing target 130-160 WPM window
  const cadenceSamples = [28, 42, 64, 58, 76, 84, 72, 92, 68, 54, 78, 86, 62, 48, 70, 52];

  const workflows = [
    {
      title: "Mock interview boardroom",
      description: "Voice-driven technical, system design, and behavioral rounds with adaptive follow-ups.",
      meta: "Voice & STAR",
      icon: Mic,
      action: onStartInterview
    },
    {
      title: "ATS resume audit",
      description: "Benchmark your resume against a target job description and uncover missing role signals.",
      meta: "PDF / DOCX",
      icon: FileText,
      action: onNavigateToResume
    },
    {
      title: "Roles & application tracker",
      description: "Launch company-calibrated simulations and track application stages in one view.",
      meta: "Pipeline",
      icon: Briefcase,
      action: onExploreCompanies
    },
    {
      title: "STAR story bank & study hub",
      description: "Organize structured behavioral examples and domain rubrics ahead of live rounds.",
      meta: "Study notes",
      icon: BookOpen,
      action: onNavigateToStudy
    }
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Editorial Greeting Header + Quiet Hairline KPI Strip */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-2">
        <div className="space-y-2 max-w-2xl">
          <p className="text-[14px] text-[var(--text-secondary)]">
            Welcome back, <span className="font-medium text-[var(--text-primary)]">{firstName}</span>
          </p>
          <h1
            className="text-[32px] md:text-[40px] font-semibold text-[var(--text-primary)] tracking-[-0.03em] leading-[1.1]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Structured mock interviews and ATS resume audits
          </h1>
        </div>

        {/* Clean Apple/Linear-inspired hairline-divided KPI bar (no artificial progress bars) */}
        <div className="flex items-center divide-x divide-[var(--border-hairline)] rounded-2xl neural-surface px-2 py-3 shrink-0">
          <div className="px-5 min-w-[126px]">
            <p className="text-xs text-[var(--text-muted)]">Mock runs</p>
            <p
              className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums tracking-[-0.02em] mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {validScores.length}
            </p>
          </div>
          <div className="px-5 min-w-[132px]">
            <p className="text-xs text-[var(--text-muted)]">Average score</p>
            <p
              className="text-2xl font-semibold text-[var(--accent-gold)] tabular-nums tracking-[-0.02em] mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {averageScore !== null ? `${averageScore}%` : "—"}
            </p>
          </div>
        </div>
      </header>

      {/* Primary Asymmetric Split: Studio Hero (7) + Telemetry Console (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bento-card p-7 md:p-9 flex flex-col justify-between gap-8 relative overflow-hidden">
          <div className="neural-pathway-accent-line" aria-hidden="true" />

          <div className="space-y-5 relative z-10">
            <div className="space-y-2.5">
              <h2
                className="text-[22px] font-semibold text-[var(--text-primary)] tracking-[-0.02em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Interview studio
              </h2>
              <p className="text-[15px] text-[var(--text-secondary)] leading-[1.6] max-w-xl">
                Practice technical, system design, and behavioral rounds with live speaking pace feedback and hiring-bar rubric scoring tailored to your target role.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onStartInterview}
                className="h-11 px-5 btn-primary rounded-xl text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                id="btn-start-simulation"
              >
                <Mic className="h-4 w-4" strokeWidth={1.75} />
                <span>Start mock interview</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>

              <button
                onClick={onNavigateToResume}
                className="h-11 px-5 btn-secondary rounded-xl text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.65} />
                <span>Audit resume</span>
              </button>

              <button
                onClick={onExploreCompanies}
                className="h-11 px-4 rounded-xl text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                id="btn-explore-companies"
              >
                <span>Explore roles</span>
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.65} />
              </button>
            </div>
          </div>

          {/* Factual capability summary strip — clean hairline dividers, zero decorative bars */}
          <div className="pt-6 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-6 relative z-10">
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">Voice &amp; STAR</p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Live transcription and structured follow-ups
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">ATS audit</p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                PDF and DOCX alignment against job specs
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">RAG grounding</p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Role rubrics anchored to engineering bars
              </p>
            </div>
          </div>
        </section>

        {/* Right Telemetry Card */}
        <section className="lg:col-span-5 bento-card-dark p-7 flex flex-col justify-between gap-6 relative overflow-hidden">
          <div className="neural-pathway-accent-line" aria-hidden="true" />

          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">Studio telemetry</span>
            <span className="text-xs font-mono text-[var(--accent-ink)] tabular-nums">
              {averageScore !== null
                ? `${averageScore}% Avg (${validScores.length} runs)`
                : "No sessions yet"}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Latest benchmark</p>
              <p
                className="text-[40px] font-semibold text-[var(--text-primary)] tabular-nums leading-none mt-2 tracking-[-0.03em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {averageScore !== null ? `${averageScore}%` : "—"}
              </p>
            </div>
            <div className="text-right min-w-0">
              <p className="text-xs text-[var(--text-muted)]">Active track</p>
              <p className="text-sm font-medium text-[var(--text-primary)] mt-1.5 truncate max-w-[190px]">
                {latestSession ? `${latestSession.company} · ${latestSession.role}` : "General engineering"}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Target speaking pace</span>
              <span className="font-mono tabular-nums text-[var(--accent-gold)] font-medium">
                130–160 WPM
              </span>
            </div>
            <div className="h-[68px] flex items-end gap-1.5 pt-2 px-3.5 pb-2.5 rounded-xl bg-[var(--bg-app)]/85 border border-[var(--border-hairline)]">
              {cadenceSamples.map((height, idx) => {
                const isInTargetBand = idx >= 4 && idx <= 11;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-full transition-all ${
                      isInTargetBand ? "bg-gradient-to-t from-[#3b82f6] to-[#7bb0ff]" : "bg-[#1e2c47]"
                    }`}
                    style={{ height: `${Math.round(height * 0.46)}px` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
            <span>Voice &amp; whiteboard ready</span>
            <div className="flex items-center gap-2 shrink-0">
              {onNavigateToCalibrate && (
                <button
                  type="button"
                  onClick={onNavigateToCalibrate}
                  className="h-8 px-3 rounded-lg btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="h-3.5 w-3.5" strokeWidth={1.65} />
                  <span>Audio check</span>
                </button>
              )}
              <button
                type="button"
                onClick={onStartInterview}
                className="h-8 px-3.5 rounded-lg btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Open boardroom
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Secondary Asymmetric Grid: Preparation Tools (8) + Role Patterns (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bento-card p-7 flex flex-col justify-between gap-6">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2
                className="text-[18px] font-semibold text-[var(--text-primary)] tracking-[-0.02em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Preparation tools
              </h2>
              <p className="text-[13px] text-[var(--text-muted)] mt-1">
                Core practice, auditing, and study workflows
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
              4 modules
            </span>
          </div>

          {/* Clean single-surface hairline-separated grid (no nested boxed card clutter) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 divide-y sm:divide-y-0 divide-[var(--border-hairline)]">
            {workflows.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.action}
                  className="py-4 px-4 -mx-2 rounded-xl hover:bg-[rgba(186,206,240,0.045)] border border-transparent hover:border-[var(--border-hairline)] transition-all flex flex-col justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between w-full">
                    <Icon
                      className="h-[18px] w-[18px] text-[var(--accent-ink)] shrink-0"
                      strokeWidth={1.65}
                    />
                    <span className="text-xs text-[var(--text-muted)]">{item.meta}</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-[var(--text-primary)] group-hover:text-white transition-colors">
                        {item.title}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-ink)] transition-colors shrink-0"
                        strokeWidth={1.65}
                      />
                    </div>
                    <p className="text-[13px] text-[var(--text-secondary)] line-clamp-2 leading-[1.55]">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Curated Company Tracks (4 cols) */}
        <section className="lg:col-span-4 bento-card p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2
                className="text-[18px] font-semibold text-[var(--text-primary)] tracking-[-0.02em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Role patterns
              </h2>
              <Briefcase className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.65} />
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {targetCompanies.map((company) => (
                <button
                  key={company.name}
                  type="button"
                  onClick={onExploreCompanies || onStartInterview}
                  className="w-full py-3 px-2 -mx-2 hover:bg-[rgba(186,206,240,0.045)] rounded-lg flex items-center justify-between gap-3 transition-colors cursor-pointer text-left group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] group-hover:border-[var(--accent)]/60 flex items-center justify-center text-xs font-mono font-medium text-[var(--text-primary)] shrink-0 transition-colors">
                      {company.code}
                    </span>
                    <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {company.name}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {company.focus}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onExploreCompanies}
            className="w-full h-10 btn-secondary rounded-xl text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse all role templates</span>
          </button>
        </section>
      </div>
    </div>
  );
}
