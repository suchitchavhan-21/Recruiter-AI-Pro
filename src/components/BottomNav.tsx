import React from "react";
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
import { UserProfile } from "../types";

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
    ...(currentUser?.role === "admin"
      ? [{ id: "admin", label: "Admin", icon: ShieldAlert }]
      : [])
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-3 left-3 right-3 h-16 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] rounded-xl flex items-center justify-between overflow-x-auto px-2 z-40 gap-1"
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
            className="flex flex-col items-center justify-center min-w-[48px] flex-1 h-12 py-1 rounded-lg focus:outline-none cursor-pointer relative transition-colors"
          >
            <div
              className={`p-1.5 rounded-lg transition-colors ${
                isActive
                  ? "text-[var(--accent-ink)] bg-[var(--bg-raised)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <span
              className={`text-[11px] leading-none mt-1 transition-colors ${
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
