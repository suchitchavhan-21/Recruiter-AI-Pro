import React from "react";
import { Award, Check, Copy, FileDown, Info } from "lucide-react";
import { RESUME_TEMPLATES } from "../../data/resumeTemplates";

interface ScannerComparisonAndExportTabsProps {
  activeTab: string;
  realScanData: any;
  uploadedFileName?: string;
  targetRole: string;
  baseScore: number;
  calculatedScore: number;
  calculatedAtsMatch: number;
  roadmapRecommendations: any[];
  isOptimized: boolean;
  handleOptimizeAll: () => void;
  originalScrollRef: React.RefObject<HTMLDivElement | null>;
  optimizedScrollRef: React.RefObject<HTMLDivElement | null>;
  syncScroll: boolean;
  setSyncScroll: React.Dispatch<React.SetStateAction<boolean>>;
  onScrollSync: (source: "original" | "optimized") => void;
  selectedTemplateId: string;
  setSelectedTemplateId: React.Dispatch<React.SetStateAction<string>>;
  copiedTemplateId: string | null;
  handleCopyTemplate: (tmpl: any) => void;
  handleDownloadTemplateFile: (tmpl: any) => void;
  handleDownloadReport: (title: string, format: string) => void;
  triggerToast: (text: string, type?: "success" | "info" | "error") => void;
}

export default function ScannerComparisonAndExportTabs({
  activeTab,
  realScanData,
  uploadedFileName,
  targetRole,
  baseScore,
  calculatedScore,
  calculatedAtsMatch,
  roadmapRecommendations,
  isOptimized,
  handleOptimizeAll,
  originalScrollRef,
  optimizedScrollRef,
  syncScroll,
  setSyncScroll,
  onScrollSync,
  selectedTemplateId,
  setSelectedTemplateId,
  copiedTemplateId,
  handleCopyTemplate,
  handleDownloadTemplateFile,
  handleDownloadReport,
  triggerToast
}: ScannerComparisonAndExportTabsProps) {
  if (activeTab === "after") {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
              Before vs After Resume Comparison
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Compare your original resume text side by side with suggested ATS rewrites.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncScroll}
                onChange={(e) => setSyncScroll(e.target.checked)}
                className="rounded border-[var(--border-strong)] cursor-pointer"
              />
              <span>Synchronize scroll</span>
            </label>
            <button
              onClick={handleOptimizeAll}
              disabled={isOptimized}
              className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono font-medium disabled:opacity-50 cursor-pointer"
            >
              {isOptimized ? "All Changes Applied" : "Apply All Rewrites"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:h-[500px]">
          <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col h-full overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
              <span className="text-xs font-medium text-[var(--negative)] font-mono">Original resume output</span>
              <span className="text-xs font-mono text-[var(--text-muted)]">Baseline scan</span>
            </div>

            <div
              ref={originalScrollRef}
              onScroll={() => onScrollSync("original")}
              className="p-5 overflow-y-auto flex-1 font-mono text-xs text-[var(--text-secondary)] leading-relaxed space-y-4"
            >
              <div className="space-y-4">
                <div className="text-center space-y-1 border-b border-[var(--border-hairline)] pb-3">
                  <h4 className="font-medium text-[var(--text-primary)]">{uploadedFileName || "Original Resume"}</h4>
                  <p className="text-xs text-[var(--text-muted)]">Target role: {targetRole}</p>
                </div>

                {roadmapRecommendations.length > 0 ? (
                  roadmapRecommendations.map((rec: any, idx: number) => (
                    <div key={rec.id || idx} className="space-y-1">
                      <p className="text-xs text-[var(--text-muted)] font-medium">{rec.issue}</p>
                      <p className="bg-[var(--bg-card)] text-[var(--negative)] border border-[var(--negative)]/30 p-2.5 rounded-lg">
                        • {rec.current}
                      </p>
                    </div>
                  ))
                ) : (
                  <pre className="whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                    {realScanData?.parsedText || "No text loaded."}
                  </pre>
                )}
              </div>
            </div>
          </div>

          <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col h-full overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
              <span className="text-xs font-medium text-[var(--positive)] font-mono">Optimized resume output</span>
              <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                Projected ATS: {calculatedScore}%
              </span>
            </div>

            <div
              ref={optimizedScrollRef}
              onScroll={() => onScrollSync("optimized")}
              className="p-5 overflow-y-auto flex-1 font-mono text-xs text-[var(--text-primary)] leading-relaxed space-y-4"
            >
              <div className="space-y-4">
                <div className="text-center space-y-1 border-b border-[var(--border-hairline)] pb-3">
                  <h4 className="font-medium text-[var(--text-primary)]">{uploadedFileName || "Optimized Resume"}</h4>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    Target role: {targetRole} · Projected ATS: {calculatedScore}%
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="font-medium text-[var(--text-muted)] block text-xs">Recruiter executive summary</span>
                  <p
                    className="bg-[var(--bg-card)] text-[var(--positive)] border border-[var(--positive)]/30 p-3 rounded-lg cursor-help"
                    onClick={() =>
                      triggerToast("Summary reflects structured analysis of your uploaded document.", "info")
                    }
                  >
                    {realScanData?.recruiterExecutiveSummary ||
                      realScanData?.analysis?.summary ||
                      "No executive summary returned for this scan."}
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="font-medium text-[var(--text-muted)] block text-xs">Optimized bullet rewrites</span>
                  <div className="space-y-2">
                    {roadmapRecommendations.length > 0 ? (
                      roadmapRecommendations.map((rec: any, idx: number) => (
                        <div
                          key={rec.id || idx}
                          className="bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--positive)]/30 p-2.5 rounded-lg space-y-0.5"
                        >
                          <p className="text-xs text-[var(--positive)] font-medium">
                            {rec.issue} ({rec.atsGain})
                          </p>
                          <p className="text-[var(--text-secondary)]">• {rec.suggested}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-[var(--text-muted)] text-xs">No bullet rewrites suggested for this scan.</p>
                    )}
                  </div>
                </div>

                {realScanData?.optimizedResumeText && (
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)]">
                    <span className="font-medium text-[var(--text-muted)] block text-xs">Rewritten text preview</span>
                    <pre className="whitespace-pre-wrap text-xs text-[var(--text-secondary)] bg-[var(--bg-card)] p-3 rounded-lg border border-[var(--border-hairline)]">
                      {realScanData.optimizedResumeText}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "recruiter") {
    const sections = realScanData?.analysis?.sections || {};
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
            Recruiter Assessment Matrix
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Section-level scorecard and target role alignment measured from your scan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <h4 className="text-sm font-medium text-[var(--text-primary)]">Candidate Skills Scoring Matrix</h4>

            <div className="space-y-3 font-mono text-xs">
              {[
                { label: "Skills coverage", score: sections.skills?.score ?? baseScore, bar: "bg-[var(--accent)]" },
                { label: "Work experience depth", score: sections.experience?.score ?? baseScore, bar: "bg-[var(--accent)]" },
                { label: "Projects & architecture", score: sections.projects?.score ?? baseScore, bar: "bg-[var(--accent)]" },
                { label: "Education signals", score: sections.education?.score ?? baseScore, bar: "bg-[var(--text-muted)]" },
                { label: "ATS formatting structure", score: sections.formatting?.score ?? baseScore, bar: "bg-[var(--positive)]" },
                { label: "Measured ATS composite", score: calculatedScore, bar: "bg-[var(--positive)]" }
              ].map((metric) => (
                <div key={metric.label} className="space-y-1.5">
                  <div className="flex justify-between text-[var(--text-secondary)] tabular-nums">
                    <span>{metric.label}</span>
                    <span className="text-[var(--text-primary)] font-medium">{metric.score}%</span>
                  </div>
                  <div className="w-full bg-[var(--bg-raised)] h-2 rounded-full overflow-hidden">
                    <div className={`${metric.bar} h-full rounded-full`} style={{ width: `${metric.score}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4 text-xs">
            <h4 className="text-sm font-medium text-[var(--text-primary)]">Recruiting Recommendation</h4>

            <div className="space-y-3 text-[var(--text-secondary)] leading-relaxed">
              <p>
                <strong className="font-medium text-[var(--text-primary)]">Experience assessment: </strong>
                {sections.experience?.feedback || "Upload and scan a resume to receive section-by-section commentary."}
              </p>
              <p>
                <strong className="font-medium text-[var(--text-primary)]">Formatting & projects: </strong>
                {sections.formatting?.feedback ||
                  sections.projects?.feedback ||
                  "Actionable formatting and project impact advice will appear after running a scan."}
              </p>
              <p className="bg-[var(--bg-card)] border border-[var(--border-strong)] p-3 rounded-lg text-[var(--text-primary)] font-mono leading-relaxed">
                <strong className="font-medium text-[var(--accent-ink)]">Executive summary: </strong>
                {realScanData?.recruiterExecutiveSummary || realScanData?.analysis?.summary || "No scan summary available yet."}
              </p>
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4 md:col-span-2">
            <div className="flex items-center border-b border-[var(--border-hairline)] pb-2.5 justify-between">
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <Award className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <h4 className="text-sm font-medium">Target Job Role Alignment Audit</h4>
              </div>
              <span className="text-xs text-[var(--text-muted)] font-mono">Target: {targetRole}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
              <div className="flex flex-col items-center justify-center p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-2 text-center">
                <span className="text-xs text-[var(--text-muted)] font-mono block">Alignment match</span>
                <span className="text-3xl font-medium text-[var(--text-primary)] font-mono tabular-nums">
                  {realScanData?.roleAlignment?.targetRoleAlignmentScore ?? calculatedAtsMatch}%
                </span>
                <div className="w-full bg-[var(--bg-raised)] h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[var(--accent)] h-full rounded-full"
                    style={{ width: `${realScanData?.roleAlignment?.targetRoleAlignmentScore ?? calculatedAtsMatch}%` }}
                  />
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-3">
                <div>
                  <span className="text-xs text-[var(--text-muted)] font-mono block">Detected profile role</span>
                  <span className="font-medium text-[var(--accent-ink)] text-sm font-mono block mt-0.5">
                    {realScanData?.roleAlignment?.detectedCurrentRole || targetRole}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--text-muted)] font-mono block">Desired target role</span>
                  <span className="font-medium text-[var(--positive)] text-sm font-mono block mt-0.5">{targetRole}</span>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] font-mono block">Alignment critique</span>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  {realScanData?.roleAlignment?.targetRoleAlignmentFeedback ||
                    realScanData?.analysis?.summary ||
                    `Review missing keywords and quantified bullet suggestions for ${targetRole} roles.`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // activeTab === "downloads"
  const activeTemplate = RESUME_TEMPLATES.find((t) => t.id === selectedTemplateId) || RESUME_TEMPLATES[0];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">Download Center</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Export scan audit reports, optimized text rewrites, and ATS-compliant templates.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { title: "Optimized Resume Text", format: "TXT", desc: "Plain-text linear layout containing your executive summary and applied rewrites." },
          { title: "Full ATS Audit Report", format: "JSON", desc: "Machine-readable ATS scores, section feedback, and skill gaps." },
          { title: "Recruiter Strategy Brief", format: "TXT", desc: "Formatted recruiter critique, role alignment, and action checklist." }
        ].map((dl) => (
          <div
            key={dl.title}
            className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col justify-between space-y-3"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-card)] border border-[var(--border-hairline)] px-2 py-0.5 rounded inline-block">
                {dl.format}
              </span>
              <h4 className="text-sm font-medium text-[var(--text-primary)] pt-1">{dl.title}</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{dl.desc}</p>
            </div>

            <button
              onClick={() => handleDownloadReport(dl.title, dl.format)}
              className="w-full h-9 btn-secondary rounded-lg text-xs font-mono font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileDown className="h-4 w-4" strokeWidth={1.5} />
              <span>Download {dl.format}</span>
            </button>
          </div>
        ))}
      </div>

      <div className="pt-6 border-t border-[var(--border-hairline)] space-y-6">
        <div>
          <h4 className="text-sm font-medium text-[var(--text-primary)]">ATS-Compliant Base Resume Templates</h4>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Copy or download single-column plain-text templates designed for linear ATS parsing.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-2">
              <span className="text-xs text-[var(--text-muted)] font-mono block">Available frameworks</span>
              <div className="space-y-2">
                {RESUME_TEMPLATES.map((tmpl) => {
                  const isSelected = tmpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tmpl.id}
                      onClick={() => setSelectedTemplateId(tmpl.id)}
                      className={`w-full p-3.5 text-left rounded-xl border transition-colors flex flex-col gap-1 cursor-pointer ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span className="text-xs font-medium font-mono text-[var(--text-primary)]">{tmpl.name}</span>
                      <span className="text-xs text-[var(--text-secondary)] leading-normal line-clamp-2">
                        {tmpl.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-3">
              <h5 className="text-xs text-[var(--accent-ink)] font-medium font-mono flex items-center gap-1.5">
                <Info className="h-4 w-4" strokeWidth={1.5} />
                <span>Optimization insights</span>
              </h5>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeTemplate.tips.map((tip, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-[var(--accent-ink)] font-mono tabular-nums">0{idx + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl overflow-hidden flex flex-col h-[520px]">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex flex-col sm:flex-row justify-between sm:items-center gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--positive)]" />
                <span className="text-xs font-medium text-[var(--text-primary)] font-mono">{activeTemplate.name}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopyTemplate(activeTemplate)}
                  className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTemplateId === selectedTemplateId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                      <span className="text-[var(--positive)]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Copy Raw Text</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => handleDownloadTemplateFile(activeTemplate)}
                  className="h-8 px-3 btn-primary rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Download (.txt)</span>
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1 font-mono text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
              {activeTemplate.rawText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
