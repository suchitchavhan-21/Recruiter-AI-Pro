import React from "react";
import { Mic, FileText, TrendingUp } from "lucide-react";

export function AuthBrandPanel() {
  return (
    <div className="w-full h-full glass-brand-panel p-6 sm:p-8 md:p-10 flex flex-col justify-between relative">
      <div className="space-y-8 relative z-10">
        {/* Studio Logo Mark + Wordmark */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="text-[var(--accent-ink)]"
            >
              <rect x="2" y="2" width="5" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10 4.5H14M10 8H13M10 11.5H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <span className="block text-[16px] font-semibold text-[var(--text-primary)] leading-none">
              Recruiter AI Pro
            </span>
            <span className="block text-xs text-[var(--text-muted)] font-mono mt-1">
              Interview Studio
            </span>
          </div>
        </div>

        {/* Headline & Plain Description */}
        <div className="space-y-3">
          <h1 className="text-2xl sm:text-3xl font-medium text-[var(--text-primary)] tracking-tight leading-[1.15]">
            Mock interviews, ATS resume audits, and role tracking in one studio
          </h1>
          <p className="text-[var(--text-secondary)] text-[14px] leading-relaxed max-w-[400px]">
            Practice structured technical and behavioral rounds with live speech pace measurement and detailed scoring rubrics.
          </p>
        </div>

        {/* Capabilities */}
        <div className="space-y-3 pt-2">
          <div className="glass-benefit-card p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
              <Mic className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div className="space-y-1">
              <h2 className="text-[14px] font-medium text-[var(--text-primary)]">
                Voice-first mock interviews
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
                Run technical, system design, and behavioral rounds with follow-up probing.
              </p>
            </div>
          </div>

          <div className="glass-benefit-card p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
              <FileText className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div className="space-y-1">
              <h2 className="text-[14px] font-medium text-[var(--text-primary)]">
                Deterministic ATS resume audit
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
                Compare your resume against target job descriptions and fix missing keywords.
              </p>
            </div>
          </div>

          <div className="glass-benefit-card p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
              <TrendingUp className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div className="space-y-1">
              <h2 className="text-[14px] font-medium text-[var(--text-primary)]">
                Persisted competency tracking
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
                Review rubric breakdowns, STAR coverage, and WPM delivery over time.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-5 border-t border-[var(--border-hairline)] mt-8 relative z-10">
        <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
          <span>SQLite workspace with local session history</span>
        </div>
      </div>
    </div>
  );
}
