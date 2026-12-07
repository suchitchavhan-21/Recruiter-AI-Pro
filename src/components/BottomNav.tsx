import React, { useState } from "react";
import { motion } from "motion/react";
import {
  LayoutDashboard,
  Mic,
  Briefcase,
  BarChart3,
  BookOpen,
  User,
  FileText,
  Database,
  ShieldAlert,
  MoreHorizontal,
  Sliders,
  X
} from "lucide-react";
import { UserProfile, isClientAdminRole } from "../types";
import { NEURAL_EASE } from "./neural/NeuralPrimitives";
import { useEscapeClose } from "../hooks/useEscapeClose";

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser?: UserProfile | null;
}

export default function BottomNav({ activeTab, setActiveTab, currentUser }: BottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  useEscapeClose(moreOpen, () => setMoreOpen(false));

  const isAdmin = Boolean(isClientAdminRole(currentUser?.role) || currentUser?.isAdmin);

  const primaryItems = [
    { id: "home", label: "Overview", icon: LayoutDashboard },
    { id: "interview", label: "Interview", icon: Mic },
    { id: "resume", label: "Resume", icon: FileText },
    { id: "jobs", label: "Tracker", icon: Briefcase }
  ];

  const moreItems = [
    { id: "dashboard", label: "Performance Analytics", icon: BarChart3 },
    { id: "study", label: "Learning Hub", icon: BookOpen },
    { id: "rag", label: "RAG Knowledge Base", icon: Database },
    { id: "calibrate", label: "Voice Calibration", icon: Sliders },
    { id: "profile", label: "Profile & Settings", icon: User },
    ...(isAdmin ? [{ id: "admin", label: "Admin Console", icon: ShieldAlert }] : [])
  ];

  const isMoreActive = moreItems.some((item) => item.id === activeTab);

  const handleSelectTab = (tabId: string) => {
    setMoreOpen(false);
    setActiveTab(tabId);
  };

  return (
    <>
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-[#02050c]/75 backdrop-blur-sm flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More workspace navigation"
            className="w-full rounded-t-2xl bg-[#070d1d] border-t border-[var(--border-strong)] p-4 pb-6 space-y-3 animate-slide-up"
            style={{ boxShadow: "var(--shadow-float)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[var(--border-hairline)]">
              <span className="text-xs font-mono uppercase tracking-[0.12em] text-[var(--text-muted)]">
                More modules
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isAdminItem = item.id === "admin";
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleSelectTab(item.id)}
                    className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[rgba(59,130,246,0.16)] border-[rgba(123,176,255,0.38)] text-[var(--text-primary)]"
                        : isAdminItem
                          ? "bg-[rgba(223,185,91,0.08)] border-[rgba(223,185,91,0.28)] text-[var(--accent-gold)]"
                          : "bg-[var(--bg-app)]/85 border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-[var(--accent-ink)]"
                          : isAdminItem
                            ? "text-[var(--accent-gold)]"
                            : "text-[var(--text-muted)]"
                      }`}
                      strokeWidth={1.6}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[#050914]/94 backdrop-blur-xl border-t border-[var(--border-strong)] grid grid-cols-5 items-center px-2 z-40 gap-1"
        style={{ boxShadow: "var(--shadow-float)" }}
      >
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => handleSelectTab(item.id)}
              className="flex flex-col items-center justify-center h-12 py-1 px-1 rounded-xl focus-visible:outline-2 cursor-pointer relative transition-colors"
            >
              {isActive && (
                <motion.span
                  layoutId="neural-bottomnav-active"
                  transition={{ duration: 0.2, ease: NEURAL_EASE }}
                  className="absolute inset-x-1 inset-y-0.5 rounded-xl bg-[rgba(59,130,246,0.14)] border border-[rgba(123,176,255,0.28)]"
                  aria-hidden="true"
                />
              )}
              <div
                className={`relative z-10 p-1 rounded-lg transition-colors ${
                  isActive ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.6} />
              </div>
              <span
                className={`relative z-10 text-[10px] leading-none mt-0.5 whitespace-nowrap transition-colors ${
                  isActive ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-muted)]"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-label="More navigation options"
          onClick={() => setMoreOpen((prev) => !prev)}
          className="flex flex-col items-center justify-center h-12 py-1 px-1 rounded-xl focus-visible:outline-2 cursor-pointer relative transition-colors"
        >
          {(isMoreActive || moreOpen) && (
            <motion.span
              layoutId="neural-bottomnav-active"
              transition={{ duration: 0.2, ease: NEURAL_EASE }}
              className="absolute inset-x-1 inset-y-0.5 rounded-xl bg-[rgba(59,130,246,0.14)] border border-[rgba(123,176,255,0.28)]"
              aria-hidden="true"
            />
          )}
          <div
            className={`relative z-10 p-1 rounded-lg transition-colors ${
              isMoreActive || moreOpen ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)]"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" strokeWidth={1.6} />
          </div>
          <span
            className={`relative z-10 text-[10px] leading-none mt-0.5 whitespace-nowrap transition-colors ${
              isMoreActive || moreOpen ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-muted)]"
            }`}
          >
            More
          </span>
        </button>
      </nav>
    </>
  );
}
