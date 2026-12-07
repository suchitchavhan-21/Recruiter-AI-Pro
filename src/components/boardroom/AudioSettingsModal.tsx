import React, { useState, useEffect, useRef } from "react";
import { X, Volume2, Sliders, Mic, MicOff } from "lucide-react";
import { useEscapeClose } from "../../hooks/useEscapeClose";

interface AudioSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  voicePitch: number;
  onVoicePitchChange: (val: number) => void;
  voiceRate: number;
  onVoiceRateChange: (val: number) => void;
  voiceVolume: number;
  onVoiceVolumeChange: (val: number) => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onTestVoice: () => void;
}

export function AudioSettingsModal({
  isOpen,
  onClose,
  voicePitch,
  onVoicePitchChange,
  voiceRate,
  onVoiceRateChange,
  voiceVolume,
  onVoiceVolumeChange,
  voiceEnabled,
  onToggleVoice,
  onTestVoice
}: AudioSettingsModalProps) {
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micCheckError, setMicCheckError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMicCheck = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicTesting(false);
    setMicLevel(0);
  };

  useEffect(() => {
    if (!isOpen) {
      stopMicCheck();
    }
    return () => {
      stopMicCheck();
    };
  }, [isOpen]);

  const handleToggleMicCheck = async () => {
    if (micTesting) {
      stopMicCheck();
      return;
    }
    setMicCheckError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicCheckError("Microphone hardware API is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const src = ctx.createMediaStreamSource(stream);
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / (data.length || 1);
          setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(sample);
        };
        sample();
      }
      setMicTesting(true);
    } catch {
      setMicCheckError("Microphone permission denied or no input device detected.");
      stopMicCheck();
    }
  };

  useEscapeClose(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div 
      id="modal-boardroom-audio-settings"
      className="fixed inset-0 z-50 bg-[#02050c]/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-settings-modal-title"
        className="w-full max-w-md liquid-glass-strong rounded-2xl p-6 space-y-5 text-left relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--accent-ink)]">
              <Sliders className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <h3
                id="audio-settings-modal-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Audio & Voice Synthesis Calibration
              </h3>
              <p className="text-xs text-[var(--text-muted)] font-mono">Recruiter TTS parameters</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close audio settings"
            onClick={onClose}
            className="p-1.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-4">
          {/* Master Voice Enable Switch */}
          <div className="flex items-center justify-between p-3 bg-[var(--bg-app)] rounded-lg border border-[var(--border-hairline)]">
            <div>
              <span className="text-xs font-medium text-[var(--text-primary)] block">Recruiter Speech Synthesis</span>
              <span className="text-xs text-[var(--text-muted)] font-mono">Enable Web Speech audio for panelists</span>
            </div>
            <button
              onClick={onToggleVoice}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer border ${
                voiceEnabled
                  ? "bg-[var(--accent)] text-white border-transparent"
                  : "bg-[var(--bg-card)] text-[var(--negative)] border-[var(--negative)]/40"
              }`}
            >
              {voiceEnabled ? "Enabled" : "Muted"}
            </button>
          </div>

          {/* Voice Pitch Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)] font-medium">Voice Pitch</span>
              <span className="font-mono text-[var(--accent-ink)] tabular-nums">{voicePitch.toFixed(1)}x</span>
            </div>
            <input 
              type="range" 
              min="0.5" 
              max="1.5" 
              step="0.1" 
              value={voicePitch} 
              onChange={(e) => onVoicePitchChange(parseFloat(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {/* Speech Rate Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)] font-medium">Speech Rate / Cadence</span>
              <span className="font-mono text-[var(--accent-ink)] tabular-nums">{voiceRate.toFixed(1)}x</span>
            </div>
            <input 
              type="range" 
              min="0.7" 
              max="1.4" 
              step="0.05" 
              value={voiceRate} 
              onChange={(e) => onVoiceRateChange(parseFloat(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {/* Volume Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)] font-medium">Output Volume</span>
              <span className="font-mono text-[var(--accent-ink)] tabular-nums">{Math.round(voiceVolume * 100)}%</span>
            </div>
            <input 
              type="range" 
              min="0.1" 
              max="1.0" 
              step="0.05" 
              value={voiceVolume} 
              onChange={(e) => onVoiceVolumeChange(parseFloat(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {/* Inline Microphone Check */}
          <div className="p-3 bg-[var(--bg-app)] rounded-lg border border-[var(--border-hairline)] space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[var(--text-primary)] block">Microphone Input Check</span>
                <span className="text-[11px] text-[var(--text-muted)] font-mono">Verify mic signal before voice sessions</span>
              </div>
              <button
                type="button"
                onClick={handleToggleMicCheck}
                className="px-2.5 py-1 rounded-md text-xs font-mono border border-[var(--border-strong)] bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                {micTesting ? <MicOff className="w-3 h-3 text-[var(--negative)]" /> : <Mic className="w-3 h-3 text-[var(--accent-ink)]" />}
                <span>{micTesting ? "Stop Mic" : "Check Mic"}</span>
              </button>
            </div>
            {micTesting && (
              <div className="h-2 w-full bg-[var(--bg-card)] rounded-full overflow-hidden border border-[var(--border-hairline)]">
                <div
                  className="h-full bg-[var(--positive)] transition-all duration-75"
                  style={{ width: `${Math.max(4, micLevel)}%` }}
                />
              </div>
            )}
            {micCheckError && (
              <p className="text-[11px] font-mono text-[var(--negative)]">{micCheckError}</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)]">
          <button
            onClick={onTestVoice}
            className="h-9 px-3.5 btn-secondary rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
            <span>Test Audio Prompt</span>
          </button>
          <button
            onClick={onClose}
            className="h-9 px-5 btn-primary rounded-lg text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
