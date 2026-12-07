import React, { useState, useRef, useEffect } from "react";
import {
  LayoutDashboard,
  Users,
  UserCog,
  Shield,
  ScrollText,
  Mic,
  FileText,
  Sparkles,
  Database,
  Server,
  ShieldAlert,
  Settings,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  ChevronRight,
  LogOut,
  ArrowLeft,
  RefreshCw,
  Menu,
  X
} from "lucide-react";
import { UserProfile } from "../../types";

export type AdminSectionId =
  | "overview"
  | "users"
  | "admins"
  | "roles"
  | "audit"
  | "interviews"
  | "resumes"
  | "ai"
  | "rag"
  | "system"
  | "security"
  | "settings"
  | "my_security";

export interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  group: "Operations" | "Governance" | "Intelligence" | "Platform";
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  allowed: boolean;
}

export function buildAdminNavItems(hasPerm: (perm: string) => boolean): AdminNavItem[] {
  const items: AdminNavItem[] = [
    { id: "overview", label: "Overview", group: "Operations", icon: LayoutDashboard, allowed: hasPerm("overview:read") },
    { id: "users", label: "User Management", group: "Operations", icon: Users, allowed: hasPerm("users:read") },
    {
      id: "admins",
      label: "Administrator Management",
      group: "Governance",
      icon: UserCog,
      allowed: hasPerm("admin:invite") || (hasPerm("users:read") && hasPerm("roles:read"))
    },
    { id: "roles", label: "Roles & Permissions", group: "Governance", icon: Shield, allowed: hasPerm("roles:read") },
    { id: "audit", label: "Audit Logs", group: "Governance", icon: ScrollText, allowed: hasPerm("audit:read") },
    {
      id: "interviews",
      label: "Interview Management",
      group: "Intelligence",
      icon: Mic,
      allowed: hasPerm("candidates:metadata_read")
    },
    {
      id: "resumes",
      label: "Resume Management",
      group: "Intelligence",
      icon: FileText,
      allowed: hasPerm("candidates:metadata_read")
    },
    { id: "ai", label: "AI Management", group: "Intelligence", icon: Sparkles, allowed: hasPerm("ai:read") },
    { id: "rag", label: "RAG Management", group: "Intelligence", icon: Database, allowed: hasPerm("rag:read") },
    { id: "system", label: "System Monitoring", group: "Platform", icon: Server, allowed: hasPerm("system:health_read") },
    {
      id: "security",
      label: "Security Centre",
      group: "Platform",
      icon: ShieldAlert,
      allowed: hasPerm("security:read") || hasPerm("sessions:read")
    },
    { id: "settings", label: "Platform Settings", group: "Platform", icon: Settings, allowed: hasPerm("platform:configure") },
    { id: "my_security", label: "My MFA & Step-Up", group: "Platform", icon: KeyRound, allowed: true }
  ];
  return items.filter((item) => item.allowed);
}

export function AdminNeuralSidebar({
  items,
  activeId,
  collapsed,
  mobileOpen,
  onSelect,
  onToggleCollapse,
  onCloseMobile,
  onNavigateStudio
}: {
  items: AdminNavItem[];
  activeId: AdminSectionId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelect: (id: AdminSectionId) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNavigateStudio?: () => void;
}) {
  const groups: Array<AdminNavItem["group"]> = ["Operations", "Governance", "Intelligence", "Platform"];

  const renderLinks = (isCollapsed: boolean, closeDrawer?: () => void) => (
    <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
      {groups.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group} className="space-y-1">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#6E7F9B]">
                {group}
              </div>
            )}
            {groupItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={isCollapsed ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    onSelect(item.id);
                    closeDrawer?.();
                  }}
                  className={`w-full h-9 flex items-center gap-2.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                    isCollapsed ? "justify-center px-0" : "px-3"
                  } ${
                    isActive
                      ? "bg-[rgba(186,206,240,0.09)] text-[#F3F6FB] border border-[rgba(186,206,240,0.16)] font-medium"
                      : "text-[#98A6BD] hover:text-[#F3F6FB] hover:bg-[rgba(255,255,255,0.04)] border border-transparent"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-[#7BB0FF]" : "text-[#65748E]"}`}
                    strokeWidth={1.6}
                  />
                  {!isCollapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Obsidian Sidebar */}
      <aside
        aria-label="Admin navigation sidebar"
        className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen neural-sidebar-surface transition-[width] duration-200 z-30 ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-3.5 border-b border-[rgba(186,206,240,0.08)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0b1327] border border-[rgba(186,206,240,0.16)] flex items-center justify-center shrink-0">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="5" cy="14" r="2.2" fill="#60A5FA" />
                <circle cx="15" cy="6" r="2.2" fill="#DFB95B" />
                <path d="M6.8 12.6C9.4 10.6 10.6 9.4 13.2 7.4" stroke="#98A6BD" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="text-[14px] font-semibold text-[#F3F6FB] tracking-[-0.015em] block truncate">
                  AI Recruiter Pro
                </span>
                <span className="text-[11px] text-[#65748E] block truncate">
                  Admin Console
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-lg text-[#A2AEC1] hover:text-[#F4F7FC] hover:bg-[rgba(255,255,255,0.06)] cursor-pointer transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Admin sections" className="flex-1 flex flex-col min-h-0">
          {renderLinks(collapsed)}
        </nav>

        {onNavigateStudio && (
          <div className="p-3 border-t border-[rgba(148,179,232,0.12)]">
            <button
              type="button"
              onClick={onNavigateStudio}
              className={`w-full h-9 rounded-xl neural-btn-secondary text-xs font-medium flex items-center gap-2 cursor-pointer ${
                collapsed ? "justify-center px-0" : "px-3"
              }`}
              title="Return to Candidate Studio"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#60A5FA] shrink-0" />
              {!collapsed && <span className="truncate">Candidate Studio</span>}
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#02050E]/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full neural-sidebar-surface flex flex-col z-10">
            <div className="h-16 px-4 border-b border-[rgba(148,179,232,0.12)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] flex items-center justify-center">
                  <span className="w-2 h-2 rounded-full bg-[#E5C158]" />
                </div>
                <span className="text-sm font-semibold text-[#F4F7FC]">AI Recruiter Pro</span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-[#A2AEC1] hover:text-[#F4F7FC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderLinks(false, onCloseMobile)}
            {onNavigateStudio && (
              <div className="p-3 border-t border-[rgba(148,179,232,0.12)]">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateStudio();
                    onCloseMobile();
                  }}
                  className="w-full h-10 rounded-xl neural-btn-secondary text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Return to Candidate Studio</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

export interface AlertSummaryItem {
  id: string;
  label: string;
  detail: string;
  severity: "warning" | "critical" | "info";
}

export function AdminNeuralTopbar({
  currentUser,
  pageTitle,
  globalSearch,
  onGlobalSearchChange,
  loading,
  systemHealthy,
  alerts,
  onRefresh,
  onOpenMobileNav,
  onSelectSection,
  onNavigateStudio,
  onLogout
}: {
  currentUser: UserProfile;
  pageTitle: string;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  loading: boolean;
  systemHealthy: boolean;
  alerts: AlertSummaryItem[];
  onRefresh: () => void;
  onOpenMobileNav: () => void;
  onSelectSection: (id: AdminSectionId) => void;
  onNavigateStudio?: () => void;
  onLogout?: () => void;
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="sticky top-0 z-20 neural-topbar-surface px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      {/* Left: Mobile Trigger + Breadcrumbs + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open admin menu"
          className="md:hidden p-2 rounded-xl neural-btn-secondary cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono text-[#6E7F9B]">
            <span>Admin Console</span>
            <ChevronRight className="h-3 w-3" />
            <span className="text-[#A2AEC1] truncate">{pageTitle}</span>
          </div>
          <h1 className="text-sm sm:text-base font-semibold text-[#F4F7FC] tracking-tight truncate">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Center/Right: Global Search + System Indicator + Alerts + Refresh + Admin Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden lg:block relative">
          <Search className="h-3.5 w-3.5 text-[#6E7F9B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Global admin search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search users, logs, models..."
            className="h-9 w-56 xl:w-68 pl-8 pr-3 rounded-xl neural-input text-xs"
          />
        </div>

        <div
          className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[rgba(15,26,45,0.72)] border border-[rgba(148,179,232,0.16)] text-[11px] font-mono"
          title="Live backend & SQLite status"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              systemHealthy
                ? "bg-[#34D399] shadow-[0_0_8px_#34D399]"
                : "bg-[#E5C158] shadow-[0_0_8px_#E5C158]"
            }`}
          />
          <span className="text-[#A2AEC1]">{systemHealthy ? "Systems Nominal" : "Attention"}</span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh Console"
          className="h-9 px-3 rounded-xl neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#60A5FA] ${loading ? "animate-spin" : ""}`} />
          <span className="hidden xl:inline">Refresh</span>
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Security notifications"
            onClick={() => setNotifOpen((p) => !p)}
            className="relative h-9 w-9 rounded-xl neural-btn-secondary flex items-center justify-center cursor-pointer"
          >
            <Bell className="h-4 w-4 text-[#A2AEC1]" />
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#E5C158] text-[#050914] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {alerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 neural-glass rounded-2xl p-4 space-y-2.5 z-40">
              <div className="flex items-center justify-between border-b border-[rgba(148,179,232,0.12)] pb-2">
                <span className="text-xs font-medium text-[#F4F7FC]">Security &amp; Operations Feed</span>
                <span className="text-[11px] font-mono text-[#6E7F9B]">{alerts.length} active</span>
              </div>
              {alerts.length === 0 ? (
                <p className="text-xs text-[#6E7F9B] font-mono py-2">No active security warnings.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {alerts.map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded-xl bg-[rgba(5,9,20,0.65)] border border-[rgba(148,179,232,0.12)] space-y-0.5"
                    >
                      <span
                        className={`text-[11px] font-mono font-medium ${
                          a.severity === "critical"
                            ? "text-[#F87171]"
                            : a.severity === "warning"
                              ? "text-[#E5C158]"
                              : "text-[#60A5FA]"
                        }`}
                      >
                        {a.label}
                      </span>
                      <p className="text-[11px] text-[#A2AEC1]">{a.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Admin Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            aria-label="Admin profile menu"
            onClick={() => setProfileOpen((p) => !p)}
            className="h-9 pl-2 pr-3 rounded-xl neural-btn-secondary flex items-center gap-2 cursor-pointer"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#6488EA] text-[#F4F7FC] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
              {(currentUser.name || "A").slice(0, 1).toUpperCase()}
            </div>
            <div className="hidden sm:block text-left min-w-0">
              <span className="text-xs font-medium text-[#F4F7FC] block max-w-[120px] truncate">
                {currentUser.name}
              </span>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 neural-glass rounded-2xl p-3 space-y-2 z-40">
              <div className="px-2 py-1.5 border-b border-[rgba(148,179,232,0.12)]">
                <p className="text-xs font-medium text-[#F4F7FC] truncate">{currentUser.email}</p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-mono neural-gold-pill">
                  {currentUser.roleTitle || currentUser.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectSection("my_security");
                  setProfileOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-[#A2AEC1] hover:text-[#F4F7FC] hover:bg-[rgba(255,255,255,0.05)] flex items-center gap-2 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>My MFA &amp; Step-Up</span>
              </button>
              {onNavigateStudio && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateStudio();
                    setProfileOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-[#A2AEC1] hover:text-[#F4F7FC] hover:bg-[rgba(255,255,255,0.05)] flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Candidate Studio</span>
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setProfileOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-[#F87171] hover:bg-[rgba(248,113,113,0.10)] flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
