import React from "react";
import {
  LayoutDashboard,
  Mic,
  Briefcase,
  BarChart3,
  BookOpen,
  User,
  ChevronRight,
  FileText,
  Database,
  ShieldAlert
} from "lucide-react";
import { UserProfile } from "../types";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: UserProfile | null;
  onOpenProfile: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  currentUser,
  onOpenProfile
}: SidebarProps) {
  const menuItems = [
    { id: "home", label: "Home", icon: LayoutDashboard },
    { id: "interview", label: "Interview", icon: Mic },
    { id: "rag", label: "RAG Knowledge", icon: Database },
    { id: "resume", label: "Resume Scanner", icon: FileText },
    { id: "jobs", label: "Roles & Tracker", icon: Briefcase },
    { id: "dashboard", label: "Dashboard", icon: BarChart3 },
    { id: "study", label: "Study Hub", icon: BookOpen },
    { id: "profile", label: "Profile", icon: User },
    ...(currentUser?.role === "admin"
      ? [{ id: "admin", label: "Admin Console", icon: ShieldAlert }]
      : [])
  ];

  const userInitial = (currentUser?.name || "C").trim().slice(0, 1).toUpperCase();

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-hairline)] text-[var(--text-primary)] p-4 shrink-0 z-20">
      {/* Brand Wordmark & Studio Mark */}
      <div className="flex items-center gap-3 px-2 py-2 mb-6 select-none">
        <div className="w-8 h-8 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="text-[var(--accent-ink)]"
          >
            <rect x="2" y="2" width="5" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 4.5H14M10 8H13M10 11.5H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight leading-none">
            Recruiter AI Pro
          </h2>
          <span className="text-xs text-[var(--text-muted)] font-mono mt-1 block">
            Interview Studio
          </span>
        </div>
      </div>

      {/* Navigation Links (uniform 36px row height, 4px gap) */}
      <div className="px-2 mb-2">
        <span className="text-xs text-[var(--text-muted)]">Workspace</span>
      </div>
      <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto pr-0.5">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => setActiveTab(item.id)}
              className={`w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-[14px] transition-colors cursor-pointer ${
                isActive
                  ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-strong)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/60 border border-transparent font-normal"
              }`}
            >
              <span className="w-4 flex items-center justify-center shrink-0">
                <Icon
                  className={`h-4 w-4 ${isActive ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)]"}`}
                  strokeWidth={1.5}
                />
              </span>
              <span className="flex-1 text-left truncate">{item.label}</span>
              {isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Primary Action */}
      <div className="pt-4 pb-4">
        <button
          onClick={() => setActiveTab("interview")}
          className="w-full h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
        >
          <Mic className="h-4 w-4" strokeWidth={1.5} />
          <span>Practice Session</span>
        </button>
      </div>

      {/* User Quick Profile Info */}
      <div className="border-t border-[var(--border-hairline)] pt-3 mt-auto">
        <button
          type="button"
          aria-label={`Profile Active: ${currentUser?.name || "Candidate"}`}
          onClick={onOpenProfile}
          className="w-full flex items-center gap-3 p-2 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] cursor-pointer transition-colors text-left"
        >
          <div className="w-8 h-8 rounded-lg overflow-hidden bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center text-xs font-mono font-medium text-[var(--text-primary)] shrink-0">
            {currentUser?.profilePhoto ? (
              <img
                src={currentUser.profilePhoto}
                alt="Avatar"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              userInitial
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-[13px] font-medium text-[var(--text-primary)] truncate">
              {currentUser?.name || "Candidate"}
            </h4>
            <p className="text-xs text-[var(--text-muted)] truncate font-mono">
              {currentUser?.role === "admin" ? "Administrator" : currentUser?.roleTitle || "Candidate Engineer"}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
        </button>

        <div className="mt-2 flex justify-between items-center px-2 text-xs font-mono text-[var(--text-muted)]">
          <span>Workspace</span>
          <span className="tabular-nums">v2.0</span>
        </div>
      </div>
    </aside>
  );
}
