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
import { UserProfile, isClientAdminRole } from "../types";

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
    ...(isClientAdminRole(currentUser?.role) || currentUser?.isAdmin
      ? [{ id: "admin", label: "Admin Console", icon: ShieldAlert }]
      : [])
  ];

  const userInitial = (currentUser?.name || "C").trim().slice(0, 1).toUpperCase();

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-hairline)] text-[var(--text-primary)] p-4 shrink-0 z-20">
      {/* Precision Brand Mark + Wordmark */}
      <div className="flex items-center gap-3 px-2.5 py-2 mb-5 select-none">
        <div className="w-9 h-9 rounded-xl bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="5" cy="14" r="2.2" fill="var(--accent)" />
            <circle cx="15" cy="6" r="2.2" fill="var(--accent-gold, #DFB95B)" />
            <path d="M6.8 12.6C9.4 10.6 10.6 9.4 13.2 7.4" stroke="var(--text-secondary)" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
        <div className="min-w-0">
          <h2
            className="text-[15px] font-semibold text-[var(--text-primary)] tracking-[-0.015em] leading-none"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Recruiter AI Pro
          </h2>
          <span className="text-[11px] text-[var(--text-muted)] font-mono mt-1 block">
            Interview Studio
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="px-3 mb-2">
        <span className="text-[11px] font-mono text-[var(--text-muted)]">Workspace</span>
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
              className={`w-full h-10 flex items-center gap-2.5 px-3.5 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                isActive
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] border border-transparent font-normal"
              }`}
            >
              <span className="w-4 flex items-center justify-center shrink-0">
                <Icon
                  className={`h-4 w-4 ${isActive ? "text-[var(--btn-primary-fg)]" : "text-[var(--text-muted)]"}`}
                  strokeWidth={1.6}
                />
              </span>
              <span className="flex-1 text-left truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Primary Action */}
      <div className="pt-4 pb-4">
        <button
          onClick={() => setActiveTab("interview")}
          className="w-full h-10 px-4 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] rounded-xl text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Mic className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.6} />
          <span>Practice Session</span>
        </button>
      </div>

      {/* User Quick Profile Info */}
      <div className="border-t border-[var(--border-hairline)] pt-3 mt-auto">
        <button
          type="button"
          aria-label={`Profile Active: ${currentUser?.name || "Candidate"}`}
          onClick={onOpenProfile}
          className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] cursor-pointer transition-colors text-left"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center text-xs font-mono font-medium text-[var(--text-primary)] shrink-0">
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
            <p className="text-[11px] text-[var(--text-muted)] truncate font-mono">
              {currentUser?.roleTitle || (isClientAdminRole(currentUser?.role) ? "Administrator" : "Candidate Engineer")}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
        </button>

        <div className="mt-2 flex justify-between items-center px-2.5 text-[11px] font-mono text-[var(--text-muted)]">
          <span>Studio</span>
          <span className="tabular-nums">v2.0</span>
        </div>
      </div>
    </aside>
  );
}
