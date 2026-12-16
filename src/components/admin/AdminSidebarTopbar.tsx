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
import { NeuralBrandMark } from "../neural/NeuralPrimitives";
import { useEscapeClose } from "../../hooks/useEscapeClose";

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
  useEscapeClose(mobileOpen, onCloseMobile);
  const groups: Array<AdminNavItem["group"]> = ["Operations", "Governance", "Intelligence", "Platform"];

  const renderLinks = (isCollapsed: boolean, closeDrawer?: () => void) => (
    <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
      {groups.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group} className="space-y-1">
            {!isCollapsed && (
              <div className="px-3 pb-1.5 text-[11.5px] font-medium text-[#8494B0]">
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
                  className={`w-full h-10 flex items-center gap-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                    isCollapsed ? "justify-center px-0" : "px-3.5"
                  } ${
                    isActive
                      ? "bg-[rgba(186,206,240,0.10)] text-[#F5F7FB] border border-[rgba(186,206,240,0.18)] font-medium"
                      : "text-[#A6B4CB] hover:text-[#F5F7FB] hover:bg-[rgba(255,255,255,0.045)] border border-transparent"
                  }`}
                >
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 ${isActive ? "text-[#7BB0FF]" : "text-[#8494B0]"}`}
                    strokeWidth={1.65}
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
          collapsed ? "w-[76px]" : "w-[268px]"
        }`}
      >
        {/* Brand Header */}
        <div className="h-[68px] px-4 border-b border-[rgba(186,206,240,0.09)] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#0b1327] border border-[rgba(186,206,240,0.16)] flex items-center justify-center shrink-0">
              <NeuralBrandMark size={18} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span
                  className="text-[14.5px] font-semibold text-[#F5F7FB] tracking-[-0.02em] block truncate"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  AI Recruiter Pro
                </span>
                <span className="text-[11.5px] text-[#8494B0] block truncate">
                  Admin Console
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-2 rounded-lg text-[#A6B4CB] hover:text-[#F5F7FB] hover:bg-[rgba(255,255,255,0.06)] cursor-pointer transition-colors shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Admin sections" className="flex-1 flex flex-col min-h-0">
          {renderLinks(collapsed)}
        </nav>

        {onNavigateStudio && (
          <div className="p-3.5 border-t border-[rgba(186,206,240,0.09)]">
            <button
              type="button"
              onClick={onNavigateStudio}
              className={`w-full h-10 rounded-xl neural-btn-secondary text-[13px] font-medium flex items-center gap-2.5 cursor-pointer ${
                collapsed ? "justify-center px-0" : "px-3.5"
              }`}
              title="Return to Candidate Studio"
            >
              <ArrowLeft className="h-4 w-4 text-[#7BB0FF] shrink-0" />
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
            <div className="h-[68px] px-4 border-b border-[rgba(186,206,240,0.09)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#0b1327] border border-[rgba(186,206,240,0.16)] flex items-center justify-center shrink-0">
                  <NeuralBrandMark size={18} />
                </div>
                <span
                  className="text-[14.5px] font-semibold text-[#F5F7FB]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  AI Recruiter Pro
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderLinks(false, onCloseMobile)}
            {onNavigateStudio && (
              <div className="p-4 border-t border-[rgba(186,206,240,0.09)]">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateStudio();
                    onCloseMobile();
                  }}
                  className="w-full h-10 rounded-xl neural-btn-secondary text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 text-[#7BB0FF]" />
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
  pageGroup,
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
  pageGroup?: string;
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

  useEscapeClose(notifOpen, () => setNotifOpen(false));
  useEscapeClose(profileOpen, () => setProfileOpen(false));

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="sticky top-0 z-20 neural-topbar-surface px-5 sm:px-8 lg:px-10 h-[68px] flex items-center justify-between gap-4">
      {/* Left: Mobile Trigger + Breadcrumbs + Page Title */}
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open admin menu"
          className="md:hidden h-10 w-10 rounded-xl neural-btn-secondary flex items-center justify-center cursor-pointer shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 space-y-0.5">
          <div className="hidden sm:flex items-center gap-1.5 text-[11.5px] text-[#8494B0]">
            <span>Admin Console</span>
            {pageGroup && (
              <>
                <ChevronRight className="h-3 w-3 opacity-60" />
                <span>{pageGroup}</span>
              </>
            )}
            <ChevronRight className="h-3 w-3 opacity-60" />
            <span className="text-[#A6B4CB] truncate">{pageTitle}</span>
          </div>
          <h1
            className="text-[16px] sm:text-[17.5px] font-semibold text-[#F5F7FB] tracking-[-0.02em] truncate leading-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Center/Right: Global Search + System Indicator + Alerts + Refresh + Admin Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
        <div className="hidden lg:block relative">
          <Search className="h-4 w-4 text-[#8494B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Global admin search"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search users, logs, models..."
            className="h-10 w-64 xl:w-76 pl-9 pr-3.5 rounded-xl neural-input text-[13px]"
          />
        </div>

        <span
          className={`hidden sm:inline-flex items-center text-xs font-medium whitespace-nowrap px-1 ${
            systemHealthy ? "text-[#34D399]" : "text-[#DFB95B]"
          }`}
          title="Live backend & SQLite status"
        >
          {systemHealthy ? "Systems Nominal" : "Attention"}
        </span>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh Console"
          className="h-10 px-3.5 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#7BB0FF] ${loading ? "animate-spin" : ""}`} />
          <span className="hidden xl:inline">Refresh</span>
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Security notifications"
            aria-expanded={notifOpen}
            onClick={() => setNotifOpen((p) => !p)}
            className="relative h-10 w-10 rounded-xl neural-btn-secondary flex items-center justify-center cursor-pointer"
          >
            <Bell className="h-4 w-4 text-[#A6B4CB]" />
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DFB95B] text-[#050914] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {alerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2.5 w-84 neural-glass rounded-2xl p-4 space-y-3 z-40">
              <div className="flex items-center justify-between border-b border-[rgba(186,206,240,0.10)] pb-2.5">
                <span className="text-[13px] font-medium text-[#F5F7FB]">Security &amp; Operations Feed</span>
                <span className="text-xs font-mono text-[#8494B0] tabular-nums">{alerts.length} active</span>
              </div>
              {alerts.length === 0 ? (
                <p className="text-[13px] text-[#8494B0] py-2">No active security warnings.</p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {alerts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(a.id === "mfa" ? "my_security" : "security");
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-3 rounded-xl bg-[rgba(5,9,20,0.68)] border border-[rgba(186,206,240,0.10)] hover:border-[rgba(123,176,255,0.34)] space-y-1 cursor-pointer transition-colors"
                    >
                      <span
                        className={`text-xs font-medium block ${
                          a.severity === "critical"
                            ? "text-[#F87171]"
                            : a.severity === "warning"
                              ? "text-[#DFB95B]"
                              : "text-[#7BB0FF]"
                        }`}
                      >
                        {a.label}
                      </span>
                      <p className="text-xs text-[#A6B4CB] leading-relaxed">{a.detail}</p>
                    </button>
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
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((p) => !p)}
            className="h-10 pl-2.5 pr-3.5 rounded-xl neural-btn-secondary flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#6488EA] text-[#F5F7FB] text-[11px] font-semibold flex items-center justify-center shrink-0">
              {(currentUser.name || "A").slice(0, 1).toUpperCase()}
            </div>
            <div className="hidden sm:block text-left min-w-0">
              <span className="text-[13px] font-medium text-[#F5F7FB] block max-w-[130px] truncate">
                {currentUser.name}
              </span>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2.5 w-68 neural-glass rounded-2xl p-3.5 space-y-2 z-40">
              <div className="px-2.5 py-2 border-b border-[rgba(186,206,240,0.10)] space-y-0.5">
                <p className="text-[13px] font-medium text-[#F5F7FB] truncate">{currentUser.email}</p>
                <span className="inline-block text-xs text-[#DFB95B]">
                  {currentUser.roleTitle || currentUser.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectSection("my_security");
                  setProfileOpen(false);
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-[13px] text-[#A6B4CB] hover:text-[#F5F7FB] hover:bg-[rgba(255,255,255,0.05)] flex items-center gap-2.5 cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-[#7BB0FF]" />
                <span>My MFA &amp; Step-Up</span>
              </button>
              {onNavigateStudio && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateStudio();
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-[13px] text-[#A6B4CB] hover:text-[#F5F7FB] hover:bg-[rgba(255,255,255,0.05)] flex items-center gap-2.5 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 text-[#7BB0FF]" />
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
                  className="w-full px-3 py-2.5 rounded-xl text-left text-[13px] text-[#F87171] hover:bg-[rgba(248,113,113,0.10)] flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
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
