import React from "react";
import { motion } from "motion/react";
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
import { NeuralBrandMark, NEURAL_EASE } from "./neural/NeuralPrimitives";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: UserProfile | null;
  onOpenProfile: () => void;
}

interface SidebarNavGroup {
  label: string;
  items: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }>;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  currentUser,
  onOpenProfile
}: SidebarProps) {
  const isAdmin = Boolean(isClientAdminRole(currentUser?.role) || currentUser?.isAdmin);

  const navGroups: SidebarNavGroup[] = [
    {
      label: "Workspace",
      items: [
        { id: "home", label: "Overview", icon: LayoutDashboard },
        { id: "interview", label: "Interview Studio", icon: Mic }
      ]
    },
    {
      label: "Career Development",
      items: [
        { id: "resume", label: "Resume Intelligence", icon: FileText },
        { id: "jobs", label: "Roles & Applications", icon: Briefcase },
        { id: "dashboard", label: "Performance Analytics", icon: BarChart3 },
        { id: "study", label: "Learning Hub", icon: BookOpen }
      ]
    },
    {
      label: "AI Knowledge",
      items: [{ id: "rag", label: "RAG Knowledge Base", icon: Database }]
    },
    {
      label: "Account",
      items: [{ id: "profile", label: "Profile & Settings", icon: User }]
    }
  ];

  const userInitial = (currentUser?.name || "C").trim().slice(0, 1).toUpperCase();

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 bg-[#060a15]/92 backdrop-blur-xl border-r border-[var(--border-hairline)] text-[var(--text-primary)] p-4 shrink-0 z-20">
      {/* Precision Neural Brand Mark + Wordmark */}
      <div className="flex items-center gap-3 px-2.5 py-2 mb-4 select-none">
        <div className="w-9 h-9 rounded-xl bg-[#0b1327] border border-[var(--border-strong)] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <NeuralBrandMark size={18} />
        </div>
        <div className="min-w-0">
          <h2
            className="text-[15px] font-semibold text-[var(--text-primary)] tracking-[-0.015em] leading-none whitespace-nowrap"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Recruiter AI Pro
          </h2>
          <span className="text-[11px] text-[var(--text-muted)] font-mono mt-1 block">
            Interview Studio
          </span>
        </div>
      </div>

      {/* Grouped Semantic Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 space-y-4 overflow-y-auto pr-0.5">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-3 pb-1">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {group.label}
              </span>
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative w-full h-9 flex items-center gap-2.5 px-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                    isActive
                      ? "text-[var(--btn-primary-fg)] font-medium"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[rgba(17,26,46,0.58)] font-normal"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="neural-sidebar-active-pill"
                      transition={{ duration: 0.2, ease: NEURAL_EASE }}
                      className="absolute inset-0 rounded-xl bg-[var(--btn-primary-bg)] shadow-[0_4px_16px_rgba(59,130,246,0.18)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 w-4 flex items-center justify-center shrink-0">
                    <Icon
                      className={`h-4 w-4 ${isActive ? "text-[var(--btn-primary-fg)]" : "text-[var(--text-muted)]"}`}
                      strokeWidth={1.6}
                    />
                  </span>
                  <span className="relative z-10 flex-1 text-left truncate whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}

        {isAdmin && (
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-1">
            <div className="px-3 pb-1">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[var(--accent-gold)]">
                Administration
              </span>
            </div>
            <button
              type="button"
              aria-current={activeTab === "admin" ? "page" : undefined}
              onClick={() => setActiveTab("admin")}
              className={`relative w-full h-9 flex items-center gap-2.5 px-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                activeTab === "admin"
                  ? "text-[var(--btn-primary-fg)] font-medium"
                  : "text-[var(--accent-gold)]/90 hover:text-[var(--text-primary)] hover:bg-[rgba(223,185,91,0.1)] font-normal"
              }`}
            >
              {activeTab === "admin" && (
                <motion.span
                  layoutId="neural-sidebar-active-pill"
                  transition={{ duration: 0.2, ease: NEURAL_EASE }}
                  className="absolute inset-0 rounded-xl bg-[var(--btn-primary-bg)] shadow-[0_4px_16px_rgba(59,130,246,0.18)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 w-4 flex items-center justify-center shrink-0">
                <ShieldAlert
                  className={`h-4 w-4 ${activeTab === "admin" ? "text-[var(--btn-primary-fg)]" : "text-[var(--accent-gold)]"}`}
                  strokeWidth={1.6}
                />
              </span>
              <span className="relative z-10 flex-1 text-left truncate whitespace-nowrap">Admin Console</span>
            </button>
          </div>
        )}
      </nav>

      {/* Primary Action */}
      <div className="pt-3 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("interview")}
          className="w-full h-10 px-4 neural-surface hover:border-[rgba(123,176,255,0.35)] text-[var(--text-primary)] rounded-xl text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Mic className="h-4 w-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.6} />
          <span>Practice Session</span>
        </button>
      </div>

      {/* User Quick Profile Info */}
      <div className="border-t border-[var(--border-hairline)] pt-3 mt-auto">
        <button
          type="button"
          aria-label={`Profile Active: ${currentUser?.name || "Candidate"}`}
          onClick={onOpenProfile}
          className="w-full flex items-center gap-3 p-2.5 rounded-2xl neural-surface hover:border-[var(--border-strong)] cursor-pointer transition-colors text-left"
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
              {currentUser?.roleTitle || (isAdmin ? "Administrator" : "Candidate Engineer")}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
        </button>
      </div>
    </aside>
  );
}
