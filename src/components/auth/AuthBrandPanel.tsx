import React from "react";
import { Mic, FileText, TrendingUp } from "lucide-react";

export function AuthBrandPanel() {
  const pillars = [
    {
      icon: Mic,
      title: "Voice-first mock interviews",
      detail: "Technical, system design, and behavioral rounds with live follow-up probing."
    },
    {
      icon: FileText,
      title: "Deterministic ATS resume audit",
      detail: "Inspect keyword alignment against real job descriptions and surface gaps."
    },
    {
      icon: TrendingUp,
      title: "Persisted competency tracking",
      detail: "Track rubric scores, STAR coverage, and delivery pacing over time."
    }
  ];

  return (
    <div className="w-full h-full glass-brand-panel p-7 sm:p-9 md:p-11 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural Neural Pathway arc (low-contrast light streak, non-distracting) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] opacity-35"
        viewBox="0 0 420 420"
        fill="none"
      >
        <path
          d="M40 310C130 220 220 140 390 80"
          stroke="url(#neuralPathBlue)"
          strokeWidth="1.2"
        />
        <path
          d="M70 360C170 250 250 185 400 145"
          stroke="url(#neuralPathGold)"
          strokeWidth="1"
        />
        <defs>
          <linearGradient id="neuralPathBlue" x1="40" y1="310" x2="390" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0" />
            <stop offset="50%" stopColor="#60A5FA" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="neuralPathGold" x1="70" y1="360" x2="400" y2="145" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DFB95B" stopOpacity="0" />
            <stop offset="55%" stopColor="#DFB95B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#DFB95B" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="space-y-9 relative z-10">
        {/* Precision Brand Mark + Sora Wordmark */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0b1327] border border-[rgba(186,206,240,0.18)] flex items-center justify-center shrink-0">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="5" cy="14" r="2.2" fill="#60A5FA" />
              <circle cx="15" cy="6" r="2.2" fill="#DFB95B" />
              <path d="M6.8 12.6C9.4 10.6 10.6 9.4 13.2 7.4" stroke="#98A6BD" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <span
              className="block text-[15px] font-semibold text-[#F3F6FB] leading-none tracking-[-0.015em]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Recruiter AI Pro
            </span>
            <span className="block text-[11px] font-mono text-[#7C8BA6] mt-1">
              Interview &amp; Operations Suite
            </span>
          </div>
        </div>

        {/* Editorial Headline */}
        <div className="space-y-3.5">
          <h1
            className="text-2xl sm:text-[32px] font-semibold text-[#F3F6FB] tracking-[-0.03em] leading-[1.12]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Mock interviews, ATS resume audits, and role tracking in one studio
          </h1>
          <p className="text-[#98A6BD] text-[14.5px] leading-relaxed max-w-[400px]">
            Practice structured technical and behavioral rounds with live speech pace measurement and detailed scoring rubrics.
          </p>
        </div>

        {/* Clean Divider-Separated Capabilities (zero nested box chrome) */}
        <div className="pt-1">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="glass-benefit-card py-4 flex items-start gap-3.5">
                <Icon className="h-4 w-4 text-[#7BB0FF] mt-0.5 shrink-0" strokeWidth={1.6} />
                <div className="space-y-1 min-w-0">
                  <h2 className="text-[13.5px] font-medium text-[#F3F6FB] tracking-[-0.01em]">
                    {item.title}
                  </h2>
                  <p className="text-[12.5px] text-[#8E9DB5] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-5 border-t border-[rgba(186,206,240,0.09)] mt-8 relative z-10 flex items-center justify-between text-[11px] font-mono text-[#65748E]">
        <span>Encrypted SQLite &amp; RBAC session layer</span>
        <span className="text-[#DFB95B]">Neural Obsidian</span>
      </div>
    </div>
  );
}
