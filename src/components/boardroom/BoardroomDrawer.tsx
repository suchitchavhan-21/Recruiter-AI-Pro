import React from "react";
import { 
  X, 
  Send, 
  Cpu, 
  Award, 
  FileText, 
  Users, 
  Mic, 
  MicOff, 
  Trash2, 
  Copy, 
  ArrowRight
} from "lucide-react";
import { SidebarTab, Panelist, DynamicCoachFeedback } from "./types";
import { Question, SavedSTARStory } from "../../types";

interface BoardroomDrawerProps {
  sidebarType: SidebarTab;
  onClose: () => void;
  onSelectTab: (tab: SidebarTab) => void;
  currentQuestion: Question;
  currentQuestionIndex: number;
  totalQuestions: number;
  roleName: string;
  answerText: string;
  onAnswerChange: (text: string) => void;
  isListening: boolean;
  onToggleListening: () => void;
  soundBars: number[];
  checkSituation: boolean;
  checkTask: boolean;
  checkAction: boolean;
  checkResult: boolean;
  duration: number;
  scratchNotes: string;
  onScratchNotesChange: (val: string) => void;
  currentPanel: Panelist[];
  savedStarStories?: SavedSTARStory[];
  getDynamicCoachFeedback: (q: string, role: string) => DynamicCoachFeedback;
  formatTime: (sec: number) => string;
  onSubmitAnswer: (skip?: boolean) => void;
  isLastQuestion: boolean;
  liveVoiceStatus?: "idle" | "connecting" | "live" | "disconnected";
}

export function BoardroomDrawer({
  sidebarType,
  onClose,
  onSelectTab,
  currentQuestion,
  currentQuestionIndex,
  totalQuestions,
  roleName,
  answerText,
  onAnswerChange,
  isListening,
  onToggleListening,
  soundBars,
  checkSituation,
  checkTask,
  checkAction,
  checkResult,
  duration,
  scratchNotes,
  onScratchNotesChange,
  currentPanel,
  savedStarStories = [],
  getDynamicCoachFeedback,
  formatTime,
  onSubmitAnswer,
  isLastQuestion,
  liveVoiceStatus = "idle"
}: BoardroomDrawerProps) {
  if (!sidebarType) return null;

  return (
    <aside 
      id="boardroom-multitab-drawer"
      className="w-full lg:w-96 bg-[var(--bg-card)] rounded-xl p-4 sm:p-5 flex flex-col h-full border border-[var(--border-hairline)] animate-fade-in relative z-20"
    >
      {/* Header Tabs switcher */}
      <div className="flex items-center border-b border-[var(--border-hairline)] pb-3 gap-1 overflow-x-auto">
        <button
          id="drawer-tab-answer"
          type="button"
          onClick={() => onSelectTab("answer")}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            sidebarType === "answer"
              ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
              : "bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Send className="h-3 w-3" strokeWidth={1.5} />
          <span>Worksheet</span>
        </button>

        <button
          id="drawer-tab-coach"
          type="button"
          onClick={() => onSelectTab("coach")}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            sidebarType === "coach"
              ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
              : "bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Cpu className="h-3 w-3" strokeWidth={1.5} />
          <span>Checklist</span>
        </button>

        <button
          id="drawer-tab-scorecard"
          type="button"
          onClick={() => onSelectTab("scorecard")}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            sidebarType === "scorecard"
              ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
              : "bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Award className="h-3 w-3" strokeWidth={1.5} />
          <span>Scorecard</span>
        </button>

        <button
          id="drawer-tab-notepad"
          type="button"
          onClick={() => onSelectTab("notepad")}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            sidebarType === "notepad"
              ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
              : "bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <FileText className="h-3 w-3" strokeWidth={1.5} />
          <span>Notes</span>
        </button>

        <button
          id="drawer-tab-participants"
          type="button"
          onClick={() => onSelectTab("participants")}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            sidebarType === "participants"
              ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
              : "bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Users className="h-3 w-3" strokeWidth={1.5} />
          <span>Board</span>
        </button>

        <button
          id="btn-close-drawer"
          type="button"
          onClick={onClose}
          className="ml-auto p-1.5 hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg transition-colors cursor-pointer"
          title="Close Sidebar Drawer"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* TAB 1: WORKSHEET & SPEECH */}
      {sidebarType === "answer" && (
        <div className="space-y-4 flex-1 flex flex-col justify-between animate-fade-in overflow-y-auto max-h-[600px] pr-1 mt-3">
          <div className="space-y-3.5 text-left">
            <div className="flex justify-between items-center text-xs font-mono text-[var(--text-muted)]">
              <span>Verbal capture</span>
              <span className="text-[var(--accent-ink)]">Speech to text</span>
            </div>

            {/* Mic capture action */}
            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-3.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onToggleListening}
                className={`p-3 rounded-lg transition-colors flex items-center justify-center cursor-pointer shrink-0 border ${
                  isListening
                    ? "bg-[var(--negative)] text-white border-transparent animate-live-pulse"
                    : "btn-primary"
                }`}
                title={isListening ? "Stop voice recognition" : "Record Voice Answer"}
              >
                {isListening ? <MicOff className="h-4 w-4" strokeWidth={1.5} /> : <Mic className="h-4 w-4" strokeWidth={1.5} />}
              </button>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {isListening ? "Recording vocal stream" : "Mic Standby"}
                </h4>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">
                  {isListening ? "Processing live speech input..." : "Click mic to speak answer."}
                </p>
              </div>

              {/* Sound visualizer */}
              <div className="flex items-end gap-0.5 h-6 shrink-0 w-14 overflow-hidden">
                {soundBars.map((val, idx) => (
                  <span 
                    key={idx}
                    className={`w-0.5 rounded-full transition-all duration-75 ${isListening ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"}`}
                    style={{ height: `${val}%` }}
                  />
                ))}
              </div>
            </div>

            {/* Live STAR checklist */}
            <div className="p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-primary)]">Live Answer Diagnostics</span>
                <span className="text-[10px] font-mono text-[var(--text-muted)]">Auto-scans draft</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <div className={`p-1.5 rounded-lg border text-center transition-colors ${
                  checkSituation ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]" : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}>
                  <span className="text-xs font-mono font-medium block">{checkSituation ? "✓" : "S"}</span>
                  <span className="text-[10px] block mt-0.5 truncate">Situation</span>
                </div>
                <div className={`p-1.5 rounded-lg border text-center transition-colors ${
                  checkTask ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]" : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}>
                  <span className="text-xs font-mono font-medium block">{checkTask ? "✓" : "T"}</span>
                  <span className="text-[10px] block mt-0.5 truncate">Task</span>
                </div>
                <div className={`p-1.5 rounded-lg border text-center transition-colors ${
                  checkAction ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]" : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}>
                  <span className="text-xs font-mono font-medium block">{checkAction ? "✓" : "A"}</span>
                  <span className="text-[10px] block mt-0.5 truncate">Action</span>
                </div>
                <div className={`p-1.5 rounded-lg border text-center transition-colors ${
                  checkResult ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]" : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}>
                  <span className="text-xs font-mono font-medium block">{checkResult ? "✓" : "R"}</span>
                  <span className="text-[10px] block mt-0.5 truncate">Result</span>
                </div>
              </div>
            </div>

            {/* Evaluation Goal Tip */}
            <div className="p-3 bg-[var(--bg-app)] rounded-xl border border-[var(--border-hairline)] text-xs leading-relaxed text-[var(--text-secondary)]">
              <span className="text-[var(--accent-ink)] font-mono font-medium">Focus: </span>
              {currentQuestion.expectedFocus}
            </div>

            {savedStarStories.length > 0 && (
              <div className="p-3 bg-[var(--bg-app)] rounded-xl border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-primary)]">Saved STAR Stories</span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">{savedStarStories.length}</span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {savedStarStories.slice(0, 4).map((story) => (
                    <div
                      key={story.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {story.title || `${story.role} · ${story.company}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const snippet = `Situation: ${story.situation}\nTask: ${story.task}\nAction: ${story.action}\nResult: ${story.result}`;
                          onAnswerChange(answerText.trim() ? `${answerText.trimEnd()}\n\n${snippet}` : snippet);
                        }}
                        className="px-2 py-1 rounded text-[11px] font-mono btn-secondary cursor-pointer shrink-0"
                      >
                        Insert STAR
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)]">
            <button
              onClick={() => onSubmitAnswer(false)}
              className="w-full h-9 btn-primary rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{isLastQuestion ? "Finish Interview & Evaluate" : "Submit Answer"}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: ANSWER CHECKLIST & SPEECH PACING */}
      {sidebarType === "coach" && (() => {
        const coachFeedback = getDynamicCoachFeedback(currentQuestion.text, roleName);
        const wordCount = answerText.trim() === "" ? 0 : answerText.trim().split(/\s+/).length;
        const measuredWpm = wordCount === 0 || duration < 5 ? 0 : Math.round((wordCount / duration) * 60);
        const fillerMatches = answerText.match(/\b(um|uh|like|actually|basically|so)\b/gi) || [];
        const fillerCount = fillerMatches.length;

        const keywordsToInclude = coachFeedback.concepts.map((concept) => {
          const tokens = concept
            .toLowerCase()
            .split(/[\s/()-]+/)
            .filter((t) => t.length >= 3);
          const matched = tokens.some((tok) => answerText.toLowerCase().includes(tok));
          return { word: concept, matched };
        });

        return (
          <div className="space-y-4 flex-1 flex flex-col justify-between animate-fade-in overflow-y-auto max-h-[600px] pr-1 mt-3 text-left">
            <div className="space-y-3.5">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                <span className="text-xs font-mono text-[var(--text-primary)] font-medium">
                  Answer structure & pace
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-3">
                <div>
                  <span className="text-xs font-mono text-[var(--text-muted)] block mb-0.5">Word count</span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-base font-medium text-[var(--text-primary)] tabular-nums">{wordCount}</span>
                    <span className="text-xs text-[var(--text-muted)]">words</span>
                  </div>
                </div>
                <div>
                  <span className="text-xs font-mono text-[var(--text-muted)] block mb-0.5">Session pace</span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-base font-medium text-[var(--text-primary)] tabular-nums">
                      {measuredWpm === 0 ? "Standby" : `${measuredWpm} WPM`}
                    </span>
                    <span
                      className={`text-xs font-mono ${
                        measuredWpm === 0
                          ? "text-[var(--text-muted)]"
                          : measuredWpm < 100
                          ? "text-[var(--warning)]"
                          : measuredWpm <= 160
                          ? "text-[var(--positive)]"
                          : "text-[var(--warning)]"
                      }`}
                    >
                      {measuredWpm === 0 ? ">=5s" : measuredWpm < 100 ? "slow" : measuredWpm <= 160 ? "steady" : "fast"}
                    </span>
                  </div>
                </div>
                <div className="col-span-2 border-t border-[var(--border-hairline)] pt-2 mt-1">
                  <span className="text-xs font-mono text-[var(--text-muted)] block mb-0.5">Lexical filler count</span>
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        fillerCount > 3
                          ? "text-[var(--negative)]"
                          : fillerCount > 0
                          ? "text-[var(--warning)]"
                          : "text-[var(--positive)]"
                      }`}
                    >
                      {fillerCount} filler {fillerCount === 1 ? "word" : "words"} detected
                    </span>
                    {fillerCount > 3 && <span className="text-xs font-mono text-[var(--negative)]">Pause briefly</span>}
                  </div>
                </div>
              </div>

              {/* Calibration Hint */}
              <div className="p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl">
                <span className="text-xs font-mono text-[var(--accent-ink)] block mb-1">
                  Boardroom calibration hint
                </span>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  "{coachFeedback.focusHint}"
                </p>
              </div>

              {/* Recommended STAR Response Structure */}
              <div className="space-y-2">
                <span className="text-xs font-mono text-[var(--text-muted)] block">
                  Recommended STAR structure
                </span>

                <div className="space-y-2">
                  <div className="p-2.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[var(--accent-ink)]">Situation / Complexity</span>
                      <span className={`text-xs font-mono ${checkSituation ? "text-[var(--positive)]" : "text-[var(--text-muted)]"}`}>
                        {checkSituation ? "✓ Detected" : "Missing"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{coachFeedback.starSituation}</p>
                  </div>

                  <div className="p-2.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[var(--accent-ink)]">Action / Resolution</span>
                      <span className={`text-xs font-mono ${checkAction ? "text-[var(--positive)]" : "text-[var(--text-muted)]"}`}>
                        {checkAction ? "✓ Detected" : "Missing"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{coachFeedback.starAction}</p>
                  </div>
                </div>
              </div>

              {/* Target Vocabulary Checklist */}
              <div className="space-y-2">
                <span className="text-xs font-mono text-[var(--text-muted)] block">
                  Target concept vocabulary
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {keywordsToInclude.map((kw, idx) => (
                    <div 
                      key={idx} 
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors ${
                        kw.matched 
                          ? "bg-[var(--bg-app)] border-[var(--positive)]/40 text-[var(--positive)]" 
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span>{kw.matched ? "✓" : "•"}</span>
                      <span className="truncate">{kw.word}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <span className="text-xs text-[var(--text-muted)] font-mono leading-tight block text-center">
                Local transcript word count and STAR keyword coverage cues.
              </span>
            </div>
          </div>
        );
      })()}

      {/* TAB 3: SCORECARD */}
      {sidebarType === "scorecard" && (() => {
        const currentWords = answerText.trim().split(/\s+/).filter(w => w.length > 0).length;
        const hasTypedAnswer = currentWords >= 5;
        const completedCount = currentQuestionIndex;
        const progressPct = Math.round(((completedCount + (hasTypedAnswer ? 0.5 : 0)) / totalQuestions) * 100);
        
        const ProgressRing = ({ percent, label, color }: { percent: number; label: string; color: string }) => {
          const radius = 18;
          const circumference = 2 * Math.PI * radius;
          const strokeDashoffset = circumference - (percent / 100) * circumference;
          return (
            <div className="flex flex-col items-center justify-center bg-[var(--bg-app)] border border-[var(--border-hairline)] p-2.5 rounded-xl">
              <div className="relative flex items-center justify-center w-11 h-11">
                <svg className="w-11 h-11 transform -rotate-90">
                  <circle cx="22" cy="22" r={radius} className="stroke-white/10" strokeWidth="2.5" fill="transparent" />
                  <circle 
                    cx="22" 
                    cy="22" 
                    r={radius} 
                    stroke={color}
                    strokeWidth="2.5" 
                    fill="transparent" 
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    style={{ transition: "stroke-dashoffset 0.6s ease" }}
                  />
                </svg>
                <span className="absolute text-[10px] font-medium font-mono text-[var(--text-primary)] tabular-nums">{percent}%</span>
              </div>
              <span className="text-[10px] text-[var(--text-secondary)] text-center mt-1.5 leading-tight">{label}</span>
            </div>
          );
        };

        return (
          <div className="space-y-4 flex-1 flex flex-col justify-between animate-fade-in overflow-y-auto max-h-[600px] pr-1 mt-3 text-left">
            <div className="space-y-3.5">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--positive)]" />
                <span className="text-xs font-mono text-[var(--text-primary)] font-medium">
                  Simulation evaluation criteria
                </span>
              </div>

              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-3.5 flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-mono text-[var(--text-muted)] block">Simulation progress</span>
                  <h4 className="text-xl font-medium text-[var(--text-primary)] tabular-nums">
                    {progressPct}% <span className="text-xs text-[var(--accent-ink)] font-mono">In progress</span>
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {hasTypedAnswer
                      ? `Active response: ~${currentWords} words recorded`
                      : "Awaiting your written or spoken response"}
                  </p>
                </div>
              </div>

              {/* Evaluation Grid (Real Measured Transcript Telemetry) */}
              {(() => {
                const starChecksCount = [checkSituation, checkTask, checkAction, checkResult].filter(Boolean).length;
                const starPct = Math.round((starChecksCount / 4) * 100);
                const focusHitRatio = (() => {
                  const tokens = (currentQuestion.expectedFocus || "")
                    .toLowerCase()
                    .split(/[^a-z0-9]+/)
                    .filter((t) => t.length >= 4);
                  if (tokens.length === 0 || !hasTypedAnswer) return 0;
                  const lowerAns = answerText.toLowerCase();
                  const hits = tokens.filter((t) => lowerAns.includes(t)).length;
                  return Math.min(100, Math.round((hits / tokens.length) * 100));
                })();
                const pacingPct = Math.round(((currentQuestionIndex + 1) / Math.max(1, totalQuestions)) * 100);
                const deliveryModeLabel =
                  liveVoiceStatus === "live"
                    ? "Gemini Live"
                    : isListening
                      ? "Web Speech"
                      : "Typed Text";

                return (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <ProgressRing percent={hasTypedAnswer ? Math.min(100, Math.round(currentWords * 1.5)) : 0} label="Response Depth" color="var(--accent)" />
                      <ProgressRing percent={focusHitRatio} label="Rubric Focus" color="var(--accent-ink)" />
                      <ProgressRing percent={pacingPct} label="Pacing" color="var(--text-secondary)" />
                      <ProgressRing percent={starPct} label="STAR Signals" color="var(--positive)" />
                      <ProgressRing percent={currentWords > 0 ? Math.min(100, Math.round((currentWords / 90) * 100)) : 0} label="Completeness" color="var(--warning)" />
                      <ProgressRing percent={hasTypedAnswer ? Math.round((starPct + focusHitRatio) / 2) : 0} label="Overall Readiness" color="var(--positive)" />
                    </div>

                    {/* Parameters review */}
                    <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-3 space-y-2">
                      <span className="text-xs font-mono text-[var(--text-muted)] block">Session parameters</span>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <span className="text-[var(--text-secondary)]">Questions Completed</span>
                          <span className="font-mono text-[var(--text-primary)] tabular-nums">{currentQuestionIndex + 1} of {totalQuestions}</span>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <span className="text-[var(--text-secondary)]">Elapsed Time</span>
                          <span className="font-mono text-[var(--text-primary)] tabular-nums">{formatTime(duration)}</span>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <span className="text-[var(--text-secondary)]">Question Track</span>
                          <span className="text-[var(--accent-ink)] font-mono capitalize">{currentQuestion.type}</span>
                        </div>
                        <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                          <span className="text-[var(--text-secondary)]">Input Mode</span>
                          <span className="font-mono text-[var(--text-primary)]">{deliveryModeLabel}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--text-secondary)]">Target Role</span>
                          <span className="font-mono text-[var(--text-primary)] truncate max-w-[160px]">{roleName}</span>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* TAB 4: PRIVATE SCRATCHPAD */}
      {sidebarType === "notepad" && (
        <div className="space-y-4 flex-1 flex flex-col justify-between animate-fade-in mt-3 text-left">
          <div className="space-y-3 flex-1 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[var(--text-primary)] font-medium">
                Private Scratchpad
              </span>
              <span className="text-xs text-[var(--text-muted)] font-mono">Auto-saved</span>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Use this private text pad to outline STAR metrics, complexity notes, or schema ideas. It will not be graded.
            </p>

            <textarea
              rows={10}
              placeholder="Private scratchpad notes:
- STAR: Saturation peaked under load
- Resolution: Integrated Redis caching clusters"
              className="w-full flex-1 surface-input rounded-xl p-3 text-xs font-mono leading-relaxed resize-none min-h-[220px]"
              value={scratchNotes}
              onChange={(e) => onScratchNotesChange(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => {
                if (scratchNotes.trim()) {
                  onAnswerChange((answerText.trim() + "\n\n" + scratchNotes).trim());
                }
              }}
              className="h-9 px-3 btn-secondary rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              title="Append scratchpad contents to answer field"
            >
              <Copy className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <span>Add to Answer</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onScratchNotesChange("");
              }}
              className="h-9 px-3 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--negative)] border border-[var(--border-hairline)] rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              title="Clear scratchpad notes"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Clear</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: BOARD MEMBERS */}
      {sidebarType === "participants" && (
        <div className="space-y-4 flex-1 flex flex-col animate-fade-in overflow-y-auto max-h-[600px] pr-1 mt-3 text-left">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--positive)]" />
            <span className="text-xs font-mono text-[var(--text-primary)] font-medium">
              Panel interviewers ({currentPanel.length})
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            These interviewers are assessing your responses. Calibrate your answers to address their key priorities:
          </p>

          <div className="space-y-3">
            {currentPanel.map((recruiter) => (
              <div key={recruiter.id} className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-card)] shrink-0">
                    <img 
                      src={recruiter.avatarUrl} 
                      alt={recruiter.name} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <h5 className="text-xs font-medium text-[var(--text-primary)] leading-none">{recruiter.name}</h5>
                    <span className="text-xs text-[var(--text-muted)] font-mono mt-1 block">{recruiter.role}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-xs pt-0.5">
                  <div className="p-2 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg">
                    <span className="text-[10px] text-[var(--text-muted)] font-mono block">Focus area</span>
                    <span className="text-[var(--accent-ink)] font-mono">{recruiter.focus}</span>
                  </div>
                  <div className="p-2 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg">
                    <span className="text-[10px] text-[var(--text-muted)] font-mono block">Key check</span>
                    <span className="text-[var(--warning)] font-medium">
                      {recruiter.id === 0 ? "STAR clarity" : recruiter.id === 1 ? "Technical debt" : "Business impact"}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {recruiter.id === 0 && "Sarah values constructive conflict-resolution, strong team empathy, clear communication structure, and professional growth."}
                  {recruiter.id === 1 && "David evaluates system scalability, clean database design, microservice decouplings, and SLA risk mitigation."}
                  {recruiter.id === 2 && "Marcus weighs your operational performance under pressure, project triage capabilities, and executive maturity."}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
