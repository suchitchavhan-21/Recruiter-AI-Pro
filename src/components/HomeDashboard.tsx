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
      {/* Greeting Strip + Compact Hairline Progress Summary */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-sm text-[var(--text-secondary)]">
            Welcome in, <span className="font-medium text-[var(--text-primary)]">{firstName}</span>
          </p>
          <h1
            className="text-3xl md:text-[36px] font-semibold text-[var(--text-primary)] tracking-[-0.03em] leading-[1.1]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Structured mock interviews and ATS resume audits
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl neural-surface min-w-[144px]">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>Mock runs</span>
              <span className="text-[var(--text-primary)] font-medium tabular-nums">{validScores.length}</span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#3b82f6] to-[#7bb0ff]"
                style={{ width: `${sessionFillPct}%` }}
              />
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-xl neural-surface min-w-[158px]">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>Avg score</span>
              <span className="text-[var(--accent-gold)] font-medium tabular-nums">
                {averageScore !== null ? `${averageScore}%` : "—"}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--bg-raised)] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#60a5fa] to-[#dfb95b]"
                style={{ width: `${scoreFillPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Primary Asymmetric Split: Studio Action (7) + Telemetry Console (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bento-card p-6 md:p-8 flex flex-col justify-between space-y-6 relative overflow-hidden">
          <div className="neural-pathway-accent-line" aria-hidden="true" />
          <svg
            aria-hidden="true"
            viewBox="0 0 420 140"
            className="pointer-events-none absolute -right-10 -top-6 w-72 h-28 opacity-40"
            fill="none"
          >
            <path
              d="M12 118 C 96 96, 174 34, 286 38 C 344 40, 382 22, 412 12"
              stroke="rgba(123, 176, 255, 0.35)"
              strokeWidth="1.2"
            />
            <path
              d="M36 130 C 128 112, 212 66, 318 64 C 362 63, 392 48, 414 36"
              stroke="rgba(223, 185, 91, 0.28)"
              strokeWidth="1"
            />
            <circle cx="174" cy="54" r="2.5" fill="#7bb0ff" />
            <circle cx="286" cy="38" r="3" fill="#dfb95b" />
          </svg>

          <div className="space-y-4 relative z-10">
            <h2
              className="text-lg font-semibold text-[var(--text-primary)] tracking-[-0.015em]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Interview studio
            </h2>

            <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Practice technical, system design, and behavioral rounds with live speech pace tracking and rubric scoring tailored to your target role.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onStartInterview}
                className="h-10 px-5 btn-primary rounded-xl text-[13.5px] font-medium flex items-center gap-2 cursor-pointer"
                id="btn-start-simulation"
              >
                <Mic className="h-4 w-4" strokeWidth={1.7} />
                <span>Start mock interview</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
              </button>

              <button
                onClick={onNavigateToResume}
                className="h-10 px-5 btn-secondary rounded-xl text-[13.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
                <span>Audit resume</span>
              </button>

              <button
                onClick={onExploreCompanies}
                className="h-10 px-3.5 rounded-xl text-[13.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors cursor-pointer flex items-center gap-1"
                id="btn-explore-companies"
              >
                <span>Explore roles</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">Voice &amp; STAR</span>
                <span className="font-mono text-[var(--text-muted)]">Live</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-[#3b82f6] to-[#7bb0ff]" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">ATS Parser</span>
                <span className="font-mono text-[var(--text-muted)]">PDF/DOCX</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#60a5fa] to-[#dfb95b]" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)] font-medium">RAG Grounding</span>
                <span className="font-mono text-[var(--positive)]">Ready</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--bg-raised)] overflow-hidden">
                <div className="h-full w-full rounded-full bg-[var(--positive)]" />
              </div>
            </div>
          </div>
        </section>

        {/* Right Telemetry Card */}
        <section className="lg:col-span-5 bento-card-dark p-6 flex flex-col justify-between space-y-5 relative overflow-hidden">
          <div className="neural-pathway-accent-line" aria-hidden="true" />
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3.5">
            <span className="text-xs font-mono text-[var(--text-secondary)]">Studio telemetry</span>
            <span className="text-xs font-mono text-[var(--accent-ink)] tabular-nums">
              {averageScore !== null
                ? `${averageScore}% Avg (${validScores.length} runs)`
                : "No sessions yet"}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Latest benchmark</div>
              <div
                className="text-[38px] font-semibold text-[var(--text-primary)] tabular-nums leading-none mt-1.5 tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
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

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-[var(--text-secondary)]">
              <span>Target speaking pace</span>
              <span className="tabular-nums text-[var(--accent-gold)] font-medium">130–160 WPM</span>
            </div>
            <div className="h-16 flex items-end gap-1.5 pt-2 px-3 pb-2 rounded-xl bg-[var(--bg-app)]/80 border border-[var(--border-hairline)]">
              {cadenceSamples.map((height, idx) => {
                const isInTargetBand = idx >= 4 && idx <= 11;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-full transition-all ${
                      isInTargetBand ? "bg-gradient-to-t from-[#3b82f6] to-[#7bb0ff]" : "bg-[#22304b]"
                    }`}
                    style={{ height: `${Math.round(height * 0.45)}px` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
            <span>Live voice &amp; whiteboard ready</span>
            <div className="flex items-center gap-2">
              {onNavigateToCalibrate && (
                <button
                  type="button"
                  onClick={onNavigateToCalibrate}
                  className="px-2.5 py-1 rounded-lg btn-secondary text-xs font-mono flex items-center gap-1 cursor-pointer"
                >
                  <Sliders className="h-3 w-3" strokeWidth={1.6} />
                  <span>Audio check</span>
                </button>
              )}
              <button
                type="button"
                onClick={onStartInterview}
                className="px-3 py-1 rounded-lg btn-primary font-mono text-xs font-medium cursor-pointer"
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
              <h2
                className="text-base font-semibold text-[var(--text-primary)] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Preparation tools
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Core practice, auditing, and study workflows</p>
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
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
                  className="p-4 rounded-xl bg-[var(--bg-app)]/85 border border-[var(--border-hairline)] neural-card-interactive flex flex-col justify-between gap-4 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between w-full">
                    <Icon className="h-4 w-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.6} />
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {item.meta}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-ink)] transition-colors shrink-0"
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

        {/* Curated Company Tracks Card (4 cols) */}
        <section className="lg:col-span-4 bento-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2
                className="text-base font-semibold text-[var(--text-primary)] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Role patterns
              </h2>
              <Briefcase className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.6} />
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {targetCompanies.map((company) => (
                <button
                  key={company.name}
                  type="button"
                  onClick={onExploreCompanies || onStartInterview}
                  className="w-full py-2.5 px-2 hover:bg-[var(--bg-raised)]/80 rounded-lg flex items-center justify-between gap-3 transition-colors cursor-pointer text-left group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-[var(--bg-app)] border border-[var(--border-strong)] group-hover:border-[var(--accent)]/60 flex items-center justify-center text-[11px] font-mono font-medium text-[var(--text-primary)] shrink-0 transition-colors">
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
            className="w-full h-10 btn-secondary rounded-xl text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse all role templates</span>
          </button>
        </section>
      </div>
    </div>
  );
}
