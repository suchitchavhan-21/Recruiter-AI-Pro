import React, { useState } from "react";
import { 
  Mic, 
  MicOff, 
  Wand2, 
  ArrowRight, 
  PenTool, 
  Trash2,
  AlertCircle
} from "lucide-react";
import { CandidateInputMode } from "./types";

interface CandidateDeskProps {
  answerText: string;
  onAnswerChange: (text: string) => void;
  isListening: boolean;
  onToggleListening: () => void;
  soundBars: number[];
  isGeneratingDraft: boolean;
  onGenerateDraft: () => void;
  onSubmitAnswer: (skip: boolean) => void;
  isLastQuestion: boolean;
  checkSituation: boolean;
  checkTask: boolean;
  checkAction: boolean;
  checkResult: boolean;
  currentQuestionIndex: number;
  liveVoiceStatus?: "idle" | "connecting" | "live" | "disconnected";
  onToggleLiveVoice?: () => void;
}

export function CandidateDesk({
  answerText,
  onAnswerChange,
  isListening,
  onToggleListening,
  soundBars,
  isGeneratingDraft,
  onGenerateDraft,
  onSubmitAnswer,
  isLastQuestion,
  checkSituation,
  checkTask,
  checkAction,
  checkResult,
  currentQuestionIndex,
  liveVoiceStatus = "idle",
  onToggleLiveVoice
}: CandidateDeskProps) {
  const [activeMode, setActiveMode] = useState<CandidateInputMode>("write");
  const [showEmptyWarning, setShowEmptyWarning] = useState(false);

  const wordCount = answerText.trim() === "" ? 0 : answerText.trim().split(/\s+/).filter(w => w.length > 0).length;
  const charCount = answerText.length;

  const handleMainSubmit = () => {
    if (wordCount === 0 && !showEmptyWarning) {
      setShowEmptyWarning(true);
      return;
    }
    setShowEmptyWarning(false);
    onSubmitAnswer(false);
  };

  return (
    <div 
      id="candidate-response-desk"
      className="bg-[var(--bg-card)] p-4 sm:p-5 rounded-xl border border-[var(--border-hairline)] space-y-4 text-left transition-colors"
    >
      {/* Desk Mode Switcher & Live Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        {/* Mode Toggles */}
        <div className="flex items-center gap-1 p-1 bg-[var(--bg-app)] rounded-lg border border-[var(--border-hairline)]">
          <button
            id="tab-desk-write-mode"
            type="button"
            onClick={() => setActiveMode("write")}
            className={`px-3 py-1.5 rounded-md text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === "write"
                ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <PenTool className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Write Response</span>
          </button>

          <button
            id="tab-desk-voice-mode"
            type="button"
            onClick={() => setActiveMode("mic")}
            className={`px-3 py-1.5 rounded-md text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === "mic"
                ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Mic className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Voice Stream</span>
          </button>
        </div>

        {/* Word Counter & STAR Quick Chips */}
        <div className="flex items-center gap-2">
          {/* STAR framework live detection tags */}
          <div className="flex items-center gap-1">
            <span 
              className={`text-xs font-mono px-1.5 py-0.5 rounded border transition-colors ${
                checkSituation 
                  ? "bg-[var(--bg-app)] text-[var(--positive)] border-[var(--positive)]/40" 
                  : "bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-hairline)]"
              }`}
              title="Situation / Context detected"
            >
              {checkSituation ? "✓ S" : "S"}
            </span>
            <span 
              className={`text-xs font-mono px-1.5 py-0.5 rounded border transition-colors ${
                checkTask 
                  ? "bg-[var(--bg-app)] text-[var(--positive)] border-[var(--positive)]/40" 
                  : "bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-hairline)]"
              }`}
              title="Task / Problem statement detected"
            >
              {checkTask ? "✓ T" : "T"}
            </span>
            <span 
              className={`text-xs font-mono px-1.5 py-0.5 rounded border transition-colors ${
                checkAction 
                  ? "bg-[var(--bg-app)] text-[var(--positive)] border-[var(--positive)]/40" 
                  : "bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-hairline)]"
              }`}
              title="Action / Individual contribution detected"
            >
              {checkAction ? "✓ A" : "A"}
            </span>
            <span 
              className={`text-xs font-mono px-1.5 py-0.5 rounded border transition-colors ${
                checkResult 
                  ? "bg-[var(--bg-app)] text-[var(--positive)] border-[var(--positive)]/40" 
                  : "bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-hairline)]"
              }`}
              title="Result / Quantitative metrics detected"
            >
              {checkResult ? "✓ R" : "R"}
            </span>
          </div>

          <div className="bg-[var(--bg-app)] px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-secondary)] tabular-nums">
            <span className="font-medium text-[var(--text-primary)]">{wordCount}</span> words · <span>{charCount}</span> chars
          </div>
        </div>
      </div>

      {/* Voice Mode Audio Visualizer Card */}
      {activeMode === "mic" && (
        <div className="bg-[var(--bg-app)] p-4 rounded-xl border border-[var(--border-hairline)] space-y-3 animate-fade-in">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                id="btn-desk-record-mic"
                type="button"
                onClick={onToggleListening}
                className={`p-3 rounded-xl transition-colors flex items-center justify-center cursor-pointer border ${
                  isListening
                    ? "bg-[var(--negative)] text-white border-transparent animate-live-pulse"
                    : "btn-primary"
                }`}
                title={isListening ? "Stop Voice Recording" : "Start Live Voice Answer"}
              >
                {isListening ? <MicOff className="w-4 h-4" strokeWidth={1.5} /> : <Mic className="w-4 h-4" strokeWidth={1.5} />}
              </button>
              <div>
                <h4 className="text-xs font-medium text-[var(--text-primary)]">
                  {isListening ? "Recording vocal answer stream..." : "Microphone Ready"}
                </h4>
                <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">
                  {isListening ? "Transcribing speech in real-time." : "Browser speech-to-text dictation (Chrome/Edge)."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onToggleLiveVoice && (
                <button
                  id="btn-desk-gemini-live"
                  type="button"
                  onClick={onToggleLiveVoice}
                  disabled={liveVoiceStatus === "connecting"}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                    liveVoiceStatus === "live"
                      ? "bg-[var(--positive)]/15 text-[var(--positive)] border-[var(--positive)]/40"
                      : "bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border-[var(--border-strong)]"
                  }`}
                >
                  {liveVoiceStatus === "connecting"
                    ? "Connecting Live..."
                    : liveVoiceStatus === "live"
                    ? "Stop Gemini Live"
                    : "Gemini Live Audio (Beta)"}
                </button>
              )}

              {/* Audio Equalizer */}
              <div className="flex items-end gap-1 h-7 w-24 px-2 bg-[var(--bg-card)] rounded-lg border border-[var(--border-hairline)] overflow-hidden">
              {soundBars.map((val, idx) => (
                <span 
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-75 ${isListening ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'}`}
                  style={{ height: `${isListening || liveVoiceStatus === "live" ? Math.max(15, val) : 20}%` }}
                />
              ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Text Editor Area */}
      <div className="space-y-1.5 relative">
        <textarea
          id="candidate-answer-textarea"
          rows={5}
          value={answerText}
          onChange={(e) => {
            onAnswerChange(e.target.value);
            if (showEmptyWarning) setShowEmptyWarning(false);
          }}
          placeholder="Speak aloud or draft your structured response here...
Use the STAR structure (Situation, Task, Action, Result) with engineering metrics and trade-offs."
          className="w-full surface-input rounded-xl p-3.5 pr-9 text-xs leading-relaxed transition-colors resize-none"
        />

        {/* Clear text quick icon */}
        {answerText.length > 0 && (
          <button
            type="button"
            onClick={() => onAnswerChange("")}
            className="absolute top-2.5 right-2.5 p-1 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--negative)] rounded-md border border-[var(--border-hairline)] transition-colors cursor-pointer"
            title="Clear Draft Text"
          >
            <Trash2 className="w-3 h-3" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Empty Warning Notification */}
      {showEmptyWarning && (
        <div className="p-3 bg-[var(--bg-app)] border border-[var(--warning)]/40 rounded-xl flex items-start gap-2.5 animate-slide-up text-[var(--warning)] text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <div className="space-y-1">
            <p className="font-medium text-[var(--text-primary)]">Your answer is currently empty</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Leaving questions blank may result in a "No Hire" rating. You can click <strong>"Auto-Draft AI Suggestion"</strong> to generate a blueprint, or click <strong>"Submit Anyway"</strong> to proceed.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onGenerateDraft}
                className="px-2.5 py-1 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-md text-xs font-mono cursor-pointer transition-colors"
              >
                Auto-Draft Expert Answer
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEmptyWarning(false);
                  onSubmitAnswer(true);
                }}
                className="px-2.5 py-1 bg-transparent hover:bg-[var(--bg-raised)] text-[var(--warning)] rounded-md text-xs font-mono underline cursor-pointer"
              >
                Submit Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Action Row */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
        {/* Auto-Draft Suggestion Button */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            id="btn-auto-draft-suggestion"
            type="button"
            onClick={onGenerateDraft}
            disabled={isGeneratingDraft}
            className="h-9 px-3.5 text-xs font-medium btn-secondary rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
            <span>{isGeneratingDraft ? "Generating AI Draft..." : "Auto-Draft AI Suggestion"}</span>
          </button>

          <button
            id="btn-skip-question"
            type="button"
            onClick={() => onSubmitAnswer(true)}
            className="px-2.5 py-2 text-xs font-mono text-[var(--text-muted)] hover:text-[var(--negative)] transition-colors cursor-pointer"
          >
            Skip Question
          </button>
        </div>

        {/* Primary Submit Button */}
        <button
          id="btn-submit-boardroom-answer"
          type="button"
          onClick={handleMainSubmit}
          className="w-full sm:w-auto h-9 px-5 rounded-lg text-xs font-medium btn-primary flex items-center justify-center gap-2 cursor-pointer group shrink-0"
        >
          <span>{isLastQuestion ? "Finish Interview & Evaluate" : "Submit Answer & Next Question"}</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
