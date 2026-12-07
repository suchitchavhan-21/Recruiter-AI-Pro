import React from "react";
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
  ShieldAlert
} from "lucide-react";
import { UserProfile, isClientAdminRole } from "../types";
import { NEURAL_EASE } from "./neural/NeuralPrimitives";

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser?: UserProfile | null;
}

export default function BottomNav({ activeTab, setActiveTab, currentUser }: BottomNavProps) {
  const menuItems = [
    { id: "home", label: "Home", icon: LayoutDashboard },
    { id: "interview", label: "Interview", icon: Mic },
    { id: "rag", label: "RAG", icon: Database },
    { id: "resume", label: "Resume", icon: FileText },
    { id: "jobs", label: "Tracker", icon: Briefcase },
    { id: "dashboard", label: "Analytics", icon: BarChart3 },
    { id: "study", label: "Study", icon: BookOpen },
    { id: "profile", label: "Profile", icon: User },
    ...(isClientAdminRole(currentUser?.role) || currentUser?.isAdmin
      ? [{ id: "admin", label: "Admin", icon: ShieldAlert }]
      : [])
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[#050914]/92 backdrop-blur-xl border-t border-[var(--border-strong)] flex items-center overflow-x-auto snap-x px-2 z-40 gap-1"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      {menuItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => setActiveTab(item.id)}
            className="flex flex-col items-center justify-center min-w-[60px] shrink-0 snap-start h-12 py-1 px-1.5 rounded-xl focus-visible:outline-2 cursor-pointer relative transition-colors"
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
    </nav>
  );
}
