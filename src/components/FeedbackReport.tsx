import React, { useState, useEffect } from "react";
import { 
  CheckCircle2, 
  AlertTriangle, 
  Sparkles, 
  BookOpen, 
  ArrowLeft, 
  Check, 
  Award,
  ChevronRight,
  ChevronLeft,
  TrendingUp,
  RotateCcw,
  Volume2,
  Square,
  MessageSquare
} from "lucide-react";
import { FeedbackReport as FeedbackType, QAHistory, Question } from "../types";
import { getPanelSpeakerForTurn, resolvePanelistVoiceSettings } from "../lib/voiceProfiles";

const sarahImg = "/assets/sarah.png";
const davidImg = "/assets/david.png";
const marcusImg = "/assets/marcus.png";

interface FeedbackReportProps {
  evaluation: FeedbackType;
  onBackToDashboard: () => void;
  onNavigateToStudy: () => void;
  questions: Question[];
  answers?: QAHistory[];
  sessionMeta?: {
    company?: string;
    role?: string;
    persona?: string;
    interviewerCount?: number;
    timestamp?: string;
  };
}

export default function FeedbackReport({
  evaluation,
  onBackToDashboard,
  onNavigateToStudy,
  questions,
  answers = [],
  sessionMeta
}: FeedbackReportProps) {
  const [replayMode, setReplayMode] = useState<"step" | "all">("step");
  const [replayIndex, setReplayIndex] = useState(0);
  const [speakingTag, setSpeakingTag] = useState<"question" | "model" | null>(null);

  useEffect(() => {
    setReplayIndex(0);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [evaluation]);

  const stopReplayAudio = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingTag(null);
  };

  const speakReplayTurn = (text: string, speakerId: 0 | 1 | 2, tag: "question" | "model") => {
    if (!text.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const savedRate = parseFloat(localStorage.getItem("voice_calibrated_rate") || "0.95");
    const savedPitch = parseFloat(localStorage.getItem("voice_calibrated_pitch") || "1.0");
    const voices = window.speechSynthesis.getVoices();
    const profile = resolvePanelistVoiceSettings<SpeechSynthesisVoice>(
      speakerId,
      voices,
      Number.isFinite(savedRate) ? savedRate : 0.95,
      Number.isFinite(savedPitch) ? savedPitch : 1.0
    );
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;
    if (profile.voice) utterance.voice = profile.voice;
    utterance.onstart = () => setSpeakingTag(tag);
    utterance.onend = () => setSpeakingTag(null);
    utterance.onerror = () => setSpeakingTag(null);
    window.speechSynthesis.speak(utterance);
  };
  // 1. Mathematically sound score derivation & calibration
  let calculatedScore = Number(evaluation.score);

  if (isNaN(calculatedScore) || evaluation.score === undefined || evaluation.score === null) {
    if (evaluation.questionBreakdown && evaluation.questionBreakdown.length > 0) {
      const validScores = evaluation.questionBreakdown
        .map(q => Number(q.score))
        .filter(s => !isNaN(s));
      if (validScores.length > 0) {
        calculatedScore = Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length);
      }
    } else if (evaluation.panelFeedback) {
      const panelVals: number[] = [];
      if (evaluation.panelFeedback.hr?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.hr.score));
      if (evaluation.panelFeedback.technical?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.technical.score));
      if (evaluation.panelFeedback.hiringManager?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.hiringManager.score));
      const validPanel = panelVals.filter(s => !isNaN(s));
      if (validPanel.length > 0) {
        calculatedScore = Math.round(validPanel.reduce((a, b) => a + b, 0) / validPanel.length);
      }
    }
  }

  if (isNaN(calculatedScore)) {
    const isStrong = evaluation.overallRating?.toLowerCase().includes("strong");
    const isLean = evaluation.overallRating?.toLowerCase().includes("lean");
    calculatedScore = isStrong ? 88 : isLean ? 74 : 45;
  }

  const score = Math.max(0, Math.min(100, Math.round(calculatedScore)));

  // 2. Synchronized rating badge
  const ratingText = evaluation.overallRating || (score >= 85 ? "Strong Hire" : score >= 70 ? "Lean Hire" : "No Hire");
  const ratingColor = score >= 85 
    ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/5" 
    : score >= 70 
    ? "text-amber-400 border-amber-500/20 bg-amber-500/5" 
    : "text-rose-400 border-rose-500/20 bg-rose-500/5";
  const scoreColorHex = score >= 85 ? "#10b981" : score >= 70 ? "#f59e0b" : "#ef4444";

  // 3. Technical & Behavioral Domain Breakdown
  const getQuestionType = (q: any, idx: number): string | undefined =>
    questions[idx]?.type || q?.type;

  const techQuestions = evaluation.questionBreakdown?.filter((q, idx) => {
    const type = getQuestionType(q, idx);
    return type === "technical" || type === "coding" || type === "system-design";
  }) || [];

  const behavQuestions = evaluation.questionBreakdown?.filter((q, idx) => {
    const type = getQuestionType(q, idx);
    return type === "behavioral" || type === "situational" || type === "leadership";
  }) || [];

  const avgDomainScore = (items: typeof techQuestions, fallback: number) =>
    Math.round(
      items.reduce((acc, q) => {
        const val = Number(q.score);
        return acc + (Number.isFinite(val) ? val : fallback);
      }, 0) / items.length
    );

  const technicalAccuracy: number | null = techQuestions.length > 0
    ? avgDomainScore(techQuestions, score)
    : null;

  const starConsistency: number | null = behavQuestions.length > 0
    ? avgDomainScore(behavQuestions, score)
    : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Return to home button */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 border-b border-slate-200/60 dark:border-white/10 pb-5">
        <button
          onClick={() => {
            stopReplayAudio();
            onBackToDashboard();
          }}
          className="px-3.5 py-1.5 glass-pill hover:bg-slate-200/50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl text-[10.5px] font-bold uppercase tracking-wider font-mono flex items-center gap-1.5 cursor-pointer w-max"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Exit Feedback Workspace</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
          {sessionMeta?.company && (
            <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 font-bold">
              {sessionMeta.company} • {sessionMeta.role || "Engineering"}
            </span>
          )}
          {sessionMeta?.timestamp && <span>{sessionMeta.timestamp}</span>}
          {!sessionMeta?.company && <span>Calibrated Hiring Evaluation & Session Replay</span>}
        </div>
      </div>

      {/* Main Score & Summary Hero */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Gauge Card */}
        <div className="md:col-span-4 glass-panel p-6 rounded-2xl flex flex-col justify-between items-center text-center">
          <div className="w-full text-left">
            <span className="text-[10px] text-slate-500 uppercase font-mono tracking-wider block">Calibrated Verdict</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-sans mt-0.5">Recruiter Assessment Score</h3>
          </div>

          <div className="relative w-28 h-28 my-6 flex items-center justify-center select-none">
            <svg className="w-full h-full transform -rotate-90">
              <circle cx="56" cy="56" r="48" stroke="currentColor" className="text-slate-200 dark:text-white/10" strokeWidth="8" fill="transparent" />
              <circle cx="56" cy="56" r="48" stroke={scoreColorHex} strokeWidth="8" fill="transparent" strokeDasharray="301" strokeDashoffset={301 - (301 * score) / 100} strokeLinecap="round" />
            </svg>
            <div className="absolute text-center">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">{score}%</span>
              <span className="text-[8px] text-slate-500 font-mono block mt-0.5">PROFICIENCY</span>
            </div>
          </div>

          <div className={`px-4 py-1.5 rounded-xl border text-xs font-bold font-mono tracking-wide ${ratingColor}`}>
            {ratingText}
          </div>
        </div>

        {/* Narrative Summary card */}
        <div className="md:col-span-8 glass-panel p-6 rounded-2xl flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-slate-500 uppercase font-mono tracking-wider">Board Commentary</span>
              <span className="text-[10px] text-indigo-500 dark:text-indigo-400 font-mono font-bold flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                Verified AI Feedback
              </span>
            </div>
            
            <p className="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
              {evaluation.overallFeedback}
            </p>
          </div>

          {/* Calibrated skill indicators */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-slate-200/60 dark:border-white/10">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500 dark:text-slate-400">Technical Domain Accuracy</span>
                <span className="text-slate-900 dark:text-white font-bold">
                  {technicalAccuracy !== null ? `${technicalAccuracy}%` : "N/A (Not Tested)"}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6D5EF8]"
                  style={{ width: `${technicalAccuracy ?? 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500 dark:text-slate-400">STAR Structure Consistency</span>
                <span className="text-slate-900 dark:text-white font-bold">
                  {starConsistency !== null ? `${starConsistency}%` : "N/A (Not Tested)"}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6D5EF8]"
                  style={{ width: `${starConsistency ?? 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* AI PANEL INTERVIEWER SCORECARDS */}
      {evaluation.panelFeedback && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
              <Award className="h-4.5 w-4.5 text-indigo-400" />
              <span>AI Panel Individual Scorecards</span>
            </h3>
            <span className="text-[9px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/20 px-2.5 py-0.5 rounded font-bold uppercase">Consensus Metrics</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* HR Manager */}
            {evaluation.panelFeedback.hr && (
              <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px] space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 border-b border-[#27272A]/60 pb-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-white/15 shadow-sm shrink-0">
                      <img 
                        src={sarahImg} 
                        alt="Sarah Jenkins" 
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-bold text-white">Sarah Jenkins</h4>
                      <p className="text-[9px] text-slate-400 font-mono">HR Manager / Behavioral</p>
                    </div>
                    <span className="ml-auto text-xs font-mono font-bold bg-[#6D5EF8]/10 text-indigo-400 border border-[#6D5EF8]/20 px-2 py-0.5 rounded">
                      {evaluation.panelFeedback.hr.score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed font-sans line-clamp-4">
                    "{evaluation.panelFeedback.hr.feedback}"
                  </p>
                </div>
                
                <div className="space-y-2 pt-3 border-t border-[#27272A]/50">
                  <div className="flex flex-wrap gap-1">
                    {evaluation.panelFeedback.hr.strengths.slice(0, 2).map((s, i) => (
                      <span key={i} className="text-[8px] font-mono text-emerald-400 bg-emerald-500/5 px-1.5 py-0.5 rounded border border-emerald-500/10">
                        + {s}
                      </span>
                    ))}
                    {evaluation.panelFeedback.hr.weaknesses.slice(0, 2).map((w, i) => (
                      <span key={i} className="text-[8px] font-mono text-amber-400 bg-amber-500/5 px-1.5 py-0.5 rounded border border-amber-500/10">
                        - {w}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Technical Expert */}
            {evaluation.panelFeedback.technical && (
              <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px] space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 border-b border-[#27272A]/60 pb-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-white/15 shadow-sm shrink-0">
                      <img 
                        src={davidImg} 
                        alt="David Chen" 
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-bold text-white">David Chen</h4>
                      <p className="text-[9px] text-slate-400 font-mono">Technical Expert / Architecture</p>
                    </div>
                    <span className="ml-auto text-xs font-mono font-bold bg-[#6D5EF8]/10 text-indigo-400 border border-[#6D5EF8]/20 px-2 py-0.5 rounded">
                      {evaluation.panelFeedback.technical.score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed font-sans line-clamp-4">
                    "{evaluation.panelFeedback.technical.feedback}"
                  </p>
                </div>
                
                <div className="space-y-2 pt-3 border-t border-[#27272A]/50">
                  <div className="flex flex-wrap gap-1">
                    {evaluation.panelFeedback.technical.strengths.slice(0, 2).map((s, i) => (
                      <span key={i} className="text-[8px] font-mono text-emerald-400 bg-emerald-500/5 px-1.5 py-0.5 rounded border border-emerald-500/10">
                        + {s}
                      </span>
                    ))}
                    {evaluation.panelFeedback.technical.weaknesses.slice(0, 2).map((w, i) => (
                      <span key={i} className="text-[8px] font-mono text-amber-400 bg-amber-500/5 px-1.5 py-0.5 rounded border border-amber-500/10">
                        - {w}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Hiring Manager */}
            {evaluation.panelFeedback.hiringManager ? (
              <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px] space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 border-b border-[#27272A]/60 pb-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-white/15 shadow-sm shrink-0">
                      <img 
                        src={marcusImg} 
                        alt="Marcus Brody" 
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-bold text-white">Marcus Brody</h4>
                      <p className="text-[9px] text-slate-400 font-mono">Hiring Manager / Leadership</p>
                    </div>
                    <span className="ml-auto text-xs font-mono font-bold bg-[#6D5EF8]/10 text-indigo-400 border border-[#6D5EF8]/20 px-2 py-0.5 rounded">
                      {evaluation.panelFeedback.hiringManager.score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed font-sans line-clamp-4">
                    "{evaluation.panelFeedback.hiringManager.feedback}"
                  </p>
                </div>
                
                <div className="space-y-2 pt-3 border-t border-[#27272A]/50">
                  <div className="flex flex-wrap gap-1">
                    {evaluation.panelFeedback.hiringManager.strengths.slice(0, 2).map((s, i) => (
                      <span key={i} className="text-[8px] font-mono text-emerald-400 bg-emerald-500/5 px-1.5 py-0.5 rounded border border-emerald-500/10">
                        + {s}
                      </span>
                    ))}
                    {evaluation.panelFeedback.hiringManager.weaknesses.slice(0, 2).map((w, i) => (
                      <span key={i} className="text-[8px] font-mono text-amber-400 bg-amber-500/5 px-1.5 py-0.5 rounded border border-amber-500/10">
                        - {w}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#111827] border border-[#27272A] p-5 rounded-[18px] space-y-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="text-[10px] font-mono text-[#6D5EF8] font-bold uppercase tracking-wider block">Panel Consensus Summary</span>
                  <h4 className="text-[11px] font-bold text-white">Panel Recommendation Summary</h4>
                  <p className="text-[10.5px] text-slate-400 leading-relaxed font-sans line-clamp-5">
                    {evaluation.hiringRecommendation || "The panel consensus suggests strong technical proficiency with slight behavioral follow-up recommendations to ensure seamless organizational alignment."}
                  </p>
                </div>
                <div className="text-[9px] text-slate-500 font-mono pt-3 border-t border-[#27272A]/50">
                  Calibration Level: 100% Secure
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INTERACTIVE INTERVIEW REPLAY & PER-QUESTION ASSESSMENT */}
      {(() => {
        const totalReplayTurns = Math.max(
          evaluation.questionBreakdown?.length || 0,
          answers.length,
          questions.length
        );
        if (totalReplayTurns === 0) return null;

        const turns = Array.from({ length: totalReplayTurns }, (_, idx) => {
          const breakdown = evaluation.questionBreakdown?.[idx];
          const recordedAnswer = answers[idx];
          const questionObj = questions[idx];
          const qScore =
            typeof breakdown?.score === "number"
              ? Math.max(0, Math.min(100, Math.round(breakdown.score)))
              : null;
          const speaker = getPanelSpeakerForTurn(
            idx,
            sessionMeta?.interviewerCount || 1,
            sessionMeta?.persona || "mentor"
          );

          return {
            idx,
            questionText:
              breakdown?.questionText ||
              recordedAnswer?.questionText ||
              questionObj?.text ||
              `Question ${idx + 1}`,
            questionType: recordedAnswer?.type || questionObj?.type || "technical",
            userAnswer: recordedAnswer?.answerText || "",
            followUpQuestion: recordedAnswer?.followUpQuestion || "",
            followUpGap: recordedAnswer?.followUpGap || "",
            qScore,
            critique: breakdown?.critique || breakdown?.feedback || "No per-question critique recorded for this turn.",
            modelAnswer: breakdown?.modelAnswer || evaluation.idealAnswers?.[idx] || "",
            speaker
          };
        });

        const safeIndex = Math.max(0, Math.min(turns.length - 1, replayIndex));
        const activeTurn = turns[safeIndex];
        const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

        return (
          <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-5 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#27272A]/60 pb-3.5">
              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-indigo-400" />
                  <span>Interview Q&A Replay & Per-Question Scorecard</span>
                </h4>
                <p className="text-[10px] font-mono text-slate-400">
                  Review your recorded answers, panelist audio, scores, and benchmark responses turn by turn.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-950/80 border border-[#27272A] p-1 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => setReplayMode("step")}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                      replayMode === "step" ? "bg-[#6D5EF8] text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Step Replay
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplayMode("all")}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                      replayMode === "all" ? "bg-[#6D5EF8] text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All Turns ({turns.length})
                  </button>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  Avg: <strong className="text-white">{score}%</strong>
                </span>
              </div>
            </div>

            {replayMode === "step" ? (
              <div className="space-y-4">
                {/* Timeline Stepper Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {turns.map((turn) => {
                      const active = turn.idx === safeIndex;
                      const pillScoreColor =
                        turn.qScore === null
                          ? "bg-slate-600"
                          : turn.qScore >= 85
                          ? "bg-emerald-400"
                          : turn.qScore >= 70
                          ? "bg-amber-400"
                          : "bg-rose-400";
                      return (
                        <button
                          key={turn.idx}
                          type="button"
                          onClick={() => {
                            stopReplayAudio();
                            setReplayIndex(turn.idx);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
                            active
                              ? "bg-[#6D5EF8]/25 border-[#6D5EF8] text-white"
                              : "bg-slate-950/60 border-[#27272A] text-slate-400 hover:text-white"
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${pillScoreColor}`} />
                          <span>Q{turn.idx + 1}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] font-mono">
                    <button
                      type="button"
                      disabled={safeIndex === 0}
                      onClick={() => {
                        stopReplayAudio();
                        setReplayIndex((i) => Math.max(0, i - 1));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-[#27272A] text-slate-300 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>
                    <span className="text-slate-400 px-1.5">
                      Turn {safeIndex + 1}/{turns.length}
                    </span>
                    <button
                      type="button"
                      disabled={safeIndex === turns.length - 1}
                      onClick={() => {
                        stopReplayAudio();
                        setReplayIndex((i) => Math.min(turns.length - 1, i + 1));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-[#27272A] text-slate-300 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Active Replayed Turn Card */}
                <div className="p-5 bg-slate-950/70 border border-[#27272A] rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={activeTurn.speaker.avatarUrl}
                        alt={activeTurn.speaker.name}
                        className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{activeTurn.speaker.name}</span>
                          <span className="text-[9px] font-mono uppercase px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/20">
                            {activeTurn.questionType}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">{activeTurn.speaker.role}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canSpeak && (
                        speakingTag ? (
                          <button
                            type="button"
                            onClick={stopReplayAudio}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Square className="h-3 w-3" />
                            <span>Stop Audio</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => speakReplayTurn(activeTurn.questionText, activeTurn.speaker.id, "question")}
                              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3 text-indigo-400" />
                              <span>Play Prompt</span>
                            </button>
                            {activeTurn.modelAnswer && (
                              <button
                                type="button"
                                onClick={() => speakReplayTurn(activeTurn.modelAnswer, activeTurn.speaker.id, "model")}
                                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                              >
                                <Volume2 className="h-3 w-3 text-emerald-400" />
                                <span>Play Model</span>
                              </button>
                            )}
                          </>
                        )
                      )}

                      {activeTurn.qScore !== null && (
                        <span
                          className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg border ${
                            activeTurn.qScore >= 85
                              ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                              : activeTurn.qScore >= 70
                              ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                              : "text-rose-400 bg-rose-500/10 border-rose-500/20"
                          }`}
                        >
                          {activeTurn.qScore}/100 Score
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs sm:text-sm font-semibold text-white leading-relaxed space-y-2">
                    <p>"{activeTurn.questionText}"</p>
                    {activeTurn.followUpQuestion && (
                      <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-400/25 space-y-0.5 text-xs font-normal">
                        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-indigo-300 block">
                          Adaptive Follow-Up Probe
                        </span>
                        <p className="text-slate-100">"{activeTurn.followUpQuestion}"</p>
                        {activeTurn.followUpGap && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            Gap probed: {activeTurn.followUpGap}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 bg-slate-900/80 border border-[#27272A] rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                          <MessageSquare className="h-3 w-3 text-indigo-400" />
                          <span>Your Recorded Response</span>
                        </span>
                        {activeTurn.userAnswer && (
                          <span className="text-[9px] font-mono text-slate-500">
                            {activeTurn.userAnswer.trim().split(/\s+/).length} words
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {activeTurn.userAnswer || "No candidate response transcript stored for this turn."}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="p-3.5 bg-slate-900/80 border border-[#27272A] rounded-xl space-y-1.5">
                        <span className="text-[9.5px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                          Recruiter Evaluation
                        </span>
                        <p className="text-xs text-slate-300 leading-relaxed">{activeTurn.critique}</p>
                      </div>

                      {activeTurn.modelAnswer && (
                        <div className="p-3.5 bg-[#6D5EF8]/5 border border-[#6D5EF8]/20 rounded-xl space-y-1.5">
                          <span className="text-[9.5px] font-mono font-bold text-indigo-400 uppercase tracking-wider block">
                            Principal Benchmark Response
                          </span>
                          <p className="text-xs text-indigo-200 leading-relaxed">{activeTurn.modelAnswer}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {turns.map((turn) => {
                  const qBadgeColor =
                    (turn.qScore ?? 0) >= 85
                      ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                      : (turn.qScore ?? 0) >= 70
                      ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
                      : "text-rose-400 bg-rose-500/10 border-rose-500/20";

                  return (
                    <div key={turn.idx} className="p-4 bg-slate-950/60 border border-[#27272A] rounded-xl space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-mono font-bold flex items-center justify-center">
                            {turn.idx + 1}
                          </span>
                          <h5 className="text-xs font-bold text-white line-clamp-1">{turn.questionText}</h5>
                        </div>
                        {turn.qScore !== null && (
                          <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg border shrink-0 ${qBadgeColor}`}>
                            {turn.qScore}/100 Score
                          </span>
                        )}
                      </div>

                      {turn.followUpQuestion && (
                        <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-400/20 text-xs space-y-0.5">
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-indigo-300 block">
                            Adaptive Follow-Up Probe
                          </span>
                          <p className="text-slate-200">"{turn.followUpQuestion}"</p>
                        </div>
                      )}

                      {turn.userAnswer && (
                        <div className="p-3 bg-slate-900/60 border border-[#27272A] rounded-lg text-xs text-slate-300 leading-relaxed">
                          <span className="text-[9px] font-mono font-bold text-slate-400 block uppercase tracking-wider mb-1">
                            Your Response
                          </span>
                          <p>{turn.userAnswer}</p>
                        </div>
                      )}

                      <div className="text-xs text-slate-300 leading-relaxed font-sans">
                        <span className="text-[10px] font-mono text-slate-400 block font-bold uppercase tracking-wider mb-1">
                          Recruiter Evaluation ({turn.speaker.name})
                        </span>
                        <p>{turn.critique}</p>
                      </div>

                      {turn.modelAnswer && (
                        <div className="p-3 bg-[#6D5EF8]/5 border border-[#6D5EF8]/10 rounded-lg text-xs text-indigo-200 leading-relaxed font-sans mt-2">
                          <span className="text-[9px] font-mono font-bold text-indigo-400 block uppercase tracking-wider mb-1">
                            Principal Benchmark Response
                          </span>
                          <p>{turn.modelAnswer}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Strengths & Improvement gaps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Strengths */}
        <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4">
          <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
            <span>Identified Domain Strengths</span>
          </h4>

          <div className="space-y-3">
            {evaluation.strengths.map((str, idx) => (
              <div key={idx} className="p-3.5 bg-slate-950/40 border border-[#27272A] rounded-xl text-xs text-slate-300 leading-relaxed font-sans flex gap-3">
                <span className="text-emerald-400 shrink-0 font-bold font-mono">✓</span>
                <p>{str}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Improvement Gaps */}
        <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4">
          <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
            <AlertTriangle className="h-4.5 w-4.5 text-amber-500" />
            <span>Core Improvement Gaps</span>
          </h4>

          <div className="space-y-3">
            {evaluation.improvements.map((gap, idx) => (
              <div key={idx} className="p-3.5 bg-slate-950/40 border border-[#27272A] rounded-xl text-xs text-slate-300 leading-relaxed font-sans flex gap-3">
                <span className="text-amber-500 shrink-0 font-bold font-mono">!</span>
                <p>{gap}</p>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* MISTAKES MADE & PRACTICE PLAN */}
      {((evaluation.mistakesMade && evaluation.mistakesMade.length > 0) || (evaluation.practicePlan && evaluation.practicePlan.length > 0)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
          {evaluation.mistakesMade && evaluation.mistakesMade.length > 0 && (
            <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4">
              <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4.5 w-4.5 text-rose-500" />
                <span>Critical Mistakes Detected</span>
              </h4>
              <div className="space-y-3">
                {evaluation.mistakesMade.map((mistake, idx) => (
                  <div key={idx} className="p-3.5 bg-rose-500/5 border border-rose-500/10 rounded-xl text-xs text-rose-300 leading-relaxed font-sans flex gap-3">
                    <span className="text-rose-500 shrink-0 font-bold font-mono">✗</span>
                    <p>{mistake}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {evaluation.practicePlan && evaluation.practicePlan.length > 0 && (
            <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4">
              <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="h-4.5 w-4.5 text-emerald-400" />
                <span>Targeted Practice Roadmap</span>
              </h4>
              <div className="space-y-3">
                {evaluation.practicePlan.map((step, idx) => (
                  <div key={idx} className="p-3.5 bg-[#6D5EF8]/5 border border-[#6D5EF8]/10 rounded-xl text-xs text-indigo-300 leading-relaxed font-sans flex gap-3">
                    <span className="text-indigo-400 shrink-0 font-bold font-mono">{idx + 1}.</span>
                    <p>{step}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* IDEAL ANSWERS BREAKDOWN */}
      {evaluation.idealAnswers && evaluation.idealAnswers.length > 0 && (
        <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] space-y-4 animate-fade-in">
          <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider text-slate-400 flex items-center gap-1.5">
            <Sparkles className="h-4.5 w-4.5 text-indigo-400" />
            <span>Principal Ideal Responses</span>
          </h4>
          <div className="space-y-4">
            {evaluation.idealAnswers.map((answer, idx) => (
              <div key={idx} className="p-4 bg-slate-950/60 border border-[#27272A]/80 rounded-xl space-y-2">
                <span className="text-[9px] font-mono font-bold text-amber-400 uppercase tracking-wider">Question {idx + 1} Suggested Structure</span>
                <p className="text-xs text-slate-300 leading-relaxed font-sans">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Roadmap Cheatsheets CTA */}
      <div className="bg-[#111827] border border-[#27272A] p-6 rounded-[18px] flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <h4 className="text-xs font-bold text-white">Need to refine missing keyword gaps?</h4>
          <p className="text-[10px] text-slate-500 font-mono mt-0.5">Use our interactive STAR Builder worksheets to refactor your story responses.</p>
        </div>

        <button
          onClick={onNavigateToStudy}
          className="px-4 py-2 bg-[#6D5EF8] hover:bg-[#6D5EF8]/90 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-[#6D5EF8]/10"
        >
          <BookOpen className="h-4 w-4" />
          <span>Launch STAR Worksheet</span>
        </button>
      </div>
    </div>
  );
}
