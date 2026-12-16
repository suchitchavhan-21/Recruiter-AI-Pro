import React, { useState, useEffect, useRef } from "react";
import { Camera, CameraOff, Mic, MicOff, Maximize2, Minimize2, Radio } from "lucide-react";

interface CandidateVideoTileProps {
  cameraOn: boolean;
  onToggleCamera: () => void;
  micOn: boolean;
  onToggleMic: () => void;
  isListening: boolean;
  soundBars?: number[];
  candidateName?: string;
}

export function CandidateVideoTile({
  cameraOn,
  onToggleCamera,
  micOn,
  onToggleMic,
  isListening,
  soundBars = [20, 40, 60, 30, 70, 50, 40, 20],
  candidateName = "Candidate"
}: CandidateVideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [radialRings, setRadialRings] = useState<number[]>([10, 30, 50, 70]);
  const [isMinimized, setIsMinimized] = useState(false);

  // Webcam stream management
  useEffect(() => {
    let cancelled = false;

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setStream(null);
    };

    if (cameraOn) {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        console.warn("Camera API unsupported in current environment.");
        onToggleCamera();
        return;
      }
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then(s => {
          if (cancelled) {
            s.getTracks().forEach(track => track.stop());
            return;
          }
          stopCurrentStream();
          streamRef.current = s;
          setStream(s);
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch(err => {
          console.warn("Camera permission denied or camera unavailable:", err);
          if (!cancelled) {
            onToggleCamera();
          }
        });
    } else {
      stopCurrentStream();
    }

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOn]);

  // Real RMS audio-level derived radar rings (no fixed arbitrary animation timers)
  useEffect(() => {
    if (!isListening || !micOn) {
      setRadialRings([20, 40, 60, 80]);
      return;
    }
    const avg = soundBars.length > 0
      ? soundBars.reduce((acc, v) => acc + v, 0) / soundBars.length
      : 10;
    const base = Math.max(12, Math.min(72, Math.round(avg)));
    setRadialRings([
      Math.max(12, Math.round(base * 0.45)),
      Math.max(22, Math.round(base * 0.72)),
      Math.max(32, Math.round(base * 0.95)),
      Math.min(92, Math.max(42, Math.round(base * 1.18)))
    ]);
  }, [isListening, micOn, soundBars]);

  if (isMinimized) {
    return (
      <div 
        id="candidate-video-minimized"
        onClick={() => setIsMinimized(false)}
        className="bg-[var(--bg-card)] p-2.5 rounded-xl flex items-center gap-2 cursor-pointer hover:border-[var(--border-strong)] transition-colors border border-[var(--border-hairline)]"
        style={{ boxShadow: "var(--shadow-float)" }}
        title="Click to expand candidate video"
      >
        <div className={`w-2.5 h-2.5 rounded-full ${isListening ? "bg-[var(--negative)] animate-live-pulse" : "bg-[var(--accent)]"}`} />
        <span className="text-xs font-mono font-medium text-[var(--text-primary)]">You (Candidate)</span>
        <Maximize2 className="w-3 h-3 text-[var(--text-muted)] ml-1" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div 
      id="candidate-video-card"
      className="relative bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-xl overflow-hidden aspect-video w-full transition-colors"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      {/* Absolute Header Overlay */}
      <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
        <span className={`w-2 h-2 rounded-full ${cameraOn ? "bg-[var(--negative)] animate-live-pulse" : isListening ? "bg-[var(--positive)] animate-live-pulse" : "bg-[var(--text-muted)]"}`} />
        <span className="text-[10px] font-mono text-[var(--text-primary)] bg-[var(--bg-sidebar)]/90 px-2 py-0.5 rounded border border-[var(--border-hairline)]">
          {cameraOn ? "SELF MIRROR" : "CANDIDATE AUDIO"}
        </span>
      </div>

      {/* Minimize Button */}
      <div className="absolute top-2.5 right-2.5 z-20">
        <button
          id="btn-minimize-candidate-video"
          onClick={() => setIsMinimized(true)}
          className="w-7 h-7 flex items-center justify-center bg-[var(--bg-sidebar)]/90 hover:bg-[var(--bg-raised)] rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer border border-[var(--border-hairline)]"
          title="Minimize Video Tile"
          aria-label="Minimize Video Tile"
        >
          <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {cameraOn ? (
        /* Real Web Camera Stream */
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="absolute inset-0 w-full h-full object-cover scale-x-[-1] z-10"
        />
      ) : (
        /* Dynamic SVG Spectrogram Radar Fallback */
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center bg-[var(--bg-sidebar)] text-[var(--text-muted)] p-4">
          <svg viewBox="0 0 100 100" className="w-20 h-20 stroke-[var(--accent)]/30 fill-none">
            {radialRings.map((radius, idx) => (
              <circle 
                key={idx} 
                cx="50" 
                cy="50" 
                r={radius} 
                strokeWidth={isListening ? "0.8" : "0.4"} 
                className="transition-all duration-75" 
                style={{ opacity: (100 - radius) / 100 }}
              />
            ))}
            <line x1="50" y1="5" x2="50" y2="95" strokeWidth="0.2" strokeDasharray="3 3" />
            <line x1="5" y1="50" x2="95" y2="50" strokeWidth="0.2" strokeDasharray="3 3" />
            <circle cx="50" cy="50" r="4" fill={isListening ? "#4cc38a" : "#85858b"} className={isListening ? "animate-live-pulse" : ""} />
          </svg>
          
          <div className="flex items-center gap-1.5 mt-2">
            <Radio className={`w-3 h-3 ${isListening ? "text-[var(--positive)] animate-live-pulse" : "text-[var(--text-muted)]"}`} strokeWidth={1.5} />
            <span className="text-[10px] font-mono text-[var(--text-muted)]">
              {isListening ? "Capturing stream" : "Audio standby"}
            </span>
          </div>

          {/* Sound bars preview */}
          {isListening && (
            <div className="flex items-end gap-0.5 h-3 mt-1.5">
              {soundBars.map((val, idx) => (
                <span 
                  key={idx} 
                  className="w-1 bg-[var(--positive)] rounded-full transition-all duration-75" 
                  style={{ height: `${Math.max(20, val)}%` }} 
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Control Overlay Buttons & Nameplate */}
      <div className="absolute bottom-2.5 inset-x-2.5 z-20 flex items-center justify-between pointer-events-auto">
        <div className="bg-[var(--bg-sidebar)]/90 px-2 py-0.5 rounded-md border border-[var(--border-hairline)]">
          <span className="text-[10px] font-mono text-[var(--text-primary)] truncate block max-w-[110px]">
            {candidateName}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            id="btn-candidate-toggle-camera"
            onClick={onToggleCamera}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              cameraOn 
                ? "bg-[var(--accent)] border-transparent text-white" 
                : "bg-[var(--bg-sidebar)]/90 border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
            title={cameraOn ? "Disable Camera" : "Enable Web Camera"}
          >
            {cameraOn ? <Camera className="w-3.5 h-3.5" strokeWidth={1.5} /> : <CameraOff className="w-3.5 h-3.5" strokeWidth={1.5} />}
          </button>
          
          <button
            id="btn-candidate-toggle-mic"
            onClick={onToggleMic}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              micOn 
                ? "bg-[var(--bg-sidebar)]/90 border-[var(--positive)]/40 text-[var(--positive)]" 
                : "bg-[var(--negative)] border-transparent text-white"
            }`}
            title={micOn ? "Mute Microphone" : "Unmute Microphone"}
          >
            {micOn ? <Mic className="w-3.5 h-3.5" strokeWidth={1.5} /> : <MicOff className="w-3.5 h-3.5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>

    </div>
  );
}
