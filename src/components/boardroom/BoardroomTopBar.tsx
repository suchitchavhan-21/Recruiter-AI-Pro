import React from "react";
import { 
  Activity, 
  ShieldCheck, 
  Volume2, 
  VolumeX, 
  Sliders, 
  Pause, 
  Play, 
  LogOut, 
  Check, 
  Clock
} from "lucide-react";
import { Question } from "../../types";
import { NeuralBrandMark } from "../neural/NeuralPrimitives";

interface BoardroomTopBarProps {
  companyName: string;
  roleName: string;
  currentQuestionIndex: number;
  questions: Question[];
  duration: number;
  isPaused: boolean;
  onTogglePause: () => void;
  onOpenAudioSettings: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onOpenExitModal: () => void;
  formatTime: (sec: number) => string;
}

export function BoardroomTopBar({
  companyName,
  roleName,
  currentQuestionIndex,
  questions,
  duration,
  isPaused,
  onTogglePause,
  onOpenAudioSettings,
  voiceEnabled,
  onToggleVoice,
  onOpenExitModal,
  formatTime
}: BoardroomTopBarProps) {
  return (
    <header 
      id="boardroom-top-bar"
      className="liquid-glass-medium px-4 sm:px-5 py-3 rounded-xl flex flex-wrap items-center justify-between gap-3 relative z-30 overflow-hidden"
    >
      <div className="neural-pathway-accent-line" aria-hidden="true" />
      {/* Left: Branding & Role Target */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
            <NeuralBrandMark size={17} />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span
                className="text-sm font-semibold text-[var(--text-primary)] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Recruiter AI Pro
              </span>
              <span className="text-xs font-mono text-[var(--accent-gold)]">
                Studio
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] font-mono truncate max-w-[180px] sm:max-w-[260px]">
              {companyName ? `${companyName} · ` : ""}{roleName || "Senior Software Engineer"}
            </p>
          </div>
        </div>
      </div>

      {/* Center: Live Studio Status + Timer + Question Progression */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5 bg-[var(--bg-app)] px-3 py-1.5 rounded-lg border border-[var(--border-hairline)]">
          <span
            className={`w-2 h-2 rounded-full ${
              isPaused ? "bg-[var(--warning)]" : "bg-[var(--negative)] animate-live-pulse"
            }`}
          />
          <span className="text-xs font-medium text-[var(--text-primary)] font-mono">
            {isPaused ? "Paused" : "Live session"}
          </span>
          <div className="w-px h-3 bg-[var(--border-hairline)]" />
          <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--text-secondary)] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Question Step Progress Pills (Desktop) */}
        <div className="hidden lg:flex items-center gap-1.5 bg-[var(--bg-app)] px-3 py-1 rounded-lg border border-[var(--border-hairline)]">
          <span className="text-xs font-mono text-[var(--text-muted)] mr-1">Progress</span>
          {questions.map((_, idx) => {
            const isCompleted = currentQuestionIndex > idx;
            const isCurrent = currentQuestionIndex === idx;
            return (
              <div key={idx} className="flex items-center gap-1">
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center text-xs font-mono tabular-nums transition-colors ${
                    isCompleted
                      ? "bg-[var(--bg-card)] border border-[var(--positive)]/40 text-[var(--positive)]"
                      : isCurrent
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-muted)]"
                  }`}
                  title={`Question ${idx + 1}`}
                >
                  {isCompleted ? <Check className="w-3 h-3" strokeWidth={1.5} /> : idx + 1}
                </div>
                {idx < questions.length - 1 && (
                  <span className={`w-2 h-0.5 rounded-full ${isCompleted ? "bg-[var(--positive)]/50" : "bg-[var(--border-hairline)]"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Actions, Audio Settings, Pause & Exit */}
      <div className="flex items-center gap-2">
        {/* Connection status */}
        <div className="hidden md:flex items-center gap-1.5 bg-[var(--bg-app)] px-2.5 py-1 rounded-lg border border-[var(--border-hairline)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)]" strokeWidth={1.5} />
          <span className="text-xs font-mono text-[var(--text-secondary)]">1080p Secure</span>
        </div>

        {/* Audio Mute/Unmute */}
        <button
          id="btn-topbar-toggle-speech-synthesis"
          onClick={onToggleVoice}
          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
            voiceEnabled 
              ? "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]" 
              : "bg-[var(--bg-app)] text-[var(--negative)] border-[var(--negative)]/40"
          }`}
          title={voiceEnabled ? "Mute Recruiter Voice Synthesis" : "Unmute Recruiter Voice Synthesis"}
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4" strokeWidth={1.5} /> : <VolumeX className="w-4 h-4" strokeWidth={1.5} />}
        </button>

        {/* Audio Calibration Settings */}
        <button
          id="btn-topbar-audio-settings"
          onClick={onOpenAudioSettings}
          className="p-2 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] transition-colors cursor-pointer"
          title="Voice Synthesis & Audio Adjusters"
        >
          <Sliders className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {/* Pause/Resume Simulation */}
        <button
          id="btn-topbar-pause-simulation"
          onClick={onTogglePause}
          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
            isPaused 
              ? "bg-[var(--bg-app)] border-[var(--warning)]/40 text-[var(--warning)]" 
              : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]"
          }`}
          title={isPaused ? "Resume Simulation" : "Pause Simulation Timer"}
        >
          {isPaused ? <Play className="w-4 h-4" strokeWidth={1.5} /> : <Pause className="w-4 h-4" strokeWidth={1.5} />}
        </button>

        {/* Exit / Leave Boardroom */}
        <button
          id="btn-topbar-leave-interview"
          onClick={onOpenExitModal}
          className="px-3 py-1.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--negative)] border border-[var(--negative)]/40 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Leave or End Interview Simulation"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span className="hidden sm:inline">Leave Room</span>
        </button>
      </div>
    </header>
  );
}
