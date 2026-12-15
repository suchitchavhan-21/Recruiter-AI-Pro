import React from "react";
import { Layers, Settings, Sliders, User } from "lucide-react";

interface ScannerAuditTabsProps {
  activeTab: string;
  realScanData: any;
  targetRole: string;
  baseMatch: number;
  grammarIssues: any[];
  roadmapRecommendations: any[];
  appliedGrammar: string[];
  appliedRoadmap: string[];
  toggleGrammarFix: (id: string) => void;
  toggleRoadmapFix: (id: string) => void;
  handleOptimizeAll: () => void;
}

export default function ScannerAuditTabs({
  activeTab,
  realScanData,
  targetRole,
  baseMatch,
  grammarIssues,
  roadmapRecommendations,
  appliedGrammar,
  appliedRoadmap,
  toggleGrammarFix,
  toggleRoadmapFix,
  handleOptimizeAll
}: ScannerAuditTabsProps) {
  if (activeTab === "roadmap") {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
              Optimization Roadmap
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Step-by-step improvements generated from your uploaded document to raise ATS screening pass rates.
            </p>
          </div>

          <button
            onClick={handleOptimizeAll}
            className="h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center gap-2 cursor-pointer shrink-0"
          >
            <span>Apply All Improvements</span>
          </button>
        </div>

        {roadmapRecommendations.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] font-mono">
            No optimization rewrites returned for this resume scan.
          </p>
        ) : (
          <div className="space-y-4">
            {roadmapRecommendations.map((r) => {
              const isApplied = appliedRoadmap.includes(r.id);
              const priorityTone =
                r.priority === "High Priority"
                  ? "border-[var(--negative)]/40 text-[var(--negative)]"
                  : r.priority === "Medium Priority"
                  ? "border-[var(--warning)]/40 text-[var(--warning)]"
                  : "border-[var(--accent)]/40 text-[var(--accent-ink)]";
              return (
                <div
                  key={r.id}
                  className={`p-5 rounded-xl border space-y-4 transition-colors ${
                    isApplied
                      ? "bg-[var(--bg-raised)] border-[var(--positive)]/40"
                      : "bg-[var(--bg-app)] border-[var(--border-hairline)]"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-mono px-2 py-0.5 rounded border bg-[var(--bg-card)] ${priorityTone}`}>
                          {r.priority}
                        </span>
                        <span className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-card)] border border-[var(--border-hairline)] px-2 py-0.5 rounded tabular-nums">
                          {r.atsGain}
                        </span>
                      </div>
                      <h4 className="text-sm font-medium text-[var(--text-primary)]">{r.issue}</h4>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{r.explanation}</p>
                    </div>

                    <button
                      onClick={() => toggleRoadmapFix(r.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-mono font-medium transition-colors shrink-0 cursor-pointer ${
                        isApplied
                          ? "bg-[var(--positive)] text-[#141415]"
                          : "btn-secondary"
                      }`}
                    >
                      {isApplied ? "Applied" : "Apply Improvement"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono leading-relaxed">
                    <div className="bg-[var(--bg-card)] border border-[var(--negative)]/30 rounded-lg p-3.5 space-y-1">
                      <span className="text-xs text-[var(--negative)] block">Original text</span>
                      <p className="text-[var(--text-secondary)]">"{r.current}"</p>
                    </div>
                    <div className="bg-[var(--bg-card)] border border-[var(--positive)]/30 rounded-lg p-3.5 space-y-1">
                      <span className="text-xs text-[var(--positive)] block">Recommended rewrite</span>
                      <p className="text-[var(--text-primary)]">"{r.suggested}"</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row justify-between text-xs font-mono text-[var(--text-muted)] gap-2">
                    <span>Recruiter impact: {r.recruiterBenefit}</span>
                    <span className="text-[var(--accent-ink)]">Target: {targetRole}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === "parameters") {
    const parsedText = String(realScanData?.parsedText || "");
    const parsedLower = parsedText.toLowerCase();
    const formattingSection = realScanData?.analysis?.sections?.formatting;
    const det = realScanData?.deterministicMetrics;
    const detectedSections: string[] = Array.isArray(det?.detectedSections) ? det.detectedSections : [];
    const hasSection = (name: string, fallbackRegex: RegExp) =>
      detectedSections.length > 0 ? detectedSections.includes(name) : fallbackRegex.test(parsedText);

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
            ATS Parameter Matrix
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Verifying extracted contact fields, resume section headers, and structural parsing signals.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <div className="flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-2.5">
              <User className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium">Contact Details</h4>
            </div>
            <div className="space-y-2.5 text-xs font-mono">
              {[
                {
                  label: "Non-empty document",
                  status: parsedText.trim() ? "found" : "missing"
                },
                {
                  label: "Valid email address",
                  status: det?.contactSignals?.hasEmail ?? parsedText.includes("@") ? "found" : "missing"
                },
                {
                  label: "Mobile telephone",
                  status:
                    det?.contactSignals?.hasPhone ?? /\+?\d[\d-\s()]{7,}\d/.test(parsedText) ? "found" : "missing"
                },
                {
                  label: "LinkedIn profile URL",
                  status: det?.contactSignals?.hasLinkedIn ?? parsedLower.includes("linkedin") ? "found" : "missing"
                },
                {
                  label: "GitHub portfolio",
                  status: det?.contactSignals?.hasGitHub ?? parsedLower.includes("github") ? "found" : "missing"
                },
                {
                  label: "Online portfolio / web",
                  status: parsedLower.includes("http") || parsedLower.includes("portfolio") ? "found" : "missing"
                }
              ].map((item) => (
                <div key={item.label} className="flex justify-between items-center">
                  <span className="text-[var(--text-secondary)]">{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-mono border ${
                      item.status === "found"
                        ? "bg-[var(--bg-card)] border-[var(--positive)]/35 text-[var(--positive)]"
                        : "bg-[var(--bg-card)] border-[var(--warning)]/35 text-[var(--warning)]"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <div className="flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-2.5">
              <Layers className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium">Core Section Parsing</h4>
            </div>
            <div className="space-y-2.5 text-xs font-mono">
              {[
                {
                  label: "Professional summary",
                  status: hasSection("Summary", /\b(summary|profile|objective)\b/i) ? "verified" : "missing"
                },
                {
                  label: "Core skills grid",
                  status: hasSection("Skills", /\b(skills|technologies|competencies|expertise)\b/i)
                    ? "verified"
                    : "missing"
                },
                {
                  label: "Work experience",
                  status: hasSection("Experience", /\b(experience|work history|employment)\b/i)
                    ? "verified"
                    : "missing"
                },
                {
                  label: "Engineering projects",
                  status: hasSection("Projects", /\b(projects|open source)\b/i) ? "verified" : "missing"
                },
                {
                  label: "Education credentials",
                  status: hasSection("Education", /\b(education|academic|degree)\b/i) ? "verified" : "missing"
                },
                {
                  label: "Certifications",
                  status: hasSection("Certifications", /\bcertificat/i) ? "verified" : "missing"
                }
              ].map((item) => (
                <div key={item.label} className="flex justify-between items-center">
                  <span className="text-[var(--text-secondary)]">{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-mono border ${
                      item.status === "verified"
                        ? "bg-[var(--bg-card)] border-[var(--positive)]/35 text-[var(--positive)]"
                        : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <div className="flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-2.5">
              <Settings className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium">Formatting Signal</h4>
            </div>
            <div className="space-y-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center justify-between font-mono">
                <span>Section formatting score</span>
                <span className="font-medium text-[var(--text-primary)] tabular-nums">
                  {formattingSection?.score ?? realScanData?.atsScore ?? 0}%
                </span>
              </div>
              <p className="leading-relaxed">
                {formattingSection?.feedback ||
                  "Linear single-column extraction completed. Avoid multi-column tables and canvas text overlays for clean parser ordering."}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
          <div className="flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-3">
            <Sliders className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            <h4 className="text-sm font-medium">Section-by-Section Feedback</h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              { name: "Experience", data: realScanData?.analysis?.sections?.experience },
              { name: "Projects", data: realScanData?.analysis?.sections?.projects },
              { name: "Education", data: realScanData?.analysis?.sections?.education }
            ].map((sec) => (
              <div key={sec.name} className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-1.5">
                <div className="flex justify-between font-mono">
                  <span className="font-medium text-[var(--text-primary)]">{sec.name}</span>
                  <span className="text-[var(--accent-ink)] font-medium tabular-nums">{sec.data?.score ?? 0}%</span>
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  {sec.data?.feedback || "No feedback returned for this section."}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "grammar") {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
            Grammar & Syntax Analysis
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Review syntax corrections detected in your resume text and apply improvements.
          </p>
        </div>

        {grammarIssues.length === 0 ? (
          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl text-xs text-[var(--text-secondary)] font-mono">
            No separate grammar corrections were flagged for this scan. Inspect the Optimization Roadmap for bullet rewrites.
          </div>
        ) : (
          <div className="space-y-4">
            {grammarIssues.map((issue) => {
              const isApplied = appliedGrammar.includes(issue.id);
              return (
                <div
                  key={issue.id}
                  className={`p-5 rounded-xl border space-y-3.5 transition-colors ${
                    isApplied
                      ? "bg-[var(--bg-raised)] border-[var(--positive)]/40"
                      : "bg-[var(--bg-app)] border-[var(--border-hairline)]"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-1">
                      <span className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-card)] border border-[var(--border-hairline)] px-2 py-0.5 rounded inline-block">
                        Grammar & parallel syntax
                      </span>
                      <p className="text-xs text-[var(--text-primary)] mt-1.5 leading-relaxed">
                        {issue.reason}
                      </p>
                    </div>

                    <button
                      onClick={() => toggleGrammarFix(issue.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-mono font-medium transition-colors shrink-0 cursor-pointer ${
                        isApplied ? "bg-[var(--positive)] text-[#141415]" : "btn-secondary"
                      }`}
                    >
                      {isApplied ? "Applied" : "Accept Fix"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                    <div className="bg-[var(--bg-card)] border border-[var(--negative)]/30 rounded-lg p-3 space-y-1">
                      <span className="text-xs text-[var(--negative)] block">Current sentence</span>
                      <p className="text-[var(--text-secondary)]">"{issue.current}"</p>
                    </div>
                    <div className="bg-[var(--bg-card)] border border-[var(--positive)]/30 rounded-lg p-3 space-y-1">
                      <span className="text-xs text-[var(--positive)] block">Corrected sentence</span>
                      <p className="text-[var(--text-primary)]">"{issue.suggested}"</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === "keywords") {
    const presentSkills: string[] = realScanData?.roleAlignment?.presentTechSkills || [];
    const missingSkills: string[] = realScanData?.roleAlignment?.missingTechSkills || [];
    const totalKeywords = presentSkills.length + missingSkills.length;
    const coveragePct = totalKeywords > 0 ? Math.round((presentSkills.length / totalKeywords) * 100) : baseMatch;
    const isJdSource =
      realScanData?.keywordSource === "job_description" ||
      realScanData?.deterministicMetrics?.keywordSource === "job_description";

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
            Skills & Keyword Matching
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Comparing detected resume skills against "{targetRole}" requirements.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <h4 className="text-sm font-medium text-[var(--text-primary)]">Keyword matching density</h4>

            <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-4">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle
                    cx="56"
                    cy="56"
                    r="48"
                    stroke="currentColor"
                    className="text-[var(--border-strong)]"
                    strokeWidth="7"
                    fill="transparent"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r="48"
                    stroke="var(--accent)"
                    strokeWidth="7"
                    fill="transparent"
                    strokeDasharray="301.6"
                    strokeDashoffset={301.6 - (301.6 * baseMatch) / 100}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-xl font-medium text-[var(--text-primary)] tabular-nums">
                    {baseMatch}%
                  </span>
                  <span className="text-xs text-[var(--text-muted)] font-mono block">
                    {isJdSource ? "JD Match" : "Preset"}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3 text-xs font-mono">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[var(--text-secondary)] tabular-nums">
                    <span>Detected skills</span>
                    <span>
                      {presentSkills.length} / {totalKeywords || presentSkills.length}
                    </span>
                  </div>
                  <div className="w-full bg-[var(--bg-raised)] h-2 rounded-full overflow-hidden">
                    <div className="bg-[var(--accent)] h-full rounded-full" style={{ width: `${coveragePct}%` }} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[var(--text-secondary)] tabular-nums">
                    <span>Missing keywords</span>
                    <span>{missingSkills.length} identified</span>
                  </div>
                  <div className="w-full bg-[var(--bg-raised)] h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-[var(--warning)] h-full rounded-full"
                      style={{ width: `${totalKeywords > 0 ? Math.round((missingSkills.length / totalKeywords) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2">
              <h4 className="text-xs font-mono text-[var(--text-muted)] block">Detected skill tags</h4>
              <div className="p-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg flex flex-wrap gap-2">
                {totalKeywords > 0 ? (
                  [
                    ...presentSkills.map((s) => ({ text: s, found: true })),
                    ...missingSkills.map((s) => ({ text: s, found: false }))
                  ].map((word) => (
                    <span
                      key={word.text}
                      className={`px-2 py-0.5 rounded text-xs font-mono border ${
                        word.found
                          ? "bg-[var(--bg-raised)] border-[var(--border-strong)] text-[var(--text-primary)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                      }`}
                    >
                      {word.text}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[var(--text-muted)] font-mono">No technical tags extracted yet.</span>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-6">
            <div className="border-b border-[var(--border-hairline)] pb-3">
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Required vs Missing Role Skills</h4>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">Target role benchmark: {targetRole}</p>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs text-[var(--positive)] font-mono block">Present in resume</span>
                <div className="flex flex-wrap gap-1.5">
                  {presentSkills.length > 0 ? (
                    presentSkills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-md bg-[var(--bg-card)] border border-[var(--positive)]/35 text-[var(--positive)] text-xs font-mono"
                      >
                        + {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--text-muted)] font-mono">None matched yet.</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-[var(--negative)] font-mono block">Missing or recommended</span>
                <div className="flex flex-wrap gap-1.5">
                  {missingSkills.length > 0 ? (
                    missingSkills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-md bg-[var(--bg-card)] border border-[var(--negative)]/35 text-[var(--negative)] text-xs font-mono"
                      >
                        - {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--positive)] font-mono">All core skills detected.</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // activeTab === "experience"
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
          Experience & Project Rewrites
        </h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Review quantified bullet rewrites derived directly from your scanned resume suggestions.
        </p>
      </div>

      {roadmapRecommendations.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] font-mono">
          No experience or project rewrites returned for this scan.
        </p>
      ) : (
        <div className="space-y-4">
          {roadmapRecommendations.map((item, index) => (
            <div
              key={item.id || index}
              className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4"
            >
              <div className="flex justify-between items-center border-b border-[var(--border-hairline)] pb-2.5">
                <h4 className="text-sm font-medium text-[var(--text-primary)]">{item.issue}</h4>
                <span className="text-xs font-mono text-[var(--positive)] bg-[var(--bg-card)] px-2 py-0.5 border border-[var(--positive)]/35 rounded tabular-nums">
                  {item.atsGain}
                </span>
              </div>

              <p className="text-xs text-[var(--text-secondary)]">{item.explanation}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="bg-[var(--bg-card)] border border-[var(--negative)]/30 rounded-lg p-3.5 space-y-1">
                  <span className="text-xs text-[var(--negative)] block">Original bullet</span>
                  <p className="text-[var(--text-secondary)]">"{item.current}"</p>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--positive)]/30 rounded-lg p-3.5 space-y-1">
                  <span className="text-xs text-[var(--positive)] block">Optimized rewrite</span>
                  <p className="text-[var(--text-primary)]">"{item.suggested}"</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
