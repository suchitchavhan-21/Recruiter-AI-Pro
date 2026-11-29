import React from "react";
import { Award, Check, Copy, FileDown, Info, Sparkles } from "lucide-react";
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-white text-base font-bold tracking-tight">Synchronized Before vs After Viewer</h3>
            <p className="text-[11px] text-slate-300">
              Compare your original resume text side-by-side with suggested ATS rewrites.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-[10.5px] font-mono text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncScroll}
                onChange={(e) => setSyncScroll(e.target.checked)}
                className="rounded bg-black/40 border-white/20 text-indigo-500 focus:ring-0 cursor-pointer"
              />
              <span>Synchronize Scrollbars</span>
            </label>
            <button
              onClick={handleOptimizeAll}
              disabled={isOptimized}
              className="px-3.5 py-1.5 glass-pill text-indigo-300 hover:text-white rounded-xl text-[10px] font-mono font-bold transition-all disabled:opacity-50 cursor-pointer"
            >
              {isOptimized ? "All Changes Applied" : "Apply All Rewrite Nodes"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-[500px]">
          <div className="glass-panel rounded-2xl flex flex-col h-full overflow-hidden">
            <div className="p-3.5 border-b border-white/10 bg-white/5 flex justify-between items-center shrink-0">
              <span className="text-[10px] font-bold text-rose-400 uppercase font-mono">Original Resume Output</span>
              <span className="text-[9px] font-mono text-slate-400">Baseline Scan</span>
            </div>

            <div
              ref={originalScrollRef}
              onScroll={() => onScrollSync("original")}
              className="p-5 overflow-y-auto flex-1 font-mono text-[10.5px] text-slate-300 leading-relaxed space-y-4"
            >
              <div className="space-y-4">
                <div className="text-center space-y-1 border-b border-white/10 pb-3">
                  <h4 className="font-bold text-slate-200 uppercase">{uploadedFileName || "ORIGINAL RESUME"}</h4>
                  <p className="text-[9px] text-slate-400">Target Role: {targetRole}</p>
                </div>

                {roadmapRecommendations.length > 0 ? (
                  roadmapRecommendations.map((rec: any, idx: number) => (
                    <div key={rec.id || idx} className="space-y-0.5">
                      <p className="text-[9px] text-slate-400 font-bold">{rec.issue}</p>
                      <p className="bg-rose-500/10 text-rose-300 border border-rose-500/20 p-2 rounded-lg">• {rec.current}</p>
                    </div>
                  ))
                ) : (
                  <pre className="whitespace-pre-wrap text-[10px] text-slate-300">{realScanData?.parsedText || "No text loaded."}</pre>
                )}
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl flex flex-col h-full overflow-hidden">
            <div className="p-3.5 border-b border-white/10 bg-white/5 flex justify-between items-center shrink-0">
              <span className="text-[10px] font-bold text-emerald-400 uppercase font-mono">Optimized Resume Output</span>
              <span className="text-[9px] font-mono text-slate-400">Projected ATS: {calculatedScore}%</span>
            </div>

            <div
              ref={optimizedScrollRef}
              onScroll={() => onScrollSync("optimized")}
              className="p-5 overflow-y-auto flex-1 font-mono text-[10.5px] text-slate-200 leading-relaxed space-y-4"
            >
              <div className="space-y-4">
                <div className="text-center space-y-1 border-b border-white/10 pb-3">
                  <h4 className="font-bold text-white uppercase">{uploadedFileName || "OPTIMIZED RESUME"}</h4>
                  <p className="text-[9px] text-slate-300">
                    Target Role: {targetRole} • Projected ATS: {calculatedScore}%
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="font-bold text-white block text-[9.5px]">RECRUITER EXECUTIVE SUMMARY</span>
                  <p
                    className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 p-2.5 rounded-xl cursor-help transition-colors hover:bg-emerald-500/20"
                    onClick={() => triggerToast("Summary reflects Gemini's structured analysis of your uploaded document.", "info")}
                  >
                    {realScanData?.recruiterExecutiveSummary ||
                      realScanData?.analysis?.summary ||
                      "No executive summary returned for this scan."}
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="font-bold text-white block text-[9.5px]">OPTIMIZED BULLET REWRITES</span>
                  <div className="space-y-1.5">
                    {roadmapRecommendations.length > 0 ? (
                      roadmapRecommendations.map((rec: any, idx: number) => (
                        <div key={rec.id || idx} className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 p-2 rounded-lg space-y-0.5">
                          <p className="text-[9px] text-emerald-200 font-bold">
                            {rec.issue} ({rec.atsGain})
                          </p>
                          <p>• {rec.suggested}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-slate-400 italic text-[9px]">No bullet rewrites suggested for this scan.</p>
                    )}
                  </div>
                </div>

                {realScanData?.optimizedResumeText && (
                  <div className="space-y-1 pt-2 border-t border-white/10">
                    <span className="font-bold text-white block text-[9.5px]">FULL AI-REWRITTEN TEXT PREVIEW</span>
                    <pre className="whitespace-pre-wrap text-[10px] text-slate-200 bg-black/30 p-3 rounded-xl border border-white/10">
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
        <div className="border-b border-white/10 pb-4">
          <h3 className="text-white text-base font-bold tracking-tight">AI Recruiter Assessment Matrix</h3>
          <p className="text-[11px] text-slate-300">Section-level scorecard and target role alignment measured from your scan.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 glass-card rounded-2xl space-y-4">
            <h4 className="text-xs font-bold text-slate-200 font-mono uppercase tracking-wider">Candidate Skills Scoring Matrix</h4>

            <div className="space-y-3 font-mono text-[11px]">
              {[
                { label: "Skills Coverage", score: sections.skills?.score ?? baseScore, bar: "bg-indigo-500" },
                { label: "Work Experience Depth", score: sections.experience?.score ?? baseScore, bar: "bg-indigo-500" },
                { label: "Projects & Architecture", score: sections.projects?.score ?? baseScore, bar: "bg-indigo-500" },
                { label: "Education Signals", score: sections.education?.score ?? baseScore, bar: "bg-amber-400" },
                { label: "ATS Formatting Structure", score: sections.formatting?.score ?? baseScore, bar: "bg-emerald-400" },
                { label: "Measured ATS Composite", score: calculatedScore, bar: "bg-emerald-400" }
              ].map((metric) => (
                <div key={metric.label} className="space-y-1.5">
                  <div className="flex justify-between text-slate-300 text-[10px]">
                    <span>{metric.label}</span>
                    <span className="text-white font-bold">{metric.score}%</span>
                  </div>
                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden border border-white/10">
                    <div className={`${metric.bar} h-full rounded-full`} style={{ width: `${metric.score}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 glass-card rounded-2xl space-y-4 font-sans text-xs">
            <h4 className="text-xs font-bold text-slate-200 font-mono uppercase tracking-wider">Strategic Recruiting Recommendation</h4>

            <div className="space-y-3 text-slate-300 leading-relaxed">
              <p>
                <strong>Experience Assessment:</strong>{" "}
                {sections.experience?.feedback || "Upload and scan a resume to receive section-by-section recruiter commentary."}
              </p>
              <p>
                <strong>Formatting & Projects Note:</strong>{" "}
                {sections.formatting?.feedback ||
                  sections.projects?.feedback ||
                  "Actionable formatting and project impact advice will appear after running an AI scan."}
              </p>
              <p className="bg-indigo-500/15 border border-indigo-500/25 p-3 rounded-xl text-indigo-200 text-[11px] font-mono leading-normal">
                <strong>Executive Summary Decision:</strong>{" "}
                {realScanData?.recruiterExecutiveSummary || realScanData?.analysis?.summary || "No scan summary available yet."}
              </p>
            </div>
          </div>

          <div className="p-5 glass-card rounded-2xl space-y-4 md:col-span-2">
            <div className="flex items-center gap-2 text-[#818cf8] border-b border-white/10 pb-2 justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4" />
                <h4 className="text-xs font-bold uppercase font-mono tracking-wider">Target Job Role Alignment Audit</h4>
              </div>
              <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">Target Role: {targetRole}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 font-sans text-xs">
              <div className="flex flex-col items-center justify-center p-4 glass-card rounded-xl space-y-2 text-center">
                <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block">Alignment Match</span>
                <span className="text-3xl font-extrabold text-white font-mono">
                  {realScanData?.roleAlignment?.targetRoleAlignmentScore ?? calculatedAtsMatch}%
                </span>
                <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden border border-white/10">
                  <div
                    className="bg-indigo-500 h-full rounded-full"
                    style={{ width: `${realScanData?.roleAlignment?.targetRoleAlignmentScore ?? calculatedAtsMatch}%` }}
                  />
                </div>
              </div>

              <div className="p-4 glass-card rounded-xl space-y-2">
                <div>
                  <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block">Detected Profile Role</span>
                  <span className="font-bold text-indigo-300 text-sm font-mono block mt-0.5">
                    {realScanData?.roleAlignment?.detectedCurrentRole || targetRole}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block">Desired Target Role</span>
                  <span className="font-bold text-emerald-400 text-sm font-mono block mt-0.5">{targetRole}</span>
                </div>
              </div>

              <div className="p-4 glass-card rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block">Alignment Critique</span>
                <p className="text-slate-300 leading-relaxed text-[11px]">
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
      <div className="border-b border-white/10 pb-4">
        <h3 className="text-white text-base font-bold tracking-tight">Enterprise Download Center</h3>
        <p className="text-[11px] text-slate-300">Export real scan audit reports, optimized text rewrites, and ATS-compliant templates.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { title: "Optimized Resume Text", format: "TXT", desc: "Plain-text linear layout containing your executive summary and applied rewrites." },
          { title: "Full ATS Audit Report", format: "JSON", desc: "Complete machine-readable ATS scores, section feedback, and skill gaps." },
          { title: "Recruiter Strategy Brief", format: "TXT", desc: "Formatted recruiter critique, role alignment, and action checklist." }
        ].map((dl) => (
          <div
            key={dl.title}
            className="p-4 glass-card hover:bg-white/[0.08] rounded-2xl flex flex-col justify-between space-y-3 transition-all duration-150"
          >
            <div className="space-y-1">
              <span className="text-[9.5px] font-mono text-indigo-300 bg-indigo-500/20 border border-indigo-500/30 px-2 py-0.5 rounded-lg font-bold w-max block">
                {dl.format}
              </span>
              <h4 className="text-xs font-bold text-white pt-1">{dl.title}</h4>
              <p className="text-[10px] text-slate-300 leading-normal font-sans">{dl.desc}</p>
            </div>

            <button
              onClick={() => handleDownloadReport(dl.title, dl.format)}
              className="w-full py-2 glass-card-hover text-slate-200 rounded-xl text-[10px] font-mono font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Download {dl.format}</span>
            </button>
          </div>
        ))}
      </div>

      <div className="pt-6 border-t border-white/10 space-y-6">
        <div>
          <div className="flex items-center gap-2 text-[#818cf8]">
            <Sparkles className="h-4 w-4" />
            <h4 className="text-sm font-bold uppercase font-mono tracking-wider text-indigo-300">ATS-Compliant Base Resume Templates</h4>
          </div>
          <p className="text-[11px] text-slate-300 mt-1">Copy or download single-column plain-text templates designed for linear ATS parsing.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-mono tracking-wider block font-bold">Available Job Frameworks</span>
              <div className="space-y-2">
                {RESUME_TEMPLATES.map((tmpl) => {
                  const isSelected = tmpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tmpl.id}
                      onClick={() => setSelectedTemplateId(tmpl.id)}
                      className={`w-full p-3.5 text-left rounded-2xl border transition-all flex flex-col gap-1 cursor-pointer ${
                        isSelected ? "bg-indigo-500/20 border-indigo-500 text-white shadow-lg" : "glass-card hover:bg-white/[0.08] text-slate-300"
                      }`}
                    >
                      <span className="text-xs font-bold font-mono">{tmpl.name}</span>
                      <span className="text-[10px] text-slate-300 font-sans leading-normal line-clamp-2">{tmpl.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 glass-card rounded-2xl space-y-3">
              <h5 className="text-[10px] text-[#818cf8] font-bold uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5" />
                Optimization Insights
              </h5>
              <ul className="space-y-2 font-sans text-[10.5px] text-slate-300 leading-normal">
                {activeTemplate.tips.map((tip, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-indigo-400 font-bold font-mono">0{idx + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 glass-panel rounded-3xl overflow-hidden flex flex-col h-[520px]">
            <div className="p-3.5 border-b border-white/10 bg-white/5 flex flex-col sm:flex-row justify-between sm:items-center gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="text-[10px] font-bold text-slate-200 uppercase font-mono">{activeTemplate.name}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopyTemplate(activeTemplate)}
                  className="px-3 py-1.5 glass-card-hover text-slate-200 rounded-xl text-[10px] font-mono font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTemplateId === selectedTemplateId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300 font-sans">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Raw Text</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => handleDownloadTemplateFile(activeTemplate)}
                  className="px-3 py-1.5 glass-btn-primary text-white rounded-xl text-[10px] font-mono font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Download Template (.txt)</span>
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1 font-mono text-[10.5px] text-slate-200 leading-relaxed bg-black/40 selection:bg-indigo-500/20 whitespace-pre-wrap">
              {activeTemplate.rawText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
