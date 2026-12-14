import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  MapPin,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Bookmark,
  Zap,
  FileCheck,
  Plus,
  Trash2,
  X
} from "lucide-react";
import { JobApplication, SavedSTARStory, UserProfile } from "../types";
import { COMPANY_PRESETS } from "../data/companyRoles";
import { apiFetch } from "../lib/api";
import { useEscapeClose } from "../hooks/useEscapeClose";
import { formatDisplayDate } from "../lib/dateUtils";
import { NeuralSegmentedTabs } from "./neural/NeuralPrimitives";

interface JobsExplorerProps {
  applications: JobApplication[];
  initialSearchQuery?: string;
  onPracticeJob: (company: string, role: string, jdText: string) => void;
  onAuditResumeForJob?: (role: string, jdText: string) => void;
  onOpenApplyModal?: (job: JobApplication) => void;
  onApplicationSubmitted?: (newApp: JobApplication) => void;
  onApplicationStatusChange?: (id: string, status: JobApplication["status"]) => void;
  onApplicationDeleted?: (id: string) => void;
  savedStarStories?: SavedSTARStory[];
  currentUser?: UserProfile | null;
}

const APPLICATION_STATUS_OPTIONS: JobApplication["status"][] = [
  "Submitted",
  "Screening",
  "Interview Scheduled",
  "Offered",
  "Closed"
];

export default function JobsExplorer({
  applications,
  initialSearchQuery = "",
  onPracticeJob,
  onAuditResumeForJob,
  onApplicationSubmitted,
  onApplicationStatusChange,
  onApplicationDeleted,
  currentUser = null
}: JobsExplorerProps) {
  const [activeSubTab, setActiveSubTab] = useState<"templates" | "tracker">("templates");
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedSector, setSelectedSector] = useState("all");
  const [trackerStatusFilter, setTrackerStatusFilter] = useState<"all" | JobApplication["status"]>("all");
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSearchQuery !== undefined) {
      setSearchQuery(initialSearchQuery);
      if (initialSearchQuery.trim()) {
        setActiveSubTab("templates");
      }
    }
  }, [initialSearchQuery]);

  // Honest Manual Application Log Modal
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logCompany, setLogCompany] = useState("");
  const [logRole, setLogRole] = useState("");
  const [logCategory, setLogCategory] = useState("Engineering");
  const [logStatus, setLogStatus] = useState<JobApplication["status"]>("Submitted");
  const [logNotes, setLogNotes] = useState("");
  const [logError, setLogError] = useState("");
  const [trackerActionError, setTrackerActionError] = useState("");
  const [isSavingLog, setIsSavingLog] = useState(false);

  useEscapeClose(isLogModalOpen, () => setIsLogModalOpen(false));

  const sectors = [
    { id: "all", label: "All Tracks" },
    { id: "Engineering", label: "Engineering" },
    { id: "Product", label: "Product & Design" },
    { id: "Systems", label: "Systems & DevOps" },
    { id: "Security", label: "Security & Trust" }
  ];

  const practiceTemplates = useMemo(() => {
    return COMPANY_PRESETS.flatMap((comp) =>
      comp.roles.map((role, idx) => {
        const lowerRole = role.title.toLowerCase();
        const category = lowerRole.includes("security")
          ? "Security"
          : lowerRole.includes("product") || lowerRole.includes("design")
          ? "Product"
          : lowerRole.includes("infra") || lowerRole.includes("sre") || lowerRole.includes("distributed")
          ? "Systems"
          : "Engineering";

        return {
          id: `${comp.id}-${idx}`,
          companyId: comp.id,
          companyName: comp.name,
          industryContext: comp.industry,
          roleTitle: role.title,
          roleCategory: role.category || category,
          category,
          department: role.category || "Software Engineering",
          location: "Practice Scenario",
          jdFullText: role.text
        };
      })
    );
  }, []);

  const filteredTemplates = practiceTemplates.filter((tmpl) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      tmpl.companyName.toLowerCase().includes(q) ||
      tmpl.roleTitle.toLowerCase().includes(q) ||
      tmpl.industryContext.toLowerCase().includes(q);

    const matchesSector =
      selectedSector === "all" || tmpl.category.toLowerCase() === selectedSector.toLowerCase();

    return matchesSearch && matchesSector;
  });

  const handleToggleBookmark = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setBookmarkedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const openLogModal = (prefill?: { company?: string; role?: string; category?: string }) => {
    setLogCompany(prefill?.company || "");
    setLogRole(prefill?.role || "");
    setLogCategory(prefill?.category || "Engineering");
    setLogStatus("Submitted");
    setLogNotes("");
    setLogError("");
    setIsLogModalOpen(true);
  };

  const handleSaveApplicationLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logCompany.trim() || !logRole.trim()) {
      setLogError("Company name and role title are required.");
      return;
    }

    setIsSavingLog(true);
    setLogError("");
    try {
      const res = await apiFetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: logCompany.trim(),
          role: logRole.trim(),
          roleCategory: logCategory,
          applicantName: currentUser?.name || "Candidate",
          applicantEmail: currentUser?.email || "candidate@example.com",
          status: logStatus,
          notes: logNotes.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || data?.message || "Failed to save application.");
      }

      const persisted = data?.application;
      const newApp: JobApplication = {
        id: persisted?.id || `app-${Date.now()}`,
        timestamp: persisted?.appliedAt || new Date().toISOString(),
        companyId: logCompany.trim().toLowerCase().replace(/[^a-z0-9]+/g, ""),
        companyName: persisted?.company || logCompany.trim(),
        roleTitle: persisted?.role || logRole.trim(),
        roleCategory: persisted?.roleCategory || logCategory,
        applicantName: persisted?.applicantName || currentUser?.name || "Candidate",
        applicantEmail: persisted?.applicantEmail || currentUser?.email || "",
        coverLetter: "",
        status: persisted?.status || logStatus,
        appliedSlot: "Manual Tracker",
        screeningFeedback: persisted?.notes || logNotes.trim(),
        matchScore: 0
      };

      onApplicationSubmitted?.(newApp);
      setIsLogModalOpen(false);
      setActiveSubTab("tracker");
      setExpandedId(newApp.id);
    } catch (err: any) {
      setLogError(err?.message || "Unable to save application record.");
    } finally {
      setIsSavingLog(false);
    }
  };

  const handleUpdateTrackedStatus = async (appId: string, nextStatus: JobApplication["status"]) => {
    setTrackerActionError("");
    try {
      const res = await apiFetch(`/api/applications/${encodeURIComponent(appId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setTrackerActionError(err?.error?.message || "Failed to update application status.");
        return;
      }
      onApplicationStatusChange?.(appId, nextStatus);
    } catch {
      setTrackerActionError("Network error while updating application status.");
    }
  };

  const handleDeleteTrackedApplication = async (appId: string) => {
    setTrackerActionError("");
    try {
      const res = await apiFetch(`/api/applications/${encodeURIComponent(appId)}`, {
        method: "DELETE"
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setTrackerActionError(err?.error?.message || "Failed to delete application.");
        return;
      }
      onApplicationDeleted?.(appId);
    } catch {
      setTrackerActionError("Network error while removing application.");
    }
  };

  const getCompanyLogo = (companyName: string) => {
    return {
      char: companyName.charAt(0).toUpperCase() || "J"
    };
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      {trackerActionError && (
        <div role="alert" className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
          {trackerActionError}
        </div>
      )}
      <div className="bento-card relative overflow-hidden p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div className="space-y-1">
          <span className="text-xs font-mono text-[var(--accent-ink)] block">
            Role prep &amp; application tracker
          </span>
          <h2
            className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Practice Role Templates &amp; Application Tracker
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Select engineering role descriptions to launch targeted mock interviews, or log external applications locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NeuralSegmentedTabs
            layoutId="jobs-sub-tabs"
            activeId={activeSubTab}
            onChange={setActiveSubTab}
            options={[
              { id: "templates", label: "Prep Templates", count: filteredTemplates.length, icon: Briefcase },
              {
                id: "tracker",
                label: "My Tracker",
                count: applications.length > 0 ? applications.length : undefined,
                icon: CheckCircle2
              }
            ]}
          />

          <button
            type="button"
            onClick={() => openLogModal()}
            className="h-9 px-3.5 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Log Application</span>
          </button>
        </div>
      </div>

      {activeSubTab === "templates" ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 bento-card p-4">
            <div className="md:col-span-8 relative">
              <Search className="absolute inset-y-0 left-3 h-4 w-4 text-[var(--text-muted)] my-auto pointer-events-none" strokeWidth={1.5} />
              <input
                type="text"
                aria-label="Search role templates"
                placeholder="Search role templates by company or keyword"
                className="w-full surface-input rounded-lg h-9 pl-9 pr-9 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery.trim() && (
                <button
                  type="button"
                  aria-label="Clear search filter"
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-2.5 my-auto h-6 w-6 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
              )}
            </div>

            <div className="md:col-span-4">
              <select
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value)}
                className="w-full surface-input rounded-lg h-9 px-3 text-xs cursor-pointer"
              >
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredTemplates.length > 0 ? (
              filteredTemplates.map((job) => {
                const isBookmarked = bookmarkedIds.includes(job.id);
                const isExpanded = expandedId === job.id;
                const logoInfo = getCompanyLogo(job.companyName);

                return (
                  <div
                    key={job.id}
                    className={`bento-card neural-card-interactive overflow-hidden ${
                      isExpanded ? "border-[var(--accent)]" : ""
                    }`}
                  >
                    <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex gap-4 items-center min-w-0 flex-1">
                        <span className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center text-sm font-mono font-medium text-[var(--accent-ink)] shrink-0 select-none">
                          {logoInfo.char}
                        </span>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h4 className="text-sm font-medium text-[var(--text-primary)] tracking-tight truncate max-w-[280px]">
                              {job.roleTitle}
                            </h4>
                            <span className="text-xs text-[var(--accent-ink)] font-mono">
                              {job.companyName}
                            </span>
                            <span className="text-xs text-[var(--text-muted)] font-mono">
                              · Sample JD
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] font-mono">
                            <span>{job.department}</span>
                            <span>·</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                              {job.location}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-center">
                        <button
                          type="button"
                          onClick={() => onPracticeJob(job.companyName, job.roleTitle, job.jdFullText || "")}
                          className="h-8 px-3 btn-primary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                        >
                          <Zap className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Practice Mock</span>
                        </button>

                        {onAuditResumeForJob && (
                          <button
                            type="button"
                            onClick={() => onAuditResumeForJob(job.roleTitle, job.jdFullText || "")}
                            className="h-8 px-3 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                          >
                            <FileCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Audit Resume</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            openLogModal({
                              company: job.companyName,
                              role: job.roleTitle,
                              category: job.roleCategory
                            })
                          }
                          className="h-8 px-3 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Track Application</span>
                        </button>

                        <button
                          type="button"
                          aria-label={isBookmarked ? "Remove bookmark" : "Bookmark template"}
                          onClick={(e) => handleToggleBookmark(job.id, e)}
                          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                            isBookmarked
                              ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--accent-ink)]"
                              : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? "currentColor" : "none"} strokeWidth={1.5} />
                        </button>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? "Collapse role description" : "Expand role description"}
                          onClick={() => setExpandedId(isExpanded ? null : job.id)}
                          className="p-2 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-150 ${isExpanded ? "rotate-180" : ""}`}
                            strokeWidth={1.5}
                          />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-5 pt-3 border-t border-[var(--border-hairline)] bg-[var(--bg-app)] space-y-2 animate-slide-up">
                        <h5 className="text-xs font-mono text-[var(--text-muted)]">
                          Sample job description context
                        </h5>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                          {job.jdFullText}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center bento-card space-y-2">
                <h4 className="text-sm font-medium text-[var(--text-primary)]">No matching role templates</h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Adjust your search filter or log a custom application directly.
                </p>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Manual Application Tracker */
        <div className="space-y-5 animate-fade-in">
          <div className="bento-card relative overflow-hidden p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="neural-pathway-accent-line" />
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] text-[var(--accent-ink)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                <FileCheck className="h-5 w-5" strokeWidth={1.5} />
              </span>
              <div>
                <h4
                  className="text-sm font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Personal Application Log
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Track external job applications manually and launch practice interviews per role.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono">
              <div className="text-center bg-[var(--bg-app)] border border-[var(--border-hairline)] px-3.5 py-2 rounded-lg">
                <span className="text-[var(--text-muted)] text-xs block">Tracked</span>
                <span className="text-base font-medium text-[var(--text-primary)] tabular-nums">{applications.length}</span>
              </div>
              <div className="text-center bg-[var(--bg-app)] border border-[var(--border-hairline)] px-3.5 py-2 rounded-lg">
                <span className="text-[var(--text-muted)] text-xs block">Interviews</span>
                <span className="text-base font-medium text-[var(--accent-ink)] tabular-nums">
                  {applications.filter((a) => a.status === "Interview Scheduled").length}
                </span>
              </div>
            </div>
          </div>

          {/* Stage Filter Strip */}
          {applications.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter tracked applications by stage">
              {(["all", ...APPLICATION_STATUS_OPTIONS] as const).map((statusOpt) => {
                const count =
                  statusOpt === "all"
                    ? applications.length
                    : applications.filter((a) => (a.status || "Submitted") === statusOpt).length;
                const isSelected = trackerStatusFilter === statusOpt;
                return (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setTrackerStatusFilter(statusOpt)}
                    className={`h-8 px-3 rounded-lg text-xs font-mono transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium"
                        : "bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span>{statusOpt === "all" ? "All" : statusOpt}</span>
                    <span className="tabular-nums opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-3">
            {applications.filter((app) => trackerStatusFilter === "all" || (app.status || "Submitted") === trackerStatusFilter).length > 0 ? (
              applications
                .filter((app) => trackerStatusFilter === "all" || (app.status || "Submitted") === trackerStatusFilter)
                .map((app) => {
                const logoInfo = getCompanyLogo(app.companyName);
                const isExpanded = expandedId === app.id;

                return (
                  <div
                    key={app.id}
                    className={`bento-card overflow-hidden ${
                      isExpanded ? "border-[var(--accent)]" : ""
                    }`}
                  >
                    <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex gap-3.5 items-center min-w-0">
                        <span className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center text-sm font-mono font-medium text-[var(--text-primary)] shrink-0 select-none">
                          {logoInfo.char}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <h4 className="text-sm font-medium text-[var(--text-primary)] truncate max-w-[260px]">
                            {app.roleTitle}
                          </h4>
                          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] font-mono">
                            <span className="text-[var(--accent-ink)]">{app.companyName}</span>
                            <span>·</span>
                            <span>{app.timestamp ? formatDisplayDate(app.timestamp, "Saved") : "Saved"}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        <select
                          aria-label={`Update status for ${app.roleTitle}`}
                          value={app.status || "Submitted"}
                          onChange={(e) => handleUpdateTrackedStatus(app.id, e.target.value as JobApplication["status"])}
                          className="surface-input rounded-lg px-2.5 h-8 text-xs font-mono cursor-pointer"
                        >
                          {APPLICATION_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            onPracticeJob(app.companyName, app.roleTitle, app.jdFullText || app.screeningFeedback || "")
                          }
                          className="h-8 px-3 btn-primary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                        >
                          <Zap className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Practice</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete application for ${app.roleTitle}`}
                          onClick={() => handleDeleteTrackedApplication(app.id)}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--negative)] transition-colors cursor-pointer"
                          title="Delete Tracked Application"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label="Toggle application notes"
                          onClick={() => setExpandedId(isExpanded ? null : app.id)}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            strokeWidth={1.5}
                          />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-4 pt-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-app)]">
                        <p className="text-xs text-[var(--text-secondary)]">
                          {app.screeningFeedback || "No notes recorded yet for this application."}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center bento-card space-y-3">
                <h4 className="text-sm font-medium text-[var(--text-primary)]">No Applications Logged Yet</h4>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                  Track external applications you submit so you can launch targeted prep sessions per role.
                </p>
                <button
                  type="button"
                  onClick={() => openLogModal()}
                  className="h-9 px-4 btn-primary rounded-lg text-xs font-medium cursor-pointer"
                >
                  Log First Application
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Application Log Modal */}
      {isLogModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#02050c]/80 backdrop-blur-md animate-fade-in"
          onClick={() => setIsLogModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-application-modal-title"
            className="liquid-glass-strong relative overflow-hidden max-w-md w-full rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="neural-pathway-accent-line" />
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <div>
                <h3
                  id="log-application-modal-title"
                  className="text-base font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Log External Application
                </h3>
                <p className="text-xs text-[var(--text-muted)]">Saved locally to your SQLite workspace tracker.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsLogModalOpen(false)}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSaveApplicationLog} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="log-app-company" className="text-xs text-[var(--text-secondary)] font-mono">Company *</label>
                <input
                  id="log-app-company"
                  type="text"
                  required
                  value={logCompany}
                  onChange={(e) => setLogCompany(e.target.value)}
                  placeholder="e.g. Stripe"
                  className="w-full surface-input rounded-lg px-3 h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="log-app-role" className="text-xs text-[var(--text-secondary)] font-mono">Role title *</label>
                <input
                  id="log-app-role"
                  type="text"
                  required
                  value={logRole}
                  onChange={(e) => setLogRole(e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  className="w-full surface-input rounded-lg px-3 h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="log-app-category" className="text-xs text-[var(--text-secondary)] font-mono">Category</label>
                  <select
                    id="log-app-category"
                    value={logCategory}
                    onChange={(e) => setLogCategory(e.target.value)}
                    className="w-full surface-input rounded-lg px-3 h-9 text-xs"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Systems">Systems</option>
                    <option value="Product">Product</option>
                    <option value="Security">Security</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="log-app-status" className="text-xs text-[var(--text-secondary)] font-mono">Status</label>
                  <select
                    id="log-app-status"
                    value={logStatus}
                    onChange={(e) => setLogStatus(e.target.value as JobApplication["status"])}
                    className="w-full surface-input rounded-lg px-3 h-9 text-xs"
                  >
                    {APPLICATION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="log-app-notes" className="text-xs text-[var(--text-secondary)] font-mono">Notes / referral / link</label>
                <textarea
                  id="log-app-notes"
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Optional recruiter contact, job posting link, or prep focus"
                  className="w-full surface-input rounded-lg p-2.5 text-xs"
                />
              </div>

              {logError && (
                <div className="p-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs">
                  {logError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="flex-1 h-9 btn-secondary rounded-lg text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingLog}
                  className="flex-1 h-9 btn-primary rounded-lg text-xs font-medium cursor-pointer"
                >
                  {isSavingLog ? "Saving..." : "Save to Tracker"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
