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
import { UserProfile, isClientAdminRole } from "../types";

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
      className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[#060a15]/92 backdrop-blur-md border-t border-[var(--border-strong)] flex items-center overflow-x-auto snap-x px-2 z-40 gap-1"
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
            className="flex flex-col items-center justify-center min-w-[60px] shrink-0 snap-start h-12 py-1 px-1.5 rounded-lg focus-visible:outline-2 cursor-pointer relative transition-colors"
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
              className={`text-[10px] leading-none mt-1 whitespace-nowrap transition-colors ${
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
