import React from "react";
import {
  Check,
  CheckCircle2,
  FileText,
  Maximize2,
  Printer,
  Search,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { buildMeasuredOverviewMetrics } from "./scannerData";

interface ScannerSummaryPanelsProps {
  realScanData: any;
  baseScore: number;
  calculatedScore: number;
  calculatedAtsMatch: number;
  appliedGrammarCount: number;
  appliedRoadmapCount: number;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  isFullscreen: boolean;
  setIsFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  originalScrollRef: React.RefObject<HTMLDivElement | null>;
  onScrollSync: () => void;
  uploadedFileName?: string;
}

export default function ScannerSummaryPanels({
  realScanData,
  baseScore,
  calculatedScore,
  calculatedAtsMatch,
  appliedGrammarCount,
  appliedRoadmapCount,
  zoom,
  setZoom,
  searchQuery,
  setSearchQuery,
  isFullscreen,
  setIsFullscreen,
  originalScrollRef,
  onScrollSync,
  uploadedFileName
}: ScannerSummaryPanelsProps) {
  const metrics = buildMeasuredOverviewMetrics(
    realScanData,
    baseScore,
    calculatedScore,
    calculatedAtsMatch,
    appliedGrammarCount,
    appliedRoadmapCount
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT PANEL: Original Resume Viewer */}
      <div className="lg:col-span-4 glass-panel rounded-3xl overflow-hidden flex flex-col h-[680px]">
        <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-[#818cf8] shrink-0" />
            <span className="text-xs font-bold text-white uppercase tracking-wider font-sans truncate">
              {uploadedFileName || "Original Resume"}
            </span>
          </div>
          <span className="text-[9.5px] font-mono text-slate-400 shrink-0">EXTRACTED TEXT</span>
        </div>

        <div className="p-2.5 border-b border-white/10 flex flex-wrap gap-1.5 items-center justify-between shrink-0 bg-white/[0.02]">
          <div className="flex gap-1">
            <button
              onClick={() => setZoom((prev) => Math.max(80, prev - 10))}
              className="p-1.5 glass-card-hover rounded-lg text-slate-300 hover:text-white cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-mono text-slate-300 px-2 py-1.5 glass-pill">
              {zoom}%
            </span>
            <button
              onClick={() => setZoom((prev) => Math.min(150, prev + 10))}
              className="p-1.5 glass-card-hover rounded-lg text-slate-300 hover:text-white cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
            <Search className="h-3 w-3 text-slate-400" />
            <input
              type="text"
              placeholder="Find text..."
              className="bg-transparent border-none text-[10px] font-mono text-slate-200 focus:outline-none w-20"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex gap-1">
            <button
              onClick={() => window.print()}
              className="p-1.5 glass-card-hover rounded-lg text-slate-300 hover:text-white cursor-pointer"
              title="Print View"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 glass-card-hover rounded-lg text-slate-300 hover:text-white cursor-pointer"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          ref={originalScrollRef}
          onScroll={onScrollSync}
          className="p-6 overflow-y-auto flex-1 font-mono text-[10.5px] text-slate-300 leading-relaxed space-y-4 select-text bg-[#09090B]/30"
          style={{ fontSize: `${(zoom / 100) * 10.5}px` }}
        >
          {realScanData?.parsedText ? (
            <pre className="whitespace-pre-wrap font-mono text-[10.5px] text-slate-300 leading-relaxed break-words">
              {realScanData.parsedText}
            </pre>
          ) : (
            <p className="text-slate-400 italic text-xs">
              Upload a PDF, DOCX, or TXT resume to inspect its extracted linear ATS text stream.
            </p>
          )}
        </div>

        <div className="p-3 bg-[#09090B]/60 border-t border-[#27272A] flex justify-between items-center text-[10px] font-mono text-slate-500 shrink-0">
          <span>Linear ATS Parser</span>
          <span>{realScanData?.parsedText ? `${realScanData.parsedText.length} chars` : "Idle"}</span>
        </div>
      </div>

      {/* CENTER PANEL: Score Circular & Metrics Breakdown */}
      <div className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-6 h-[680px] overflow-y-auto">
        <div className="flex flex-col items-center justify-center p-5 glass-card rounded-2xl text-center space-y-4">
          <span className="text-[9px] font-bold text-slate-400 uppercase font-mono tracking-widest">
            Aggregate ATS Match Quotient
          </span>

          <div className="relative w-36 h-36 flex items-center justify-center select-none">
            <svg className="w-full h-full transform -rotate-90">
              <circle cx="72" cy="72" r="64" stroke="rgba(255,255,255,0.08)" strokeWidth="9" fill="transparent" />
              <circle
                cx="72"
                cy="72"
                r="64"
                stroke={calculatedScore >= 85 ? "#10B981" : calculatedScore >= 70 ? "#6366f1" : "#F59E0B"}
                strokeWidth="9"
                fill="transparent"
                strokeDasharray="402.1"
                strokeDashoffset={402.1 - (402.1 * calculatedScore) / 100}
                strokeLinecap="round"
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute text-center">
              <span className="text-4xl font-extrabold text-white tracking-tight">{calculatedScore}</span>
              <span className="text-slate-400 font-bold block text-[10px] tracking-wider mt-0.5">/ 100</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap justify-center gap-1.5 items-center text-[9.5px] font-mono text-slate-300">
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-lg">
                {metrics.firstImpressionLabel}
              </span>
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-lg">
                Role Match {calculatedAtsMatch}%
              </span>
            </div>
            <p className="text-[10px] text-slate-300 leading-normal pt-1.5">
              {calculatedScore >= 85
                ? "Strong ATS score index. Structured layout and role keywords align well."
                : "Apply suggested keyword and quantified impact improvements to strengthen screening match."}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-[9.5px] font-bold text-slate-400 uppercase font-mono tracking-widest block">
            Parameter Evaluation Breakdown
          </h4>

          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            {[
              { label: "Formatting", value: metrics.formatting },
              { label: "Grammar", value: metrics.grammar },
              { label: "Keywords", value: metrics.keywords },
              { label: "Projects", value: metrics.projects },
              { label: "Skills", value: metrics.skills },
              { label: "Experience", value: metrics.experience },
              { label: "Education", value: metrics.education },
              { label: "Recruiter", value: metrics.recruiter }
            ].map((item) => (
              <div key={item.label} className="p-3 glass-card rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase">{item.label}</span>
                  <span className="text-slate-200 font-bold">{item.value}%</span>
                </div>
                <CheckCircle2 className={`h-4 w-4 ${item.value >= 80 ? "text-emerald-400" : "text-[#818cf8]"}`} />
              </div>
            ))}
          </div>

          <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-between text-[11px] font-mono">
            <div>
              <span className="text-[#818cf8] font-bold block text-[9px] uppercase tracking-wider">ATS Parsing Compliance</span>
              <span className="text-slate-300">Measured Formatting Index</span>
            </div>
            <span className="text-indigo-300 font-bold">{metrics.parsingCompliance}%</span>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: AI Recruiter Screen Review */}
      <div className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-6 h-[680px] overflow-y-auto">
        <div className="border-b border-white/10 pb-3.5">
          <span className="text-[9px] font-mono text-[#818cf8] uppercase tracking-widest block font-bold">
            Recruiter Intelligence Report
          </span>
          <h3 className="text-white text-sm font-bold tracking-tight">AI Recruiter Screen Review</h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[9px] font-mono text-slate-400 uppercase block">Role Alignment</span>
            <span className="text-white font-extrabold text-base tracking-tight">{metrics.interviewProbability}%</span>
          </div>
          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[9px] font-mono text-slate-400 uppercase block">ATS Readiness</span>
            <span className="text-white font-extrabold text-base tracking-tight">{metrics.recruiterConfidence}%</span>
          </div>
        </div>

        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-1">
          <span className="text-[9.5px] font-bold text-emerald-300 uppercase font-mono tracking-wide block">
            Executive Summary: {metrics.firstImpressionLabel}
          </span>
          <p className="text-[10px] text-slate-300 leading-normal font-sans">{metrics.summaryText}</p>
        </div>

        <div className="space-y-4 text-[11px] font-sans">
          <div className="space-y-2">
            <span className="text-[9px] font-mono text-slate-400 uppercase tracking-widest block">Primary Strengths</span>
            <div className="space-y-2 font-mono text-[10px] text-slate-300">
              {metrics.strengths.length > 0 ? (
                metrics.strengths.map((str, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{str}</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-400 italic">No specific section strengths returned.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[9px] font-mono text-slate-400 uppercase tracking-widest block">Identified Gaps</span>
            <div className="space-y-2 font-mono text-[10px] text-slate-300">
              {metrics.gaps.length > 0 ? (
                metrics.gaps.map((gap, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <X className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{gap}</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-400 italic">No major structural gaps flagged.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[9px] font-mono text-slate-400 uppercase tracking-widest block">Missing Tech Keywords</span>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {metrics.missingSkills.length > 0 ? (
                metrics.missingSkills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-0.5 bg-rose-500/20 border border-rose-500/30 text-rose-300 rounded text-[9px] font-mono"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <span className="text-[10px] font-mono text-emerald-300">No critical missing keywords reported.</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
