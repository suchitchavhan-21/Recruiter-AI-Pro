import React from "react";
import { 
  Mic, 
  MicOff, 
  Camera, 
  CameraOff, 
  Hand, 
  Monitor, 
  Cpu, 
  Award, 
  FileText, 
  Users, 
  PhoneOff
} from "lucide-react";
import { SidebarTab } from "./types";

interface BoardroomControlDockProps {
  micOn: boolean;
  onToggleMic: () => void;
  cameraOn: boolean;
  onToggleCamera: () => void;
  showCaptions: boolean;
  onToggleCaptions: () => void;
  handRaised: boolean;
  onToggleHandRaised: () => void;
  onOpenPresentation: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onOpenAudioSettings: () => void;
  activeSidebar: SidebarTab;
  onSelectSidebar: (tab: SidebarTab) => void;
  onOpenExitModal: () => void;
}

export function BoardroomControlDock({
  micOn,
  onToggleMic,
  cameraOn,
  onToggleCamera,
  showCaptions,
  onToggleCaptions,
  handRaised,
  onToggleHandRaised,
  onOpenPresentation,
  activeSidebar,
  onSelectSidebar,
  onOpenExitModal
}: BoardroomControlDockProps) {
  return (
    <div 
      id="boardroom-control-dock"
      className="bg-[var(--bg-card)] px-3 py-2 rounded-2xl sm:rounded-full border border-[var(--border-strong)] flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-full sm:max-w-fit mx-auto transition-colors z-30"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      {/* 1. Microphone Toggle */}
      <button
        id="dock-btn-mic"
        onClick={onToggleMic}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          micOn 
            ? "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border-[var(--border-hairline)]" 
            : "bg-[var(--negative)] text-white border-transparent"
        }`}
        title={micOn ? "Mute Microphone" : "Unmute Microphone"}
      >
        {micOn ? <Mic className="w-4 h-4" strokeWidth={1.5} /> : <MicOff className="w-4 h-4" strokeWidth={1.5} />}
      </button>

      {/* 2. Camera Toggle */}
      <button
        id="dock-btn-camera"
        onClick={onToggleCamera}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          cameraOn 
            ? "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border-[var(--border-hairline)]" 
            : "bg-[var(--negative)] text-white border-transparent"
        }`}
        title={cameraOn ? "Turn Camera Off" : "Turn Camera On"}
      >
        {cameraOn ? <Camera className="w-4 h-4" strokeWidth={1.5} /> : <CameraOff className="w-4 h-4" strokeWidth={1.5} />}
      </button>

      {/* Divider */}
      <div className="w-px h-5 bg-[var(--border-hairline)]" />

      {/* 3. Closed Captions (CC) */}
      <button
        id="dock-btn-captions"
        onClick={onToggleCaptions}
        className={`w-9 h-9 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          showCaptions 
            ? "bg-[var(--accent)] text-white border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title={showCaptions ? "Disable Live Closed Captions" : "Enable Live Closed Captions"}
      >
        <span className="text-[10px] font-mono font-semibold">CC</span>
      </button>

      {/* 4. Raise Hand */}
      <button
        id="dock-btn-raise-hand"
        onClick={onToggleHandRaised}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          handRaised 
            ? "bg-[var(--warning)] text-[#141415] border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title={handRaised ? "Lower Hand" : "Raise Hand to ask clarifying question"}
      >
        <Hand className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* 5. Screen Share / Presentation Modal */}
      <button
        id="dock-btn-presentation"
        onClick={onOpenPresentation}
        className="p-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--accent-ink)] rounded-full border border-[var(--border-hairline)] transition-colors cursor-pointer flex items-center justify-center"
        title="Open Interactive System Architecture Diagram & Case Brief"
      >
        <Monitor className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* Divider */}
      <div className="w-px h-5 bg-[var(--border-hairline)] hidden sm:block" />

      {/* 6. AI Coach Drawer Toggle */}
      <button
        id="dock-btn-ai-coach"
        onClick={() => onSelectSidebar(activeSidebar === "coach" ? null : "coach")}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          activeSidebar === "coach" 
            ? "bg-[var(--accent)] text-white border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title="Open Real-time AI Coach Diagnostics"
      >
        <Cpu className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* 7. Live Scorecard Toggle */}
      <button
        id="dock-btn-scorecard"
        onClick={() => onSelectSidebar(activeSidebar === "scorecard" ? null : "scorecard")}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          activeSidebar === "scorecard" 
            ? "bg-[var(--accent)] text-white border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title="Open Live Scorecard & Rubric Analysis"
      >
        <Award className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* 8. Private Scratchpad Toggle */}
      <button
        id="dock-btn-scratchpad"
        onClick={() => onSelectSidebar(activeSidebar === "notepad" ? null : "notepad")}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          activeSidebar === "notepad" 
            ? "bg-[var(--accent)] text-white border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title="Open Private Notes Scratchpad"
      >
        <FileText className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* 9. Board Members Bio Toggle */}
      <button
        id="dock-btn-board-members"
        onClick={() => onSelectSidebar(activeSidebar === "participants" ? null : "participants")}
        className={`p-2.5 rounded-full transition-colors cursor-pointer border flex items-center justify-center ${
          activeSidebar === "participants" 
            ? "bg-[var(--accent)] text-white border-transparent" 
            : "bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]"
        }`}
        title="Open Board Member Biographies & Priorities"
      >
        <Users className="w-4 h-4" strokeWidth={1.5} />
      </button>

      {/* Divider */}
      <div className="w-px h-5 bg-[var(--border-hairline)]" />

      {/* 10. End Call / Exit Interview */}
      <button
        id="dock-btn-leave-call"
        onClick={onOpenExitModal}
        className="p-2.5 bg-[var(--negative)] hover:opacity-90 text-white rounded-full border border-transparent transition-opacity cursor-pointer flex items-center justify-center"
        title="End Simulation & Leave Boardroom"
      >
        <PhoneOff className="w-4 h-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}
