import React, { useState } from "react";
import { Volume2, ChevronDown, ChevronUp, Target, MessageSquare } from "lucide-react";
import { Question } from "../../types";

export interface FollowUpProbeData {
  followUpQuestion: string;
  gapIdentified: string;
  panelistFocus: string;
}

interface QuestionGlassCardProps {
  question: Question;
  questionNumber: number;
  totalQuestions: number;
  speakerName: string;
  speakerRole: string;
  speakerImg: string;
  onReplayAudio: () => void;
  isSpeaking: boolean;
  followUpProbe?: FollowUpProbeData | null;
  isGeneratingFollowUp?: boolean;
  canRequestFollowUp?: boolean;
  onRequestFollowUp?: () => void;
}

export function QuestionGlassCard({
  question,
  questionNumber,
  totalQuestions,
  speakerName,
  speakerRole,
  speakerImg,
  onReplayAudio,
  isSpeaking,
  followUpProbe = null,
  isGeneratingFollowUp = false,
  canRequestFollowUp = false,
  onRequestFollowUp
}: QuestionGlassCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  return (
    <div 
      id="current-question-card"
      className="liquid-glass-medium p-4 sm:p-5 rounded-xl relative overflow-hidden transition-colors"
    >
      <div className="neural-pathway-accent-line" aria-hidden="true" />
      {/* Header bar: Speaker Attribution + Question Counter + Replay Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 border-b border-[var(--border-hairline)] pb-3">
        {/* Speaker Profile */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-app)] shrink-0">
            <img 
              src={speakerImg} 
              alt={speakerName} 
              className="w-full h-full object-cover" 
              referrerPolicy="no-referrer" 
            />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-primary)] leading-none">{speakerName}</span>
              {isSpeaking && (
                <span className="flex items-center gap-1.5 text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-app)] px-2 py-0.5 rounded border border-[var(--border-hairline)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-live-pulse" />
                  Speaking
                </span>
              )}
            </div>
            <span className="text-xs text-[var(--text-muted)] font-mono mt-1 block">{speakerRole}</span>
          </div>
        </div>

        {/* Question Counter & Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="bg-[var(--bg-app)] px-2.5 py-1 rounded-md border border-[var(--border-hairline)] flex items-center">
            <span className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
              Q{String(questionNumber).padStart(2, "0")} / {String(totalQuestions).padStart(2, "0")}
            </span>
          </div>

          {onRequestFollowUp && (
            <button
              id="btn-request-followup-probe"
              type="button"
              onClick={onRequestFollowUp}
              disabled={!canRequestFollowUp || isGeneratingFollowUp}
              className="h-7 px-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--accent-ink)] rounded-lg border border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 text-xs font-mono"
              title="Ask interviewer for a follow-up probe on your draft answer"
            >
              <MessageSquare className={`w-3.5 h-3.5 ${isGeneratingFollowUp ? "animate-spin" : ""}`} strokeWidth={1.5} />
              <span className="hidden sm:inline">{isGeneratingFollowUp ? "Probing..." : "Follow-Up"}</span>
            </button>
          )}

          <button
            id="btn-replay-question-prompt"
            onClick={onReplayAudio}
            className="h-7 px-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-mono"
            title="Replay Audio Prompt"
          >
            <Volume2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
            <span className="hidden sm:inline">Repeat</span>
          </button>

          <button
            id="btn-toggle-expand-question"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-7 w-7 shrink-0 flex items-center justify-center bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] transition-colors cursor-pointer"
            title={isExpanded ? "Collapse Question Card" : "Expand Question Card"}
            aria-label={isExpanded ? "Collapse Question Card" : "Expand Question Card"}
          >
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.5} /> : <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      {/* Main Question Text & Focus */}
      {isExpanded && (
        <div className="space-y-3 text-left animate-fade-in">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="w-4 h-4 text-[var(--accent-ink)] shrink-0 mt-0.5" strokeWidth={1.5} />
            <h3
              className="text-sm sm:text-base font-medium text-[var(--text-primary)] leading-relaxed tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              "{question.text}"
            </h3>
          </div>

          {question.expectedFocus && (
            <div className="flex items-center gap-2 pt-1">
              <div className="flex items-center gap-2 bg-[var(--bg-app)] px-3 py-1 rounded-lg border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-secondary)]">
                <Target className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
                <span className="text-[var(--text-muted)]">Focus:</span>
                <span className="text-[var(--text-primary)]">{question.expectedFocus}</span>
              </div>
            </div>
          )}

          {followUpProbe && (
            <div className="mt-2 p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--accent)]/40 space-y-1.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 text-xs font-mono text-[var(--accent-ink)]">
                <span className="font-medium">
                  Follow-up ({followUpProbe.panelistFocus})
                </span>
              </div>
              <p className="text-xs font-medium text-[var(--text-primary)] leading-relaxed">
                "{followUpProbe.followUpQuestion}"
              </p>
              {followUpProbe.gapIdentified && (
                <p className="text-xs font-mono text-[var(--text-muted)]">
                  Gap flagged: {followUpProbe.gapIdentified}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
