import React from "react";
import { Layers, Settings, Sliders, Sparkles, User } from "lucide-react";

interface ScannerAuditTabsProps {
  activeTab: string;
  realScanData: any;
  targetRole: string;
  calculatedAtsMatch: number;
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
  calculatedAtsMatch,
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-white text-base font-bold tracking-tight">AI Optimization Roadmap</h3>
            <p className="text-[11px] text-slate-300">
              Step-by-step improvements generated from your uploaded document to raise ATS screening pass rates.
            </p>
          </div>

          <button
            onClick={handleOptimizeAll}
            className="px-4 py-2 glass-btn-primary text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>Optimize Entire Resume</span>
          </button>
        </div>

        {roadmapRecommendations.length === 0 ? (
          <p className="text-xs text-slate-400 font-mono">No optimization rewrites returned for this resume scan.</p>
        ) : (
          <div className="space-y-5">
            {roadmapRecommendations.map((r) => {
              const isApplied = appliedRoadmap.includes(r.id);
              return (
                <div
                  key={r.id}
                  className={`p-5 rounded-2xl transition-all duration-300 space-y-4 ${
                    isApplied
                      ? "bg-emerald-500/10 border border-emerald-500/30 shadow-lg"
                      : "glass-card hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[8.5px] font-bold uppercase font-mono px-2 py-0.5 rounded-lg border ${
                            r.priority === "High Priority"
                              ? "bg-rose-500/20 border-rose-500/30 text-rose-300"
                              : r.priority === "Medium Priority"
                              ? "bg-amber-500/20 border-amber-500/30 text-amber-300"
                              : "bg-indigo-500/20 border-indigo-500/30 text-indigo-300"
                          }`}
                        >
                          {r.priority}
                        </span>
                        <span className="text-[9.5px] font-mono text-indigo-300 bg-indigo-500/20 border border-indigo-500/30 px-2 py-0.5 rounded-lg font-bold">
                          ATS GAIN: {r.atsGain}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-1">{r.issue}</h4>
                      <p className="text-[11px] text-slate-300 leading-relaxed font-sans">{r.explanation}</p>
                    </div>

                    <button
                      onClick={() => toggleRoadmapFix(r.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-[10px] font-mono font-bold transition-all shrink-0 cursor-pointer ${
                        isApplied ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20" : "glass-card-hover text-slate-200"
                      }`}
                    >
                      {isApplied ? "✓ Change Applied" : "Apply Improvement"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[10.5px] font-mono leading-relaxed">
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3.5 space-y-1.5">
                      <span className="text-[8.5px] text-rose-400 font-bold uppercase tracking-wider block">ORIGINAL TEXT</span>
                      <p className="text-slate-300 italic">"{r.current}"</p>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 space-y-1.5">
                      <span className="text-[8.5px] text-emerald-400 font-bold uppercase tracking-wider block">RECOMMENDED REWRITE</span>
                      <p className="text-slate-100">"{r.suggested}"</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row justify-between text-[10px] font-mono text-slate-400 gap-2">
                    <span>
                      <strong>Recruiter Impact:</strong> {r.recruiterBenefit}
                    </span>
                    <span className="text-[#818cf8] font-bold">Target: {targetRole}</span>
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
    const parsedLower = (realScanData?.parsedText || "").toLowerCase();
    const formattingSection = realScanData?.analysis?.sections?.formatting;

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-white/10 pb-4">
          <h3 className="text-white text-base font-bold tracking-tight">ATS Parameter Matrix Scan</h3>
          <p className="text-[11px] text-slate-300">
            Verifying extracted contact fields, resume section headers, and structural parsing signals.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 glass-card rounded-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#818cf8] border-b border-white/10 pb-2">
              <User className="h-4 w-4" />
              <h4 className="text-xs font-bold uppercase font-mono tracking-wider">Contact Details</h4>
            </div>
            <div className="space-y-2.5 text-[11px] font-mono">
              {[
                { label: "Non-Empty Document", status: realScanData?.parsedText?.trim() ? "found" : "missing" },
                { label: "Valid Email Address", status: realScanData?.parsedText?.includes("@") ? "found" : "missing" },
                { label: "Mobile Telephone", status: /\+?\d[\d-\s()]{7,}\d/.test(realScanData?.parsedText || "") ? "found" : "missing" },
                { label: "LinkedIn Profile URL", status: parsedLower.includes("linkedin") ? "found" : "missing" },
                { label: "GitHub Code Portfolio", status: parsedLower.includes("github") ? "found" : "missing" },
                { label: "Online Portfolio / Web", status: parsedLower.includes("http") || parsedLower.includes("portfolio") ? "found" : "missing" }
              ].map((item) => (
                <div key={item.label} className="flex justify-between items-center">
                  <span className="text-slate-300">{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[8.5px] font-bold uppercase font-mono border ${
                      item.status === "found"
                        ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-300"
                        : "bg-amber-500/20 border-amber-500/30 text-amber-300"
                    }`}
                  >
                    {item.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 glass-card rounded-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#818cf8] border-b border-white/10 pb-2">
              <Layers className="h-4 w-4" />
              <h4 className="text-xs font-bold uppercase font-mono tracking-wider">Core Section Parsing</h4>
            </div>
            <div className="space-y-2.5 text-[11px] font-mono">
              {[
                { label: "Professional Summary", status: parsedLower.includes("summary") || parsedLower.includes("objective") ? "verified" : "missing" },
                { label: "Core Skills Grid", status: parsedLower.includes("skills") || parsedLower.includes("technologies") ? "verified" : "missing" },
                { label: "Work Experience", status: parsedLower.includes("experience") || parsedLower.includes("employment") ? "verified" : "missing" },
                { label: "Engineering Projects", status: parsedLower.includes("projects") ? "verified" : "missing" },
                { label: "Education Credentials", status: parsedLower.includes("education") || parsedLower.includes("degree") ? "verified" : "missing" },
                { label: "Certifications", status: parsedLower.includes("certificat") ? "verified" : "missing" }
              ].map((item) => (
                <div key={item.label} className="flex justify-between items-center">
                  <span className="text-slate-300">{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[8.5px] font-bold uppercase font-mono border ${
                      item.status === "verified" ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-300" : "glass-pill text-slate-400"
                    }`}
                  >
                    {item.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 glass-card rounded-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#818cf8] border-b border-white/10 pb-2">
              <Settings className="h-4 w-4" />
              <h4 className="text-xs font-bold uppercase font-mono tracking-wider">Formatting Signal</h4>
            </div>
            <div className="space-y-3 text-xs text-slate-300">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span>Section Formatting Score</span>
                <span className="font-bold text-white">{formattingSection?.score ?? realScanData?.atsScore ?? 0}%</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-300">
                {formattingSection?.feedback ||
                  "Linear single-column extraction completed. Avoid multi-column tables and canvas text overlays for optimal parser ordering."}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 glass-card rounded-2xl space-y-4">
          <div className="flex items-center gap-2 text-[#818cf8] border-b border-white/10 pb-3">
            <Sliders className="h-4 w-4" />
            <h4 className="text-sm font-bold uppercase font-mono tracking-wider">Section-by-Section Feedback</h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              { name: "Experience", data: realScanData?.analysis?.sections?.experience },
              { name: "Projects", data: realScanData?.analysis?.sections?.projects },
              { name: "Education", data: realScanData?.analysis?.sections?.education }
            ].map((sec) => (
              <div key={sec.name} className="p-4 bg-[#09090B]/30 border border-[#27272A]/40 rounded-xl space-y-1.5">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="font-bold text-slate-200">{sec.name}</span>
                  <span className="text-indigo-300 font-bold">{sec.data?.score ?? 0}%</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">{sec.data?.feedback || "No feedback returned for this section."}</p>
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
        <div className="border-b border-white/10 pb-4">
          <h3 className="text-white text-base font-bold tracking-tight">Interactive Grammar Analysis</h3>
          <p className="text-[11px] text-slate-300">
            Review syntax corrections detected in your resume text and apply improvements.
          </p>
        </div>

        {grammarIssues.length === 0 ? (
          <div className="p-6 glass-card rounded-2xl text-xs text-slate-300 font-mono">
            No separate grammar corrections were flagged for this scan. Inspect the AI Optimization Roadmap for bullet rewrites.
          </div>
        ) : (
          <div className="space-y-4">
            {grammarIssues.map((issue) => {
              const isApplied = appliedGrammar.includes(issue.id);
              return (
                <div
                  key={issue.id}
                  className={`p-5 rounded-2xl transition-all duration-300 space-y-3.5 ${
                    isApplied ? "bg-emerald-500/10 border border-emerald-500/30" : "glass-card hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-1">
                      <span className="text-[8.5px] font-mono text-indigo-300 bg-indigo-500/20 border border-indigo-500/30 px-2 py-0.5 rounded-lg uppercase block w-max">
                        Grammar & Parallel Syntax
                      </span>
                      <p className="text-[11.5px] text-slate-200 mt-1.5 leading-relaxed font-sans font-medium">
                        <strong>Issue Critique:</strong> {issue.reason}
                      </p>
                    </div>

                    <button
                      onClick={() => toggleGrammarFix(issue.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-[10px] font-mono font-bold transition-all shrink-0 cursor-pointer ${
                        isApplied ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20" : "glass-card-hover text-slate-200"
                      }`}
                    >
                      {isApplied ? "✓ Applied" : "Accept Grammar Fix"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10.5px] font-mono">
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 space-y-1">
                      <span className="text-[8.5px] text-rose-400 font-bold block">CURRENT SENTENCE</span>
                      <p className="text-slate-300 italic">"{issue.current}"</p>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 space-y-1">
                      <span className="text-[8.5px] text-emerald-400 font-bold block">CORRECTED SENTENCE</span>
                      <p className="text-slate-100">"{issue.suggested}"</p>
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
    const coveragePct = totalKeywords > 0 ? Math.round((presentSkills.length / totalKeywords) * 100) : calculatedAtsMatch;

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-white/10 pb-4">
          <h3 className="text-white text-base font-bold tracking-tight">Skills Grouping & Keyword Matching</h3>
          <p className="text-[11px] text-slate-300">Comparing detected resume skills against "{targetRole}" requirements.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 glass-card rounded-2xl space-y-4">
            <h4 className="text-xs font-bold text-slate-200 font-mono uppercase tracking-wider">Keyword Matching Density</h4>

            <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-4">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="56" cy="56" r="48" stroke="rgba(255,255,255,0.08)" strokeWidth="8" fill="transparent" />
                  <circle
                    cx="56"
                    cy="56"
                    r="48"
                    stroke="#6366f1"
                    strokeWidth="8"
                    fill="transparent"
                    strokeDasharray="301.6"
                    strokeDashoffset={301.6 - (301.6 * calculatedAtsMatch) / 100}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-xl font-bold text-white">{calculatedAtsMatch}%</span>
                  <span className="text-[8px] text-slate-400 font-mono block">MATCH %</span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3 text-[10.5px] font-mono">
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Detected Skills</span>
                    <span>
                      {presentSkills.length} Found / {totalKeywords || presentSkills.length} Total
                    </span>
                  </div>
                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden border border-white/10">
                    <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${coveragePct}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Missing Keywords</span>
                    <span>{missingSkills.length} Identified</span>
                  </div>
                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden border border-white/10">
                    <div
                      className="bg-amber-400 h-full rounded-full"
                      style={{ width: `${totalKeywords > 0 ? Math.round((missingSkills.length / totalKeywords) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2">
              <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-widest block">Detected Skill Tags</h4>
              <div className="p-3.5 glass-card rounded-xl flex flex-wrap gap-2 justify-center leading-relaxed">
                {totalKeywords > 0 ? (
                  [
                    ...presentSkills.map((s) => ({ text: s, weight: "text-sm text-indigo-300 font-bold" })),
                    ...missingSkills.map((s) => ({ text: s, weight: "text-xs text-slate-400 italic" }))
                  ].map((word) => (
                    <span key={word.text} className={`px-2 py-0.5 rounded-lg glass-pill ${word.weight}`}>
                      {word.text}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400 font-mono">No technical tags extracted yet.</span>
                )}
              </div>
            </div>
          </div>

          <div className="p-6 glass-card rounded-2xl space-y-6">
            <div className="border-b border-white/10 pb-3">
              <h4 className="text-sm font-bold uppercase font-mono tracking-wider text-[#818cf8]">Required vs Missing Role Skills</h4>
              <p className="text-[11px] text-slate-300 mt-1">Target role benchmark: {targetRole}</p>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-[9px] text-emerald-400 uppercase tracking-widest block font-bold font-mono">Present in Resume</span>
                <div className="flex flex-wrap gap-1.5">
                  {presentSkills.length > 0 ? (
                    presentSkills.map((skill, idx) => (
                      <span key={idx} className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10.5px]">
                        ✓ {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 font-mono">None matched yet.</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[9px] text-rose-400 uppercase tracking-widest block font-bold font-mono">Missing / Recommended Additions</span>
                <div className="flex flex-wrap gap-1.5">
                  {missingSkills.length > 0 ? (
                    missingSkills.map((skill, idx) => (
                      <span key={idx} className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10.5px]">
                        ⚠ {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-emerald-300 font-mono">All core skills detected!</span>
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
      <div className="border-b border-white/10 pb-4">
        <h3 className="text-white text-base font-bold tracking-tight">Experience & Project Bullet Point Rewriter</h3>
        <p className="text-[11px] text-slate-300">
          Review quantified bullet rewrites derived directly from your scanned resume suggestions.
        </p>
      </div>

      {roadmapRecommendations.length === 0 ? (
        <p className="text-xs text-slate-400 font-mono">No experience or project rewrites returned for this scan.</p>
      ) : (
        <div className="space-y-4">
          {roadmapRecommendations.map((item, index) => (
            <div key={item.id || index} className="p-5 glass-card rounded-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-white/10 pb-2">
                <h4 className="text-xs font-bold text-[#818cf8] font-mono uppercase">{item.issue}</h4>
                <span className="text-[9px] font-mono text-emerald-300 bg-emerald-500/20 px-2 py-0.5 border border-emerald-500/30 rounded-lg">
                  {item.atsGain}
                </span>
              </div>

              <p className="text-xs text-slate-300">{item.explanation}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[10.5px] font-mono">
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3.5 space-y-1">
                  <span className="text-[8.5px] text-rose-400 font-bold block">ORIGINAL BULLET</span>
                  <p className="text-slate-300">"{item.current}"</p>
                </div>
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 space-y-1">
                  <span className="text-[8.5px] text-emerald-400 font-bold block">OPTIMIZED REWRITE</span>
                  <p className="text-slate-100">"{item.suggested}"</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
