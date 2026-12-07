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

  // Cadence bars representing target 130-160 WPM window
  const cadenceSamples = [28, 42, 64, 58, 76, 84, 72, 92, 68, 54, 78, 86, 62, 48, 70, 52];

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

  const sessionFillPct = Math.min(100, Math.max(12, validScores.length * 20));
  const scoreFillPct = averageScore !== null ? Math.min(100, Math.max(10, averageScore)) : 18;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Crextio Greeting Strip + Quick Pill Metrics */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-sm text-[var(--text-secondary)]">
            Welcome in, <span className="font-medium text-[var(--text-primary)]">{firstName}</span>
          </p>
          <h1 className="text-3xl md:text-[36px] font-semibold text-[var(--text-primary)] tracking-[-0.03em] leading-[1.1]">
            Structured mock interviews and ATS resume audits
          </h1>
        </div>

        {/* Crextio KPI Progress Pills */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] min-w-[140px]">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>Mock runs</span>
              <span className="text-[var(--text-primary)] font-medium tabular-nums">{validScores.length}</span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--btn-primary-bg)]"
                style={{ width: `${sessionFillPct}%` }}
              />
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] min-w-[155px]">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>Avg score</span>
              <span className="text-[var(--accent-ink)] font-medium tabular-nums">
                {averageScore !== null ? `${averageScore}%` : "—"}
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full crextio-stripe-bar overflow-hidden border border-[var(--border-hairline)]">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${scoreFillPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Primary Crextio Bento Row: 7 / 5 Asymmetric Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Bento Card: Studio Action & Readiness Summary */}
        <section className="lg:col-span-7 bento-card p-6 md:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-mono font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span>Interview studio</span>
            </div>

            <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Practice technical, system design, and behavioral rounds with live speech pace tracking and rubric scoring tailored to your target role.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onStartInterview}
                className="h-10 px-5 btn-primary rounded-full text-[13.5px] font-medium flex items-center gap-2 cursor-pointer"
                id="btn-start-simulation"
              >
                <Mic className="h-4 w-4" strokeWidth={1.7} />
                <span>Start mock interview</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
              </button>

              <button
                onClick={onNavigateToResume}
                className="h-10 px-5 btn-secondary rounded-full text-[13.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
                <span>Audit resume</span>
              </button>

              <button
                onClick={onExploreCompanies}
                className="h-10 px-3.5 rounded-full text-[13.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors cursor-pointer flex items-center gap-1"
                id="btn-explore-companies"
              >
                <span>Explore roles</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          {/* Crextio-style Striped Readiness Track */}
          <div className="pt-5 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">Voice & STAR</span>
                <span className="font-mono text-[var(--text-muted)]">Live</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full w-4/5 rounded-full bg-[var(--accent)]" />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">ATS Parser</span>
                <span className="font-mono text-[var(--text-muted)]">PDF/DOCX</span>
              </div>
              <div className="h-2 rounded-full crextio-stripe-bar overflow-hidden border border-[var(--border-hairline)]">
                <div className="h-full w-3/4 rounded-full bg-[var(--btn-primary-bg)]" />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">RAG Grounding</span>
                <span className="font-mono text-[var(--positive)]">Ready</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full w-full rounded-full bg-[var(--positive)]" />
              </div>
            </div>
          </div>
        </section>

        {/* Right Bento Card: Inverted Charcoal Studio Telemetry Console */}
        <section className="lg:col-span-5 bento-card-dark p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#f5c518]" />
              <span className="text-xs font-mono text-white/75">Studio telemetry</span>
            </div>
            <span className="text-xs font-mono text-[#f5c518] bg-white/10 px-2.5 py-1 rounded-full tabular-nums">
              {averageScore !== null
                ? `${averageScore}% Avg (${validScores.length} runs)`
                : "No sessions yet"}
            </span>
          </div>

          {/* Key Figure */}
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div className="text-xs text-white/60">Latest benchmark</div>
              <div className="text-[38px] font-semibold text-white tabular-nums leading-none mt-1.5 tracking-tight">
                {averageScore !== null ? `${averageScore}%` : "—"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-white/60">Active track</div>
              <div className="text-sm font-medium text-white mt-1 truncate max-w-[180px]">
                {latestSession ? `${latestSession.company} · ${latestSession.role}` : "General engineering"}
              </div>
            </div>
          </div>

          {/* Golden Cadence Meter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-white/65">
              <span>Target speaking pace</span>
              <span className="tabular-nums text-[#f5c518] font-medium">130–160 WPM</span>
            </div>
            <div className="h-16 flex items-end gap-1.5 pt-2 px-3 pb-2 rounded-2xl bg-black/25 border border-white/10">
              {cadenceSamples.map((height, idx) => {
                const isInTargetBand = idx >= 4 && idx <= 11;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-full transition-all ${
                      isInTargetBand ? "bg-[#f5c518]" : "bg-white/20"
                    }`}
                    style={{ height: `${Math.round(height * 0.45)}px` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs text-white/75">
            <span>Live voice & whiteboard ready</span>
            <div className="flex items-center gap-2">
              {onNavigateToCalibrate && (
                <button
                  type="button"
                  onClick={onNavigateToCalibrate}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-mono flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sliders className="h-3 w-3" strokeWidth={1.6} />
                  <span>Audio check</span>
                </button>
              )}
              <button
                type="button"
                onClick={onStartInterview}
                className="px-3 py-1 rounded-full bg-[#f5c518] hover:bg-[#fbd34d] text-[#1c1b18] font-mono text-xs font-medium cursor-pointer transition-colors"
              >
                Open boardroom
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Secondary Bento Grid: Asymmetric 8 / 4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preparation Modules Bento Card (8 cols) */}
        <section className="lg:col-span-8 bento-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">Preparation tools</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Core practice, auditing, and study workflows</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[var(--bg-raised)] text-xs font-mono text-[var(--text-secondary)] tabular-nums">
              4 modules
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workflows.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.action}
                  className="p-4 rounded-2xl bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex flex-col justify-between gap-4 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.6} />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--text-muted)]">
                      {item.meta}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0"
                        strokeWidth={1.6}
                      />
                    </div>
                    <p className="text-[12.5px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Curated Company Tracks Bento Card (4 cols) */}
        <section className="lg:col-span-4 bento-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">Role patterns</h2>
              <span className="w-8 h-8 rounded-full bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-center">
                <Briefcase className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.6} />
              </span>
            </div>

            <div className="space-y-2">
              {targetCompanies.map((company) => (
                <button
                  key={company.name}
                  type="button"
                  onClick={onExploreCompanies || onStartInterview}
                  className="w-full h-10 px-3 rounded-full bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex items-center justify-between gap-3 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[var(--bg-card)] border border-[var(--border-strong)] flex items-center justify-center text-[11px] font-mono font-medium text-[var(--text-primary)] shrink-0">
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
            className="w-full h-10 btn-secondary rounded-full text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse all role templates</span>
          </button>
        </section>
      </div>
    </div>
  );
}
