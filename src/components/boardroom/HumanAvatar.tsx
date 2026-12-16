import React, { useState, useEffect, useRef } from "react";
import { MicOff, Loader2 } from "lucide-react";
import { FacialExpression } from "./types";

interface HumanAvatarProps {
  id: number;
  name: string;
  role: string;
  focus: string;
  isActive: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  accentColor?: string;
  activeSpeakerIdx?: number;
  candidateIsSpeaking?: boolean;
  interviewerCount?: number;
  outputAudioLevel?: number;
}

export function HumanAvatar({ 
  id, 
  name, 
  role, 
  focus, 
  isActive, 
  isSpeaking, 
  isThinking, 
  activeSpeakerIdx = 0,
  candidateIsSpeaking = false,
  interviewerCount = 1,
  outputAudioLevel = 0
}: HumanAvatarProps) {
  const [breath, setBreath] = useState(0);
  const [mouthMumble, setMouthMumble] = useState(0);
  const [expression, setExpression] = useState<FacialExpression>('neutral');
  
  // Gestures
  const [nodOffset, setNodOffset] = useState({ x: 0, y: 0, r: 0 });
  const frameRef = useRef<number | null>(null);

  // 60FPS animation loop for breathing and lip sync
  useEffect(() => {
    const animate = (time: number) => {
      const breathVal = Math.sin(time * 0.0018) * 1.6;
      setBreath(breathVal);

      if (isSpeaking) {
        if (outputAudioLevel > 0.01) {
          setMouthMumble(Math.min(12, Math.max(2, outputAudioLevel * 22)));
        } else {
          // SpeechSynthesis has no audio buffer access; keep subtle speech envelope while uttering
          const soundPulse = Math.abs(Math.sin(time * 0.015) * 6 + Math.cos(time * 0.008) * 3);
          setMouthMumble(soundPulse);
        }
      } else {
        setMouthMumble(0);
      }

      if (isActive) {
        setNodOffset({ x: 0, y: 0, r: 0 });
      } else if (candidateIsSpeaking) {
        const nodY = Math.abs(Math.sin(time * 0.008)) * 1.8;
        const tilt = Math.sin(time * 0.004) * 0.5;
        setNodOffset({ x: 0, y: nodY, r: tilt });
      } else {
        setNodOffset({ x: 0, y: 0, r: 0 });
      }

      frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [isSpeaking, isActive, candidateIsSpeaking, outputAudioLevel]);

  // Expression lifecycle
  useEffect(() => {
    const expressionInterval = setInterval(() => {
      if (isThinking) {
        setExpression('thinking');
      } else if (isSpeaking) {
        setExpression(Math.random() < 0.6 ? 'serious' : 'smiling');
      } else if (candidateIsSpeaking) {
        const rolls = Math.random();
        if (rolls < 0.45) setExpression('agreeing');
        else if (rolls < 0.70) setExpression('curious');
        else if (rolls < 0.90) setExpression('smiling');
        else setExpression('neutral');
      } else {
        setExpression('neutral');
      }
    }, 4000);

    return () => clearInterval(expressionInterval);
  }, [isThinking, isSpeaking, candidateIsSpeaking]);

  const getMeetingRoomTurnAngle = () => {
    if (isActive) return 0;
    if (interviewerCount <= 1) return 0;
    if (id === 0) return 11;
    if (id === 2) return -11;
    if (id === 1) {
      return activeSpeakerIdx === 0 ? -9 : 9;
    }
    return 0;
  };

  const breathingY = breath * 0.35;
  const breathingScale = 1 + (breath * 0.001);
  const roomTurnY = getMeetingRoomTurnAngle();

  let headTilt = nodOffset.r;
  if (isThinking) {
    headTilt = id === 0 ? -3.5 : 3.0;
  } else if (expression === 'curious') {
    headTilt = -4.0;
  } else if (isActive && isSpeaking) {
    headTilt = Math.sin(breath * 0.4) * 1.2;
  }

  const headY = breathingY + nodOffset.y;
  const headX = nodOffset.x + (roomTurnY * 0.15);

  const avatarUrl = id === 0 
    ? "/assets/sarah.png"
    : id === 1
      ? "/assets/david.png"
      : "/assets/marcus.png";

  const getExpressionText = () => {
    if (!isActive) {
      if (candidateIsSpeaking) {
        if (expression === 'agreeing') return "Nodding";
        if (expression === 'curious') return "Analyzing";
        if (expression === 'smiling') return "Encouraging";
        return "Listening";
      }
      return "Standby";
    }
    if (isThinking) {
      if (id === 0) return "Formulating prompt";
      if (id === 1) return "Reviewing architecture";
      return "Reviewing strategy";
    }
    if (isSpeaking) {
      if (id === 0) return "Behavioral prompt";
      if (id === 1) return "Technical probe";
      return "Executive prompt";
    }
    return "Focused";
  };

  return (
    <div 
      id={`avatar-container-${id}`}
      className={`relative h-full w-full rounded-xl overflow-hidden transition-colors duration-300 ${
        isActive 
          ? "border border-[var(--accent)]/60 z-10" 
          : "border border-[var(--border-hairline)] opacity-90 hover:opacity-100 hover:border-[var(--border-strong)]"
      }`}
    >
      {/* Executive Studio Backdrop */}
      <div className="absolute inset-0 z-0 overflow-hidden select-none pointer-events-none bg-[var(--bg-sidebar)]">
        <div className="absolute inset-y-0 left-1/3 w-px bg-[var(--border-hairline)] opacity-60" />
        <div className="absolute inset-y-0 right-1/3 w-px bg-[var(--border-hairline)] opacity-60" />
        <div className="absolute h-px inset-x-0 bottom-1/4 bg-[var(--border-hairline)] opacity-60" />
      </div>

      {/* Main Avatar Stage */}
      <div className="relative w-full h-full flex flex-col justify-center items-center z-10 pt-6 pb-14 select-none">
        
        {/* Halo Frame around the recruiter portrait */}
        <div 
          className={`relative rounded-xl p-1 transition-all duration-300 ${
            isActive && isSpeaking 
              ? "avatar-speaking-glow scale-[1.02]" 
              : isActive && isThinking
                ? "avatar-thinking-glow scale-[1.01]"
                : candidateIsSpeaking
                  ? "avatar-listening-glow"
                  : "ring-1 ring-[var(--border-hairline)]"
          }`}
          style={isActive && isSpeaking ? { transform: `scale(${1.02 + (mouthMumble * 0.002)})` } : undefined}
        >
          {/* Portrait composite frame */}
          <div className="w-36 h-40 sm:w-44 sm:h-48 lg:w-48 lg:h-52 rounded-xl overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-app)] relative select-none">
            
            {/* Motion-reactive Portrait Frame */}
            <div 
              className="w-full h-full relative transition-transform duration-150 ease-out"
              style={{
                transform: `scale(${1.02 * breathingScale}) translate3d(${headX}px, ${headY}px, 0) rotate(${headTilt}deg) rotateY(${roomTurnY}deg)`,
              }}
            >
              {/* Base Portrait Image */}
              <img 
                src={avatarUrl}
                alt={name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top pointer-events-none"
                style={{ 
                  filter: isThinking 
                      ? "brightness(0.94) contrast(1.05) saturate(0.95)" 
                      : "brightness(1) contrast(1.02)"
                }}
              />
            </div>

            {/* Subtle Studio Lens Sheen */}
            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/10 pointer-events-none mix-blend-overlay" />
          </div>

          {/* Micro-waveform speaking indicator */}
          {isActive && isSpeaking && (
            <div className="absolute bottom-1 right-1 bg-[var(--accent)] rounded-full p-1.5 border border-white/20 flex items-center justify-center gap-0.5">
              <span className="w-0.5 h-2 bg-white rounded-full animate-live-pulse" />
              <span className="w-0.5 h-3.5 bg-white rounded-full animate-live-pulse" />
              <span className="w-0.5 h-2 bg-white rounded-full animate-live-pulse" />
            </div>
          )}

          {/* Thinking status */}
          {isActive && isThinking && (
            <div className="absolute bottom-1 right-1 bg-[var(--warning)] rounded-full p-1.5 border border-white/20 flex items-center justify-center">
              <Loader2 className="w-3 h-3 text-[#141415] animate-spin" strokeWidth={2} />
            </div>
          )}
        </div>

        {/* Top Floating Status */}
        <div className="absolute top-3 inset-x-3 flex justify-between items-center z-20 pointer-events-none">
          <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium font-mono border flex items-center gap-1.5 transition-colors ${
            isActive && isSpeaking
              ? "bg-[var(--accent)] text-white border-transparent" 
              : isActive && isThinking
                ? "bg-[var(--warning)] text-[#141415] border-transparent"
                : candidateIsSpeaking
                  ? "bg-[var(--positive)] text-white border-transparent"
                  : "bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-hairline)]"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              isActive && isSpeaking ? "bg-white animate-live-pulse" : isActive && isThinking ? "bg-[#141415] animate-live-pulse" : candidateIsSpeaking ? "bg-white animate-live-pulse" : "bg-[var(--text-muted)]"
            }`} />
            <span>{isActive && isSpeaking ? "Speaking" : isActive && isThinking ? "Evaluating" : candidateIsSpeaking ? "Listening" : "Standby"}</span>
          </span>

          <span className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-card)] px-2 py-0.5 rounded-md border border-[var(--border-hairline)]">
            {getExpressionText()}
          </span>
        </div>

        {/* Bottom Nameplate */}
        <div className="absolute bottom-3 inset-x-3 z-20 pointer-events-none">
          <div className="bg-[var(--bg-card)] px-3 py-2 rounded-lg flex items-center gap-2.5 border border-[var(--border-strong)]">
            <div className="flex items-center justify-center w-6 h-6 rounded-md bg-[var(--bg-app)] border border-[var(--border-hairline)] shrink-0">
              {isActive && isSpeaking ? (
                <div className="flex items-end gap-0.5 h-3">
                  <span className="w-0.5 bg-[var(--accent-ink)] rounded-full animate-live-pulse h-2" />
                  <span className="w-0.5 bg-[var(--accent-ink)] rounded-full animate-live-pulse h-3" />
                  <span className="w-0.5 bg-[var(--accent-ink)] rounded-full animate-live-pulse h-1.5" />
                </div>
              ) : (
                <MicOff className="w-3 h-3 text-[var(--text-muted)]" strokeWidth={1.5} />
              )}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)] leading-none truncate">{name}</span>
                <span className="text-[10px] font-mono bg-[var(--bg-app)] border border-[var(--border-hairline)] text-[var(--accent-ink)] px-1.5 py-0.5 rounded shrink-0">
                  {focus}
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] font-mono mt-1 leading-none truncate block">{role}</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
