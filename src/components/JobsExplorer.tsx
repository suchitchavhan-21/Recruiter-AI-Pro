import React, { useMemo, useState } from "react";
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
  X
} from "lucide-react";
import { JobApplication, SavedSTARStory, UserProfile } from "../types";
import { COMPANY_PRESETS } from "../data/companyRoles";
import { apiFetch } from "../lib/api";
import { useEscapeClose } from "../hooks/useEscapeClose";

interface JobsExplorerProps {
  applications: JobApplication[];
  onPracticeJob: (company: string, role: string, jdText: string) => void;
  onOpenApplyModal?: (job: JobApplication) => void;
  onApplicationSubmitted?: (newApp: JobApplication) => void;
  onApplicationStatusChange?: (id: string, status: JobApplication["status"]) => void;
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
  onPracticeJob,
  onApplicationSubmitted,
  onApplicationStatusChange,
  currentUser = null
}: JobsExplorerProps) {
  const [activeSubTab, setActiveSubTab] = useState<"templates" | "tracker">("templates");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSector, setSelectedSector] = useState("all");
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Honest Manual Application Log Modal
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logCompany, setLogCompany] = useState("");
  const [logRole, setLogRole] = useState("");
  const [logCategory, setLogCategory] = useState("Engineering");
  const [logStatus, setLogStatus] = useState<JobApplication["status"]>("Submitted");
  const [logNotes, setLogNotes] = useState("");
  const [logError, setLogError] = useState("");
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
    try {
      const res = await apiFetch(`/api/applications/${encodeURIComponent(appId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        onApplicationStatusChange?.(appId, nextStatus);
      }
    } catch {
      // Retain existing status if offline
    }
  };

  const getCompanyLogo = (companyName: string) => {
    const logos: Record<string, { char: string; bg: string }> = {
      Google: { char: "G", bg: "from-blue-500 via-red-500 to-yellow-500 text-white" },
      Stripe: { char: "S", bg: "from-indigo-500 to-purple-600 text-white" },
      Netflix: { char: "N", bg: "from-red-600 to-red-800 text-white" },
      Meta: { char: "M", bg: "from-blue-600 to-indigo-500 text-white" },
      OpenAI: { char: "O", bg: "from-teal-600 to-emerald-500 text-white" },
      Amazon: { char: "A", bg: "from-amber-500 to-orange-600 text-white" },
      Apple: { char: "A", bg: "from-stone-700 to-stone-900 text-slate-100" },
      Microsoft: { char: "M", bg: "from-sky-500 to-blue-600 text-white" }
    };
    return logos[companyName] || { char: companyName.charAt(0).toUpperCase() || "J", bg: "from-slate-700 to-slate-800 text-slate-300" };
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/60 dark:border-white/10 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="glass-pill px-2.5 py-0.5 text-[#6D5EF8] text-[9px] font-bold font-mono uppercase tracking-wider">
              Role Prep & Personal CRM
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight font-sans">
            Practice Role Templates & Application Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select sample engineering role descriptions to launch targeted mock interviews, or log your real external applications in SQLite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-dock p-1.5 rounded-2xl flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSubTab("templates")}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === "templates"
                  ? "bg-[#6D5EF8] text-white shadow-md"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Prep Templates</span>
              <span className="ml-1 text-[9px] font-mono font-extrabold bg-black/20 dark:bg-white/10 px-1.5 py-0.5 rounded-md text-inherit">
                {filteredTemplates.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab("tracker")}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === "tracker"
                  ? "bg-[#6D5EF8] text-white shadow-md"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>My Tracker</span>
              {applications.length > 0 && (
                <span
                  className={`ml-1 text-[9px] font-mono font-extrabold px-1.5 py-0.5 rounded-md ${
                    activeSubTab === "tracker" ? "bg-white text-[#6D5EF8]" : "bg-[#6D5EF8]/20 text-[#6D5EF8]"
                  }`}
                >
                  {applications.length}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => openLogModal()}
            className="px-3.5 py-2 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Log Application</span>
          </button>
        </div>
      </div>

      {activeSubTab === "templates" ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 glass-panel p-4 rounded-2xl shadow-md">
            <div className="md:col-span-8 relative">
              <Search className="absolute inset-y-0 left-3 h-4 w-4 text-slate-400 my-auto pointer-events-none" />
              <input
                type="text"
                placeholder="Search sample role templates by company, role keyword, or track..."
                className="w-full glass-input rounded-xl py-2.5 pl-9 pr-4 text-xs text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value)}
                className="w-full glass-input text-slate-800 dark:text-slate-200 rounded-xl py-2.5 px-3 text-xs cursor-pointer"
              >
                {sectors.map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {filteredTemplates.length > 0 ? (
              filteredTemplates.map((job) => {
                const isBookmarked = bookmarkedIds.includes(job.id);
                const isExpanded = expandedId === job.id;
                const logoInfo = getCompanyLogo(job.companyName);

                return (
                  <div
                    key={job.id}
                    className={`glass-card-hover rounded-2xl transition-all overflow-hidden ${
                      isExpanded ? "ring-2 ring-[#6D5EF8]/50 shadow-xl" : ""
                    }`}
                  >
                    <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex gap-4 items-center min-w-0 flex-1">
                        <span
                          className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${logoInfo.bg} flex items-center justify-center text-sm font-black text-white shrink-0 select-none shadow-md`}
                        >
                          {logoInfo.char}
                        </span>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white tracking-tight leading-none truncate max-w-[280px]">
                              {job.roleTitle}
                            </h4>
                            <span className="text-[10px] text-[#6D5EF8] font-mono font-bold glass-pill px-2 py-0.5">
                              {job.companyName}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 text-[8px] font-mono font-bold uppercase tracking-wider">
                              Sample Prep JD
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400 font-mono">
                            <span className="text-slate-500 font-medium">{job.department}</span>
                            <span className="text-slate-700">•</span>
                            <span className="flex items-center gap-1 text-slate-400">
                              <MapPin className="h-3 w-3 text-slate-500" />
                              {job.location}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-center">
                        <button
                          type="button"
                          onClick={() => onPracticeJob(job.companyName, job.roleTitle, job.jdFullText || "")}
                          className="px-3.5 py-2 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-xl text-[10.5px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          <span>Practice Mock</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openLogModal({
                              company: job.companyName,
                              role: job.roleTitle,
                              category: job.roleCategory
                            })
                          }
                          className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 rounded-xl text-[10.5px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Track Application</span>
                        </button>

                        <button
                          type="button"
                          aria-label={isBookmarked ? "Remove bookmark" : "Bookmark template"}
                          onClick={(e) => handleToggleBookmark(job.id, e)}
                          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                            isBookmarked
                              ? "bg-[#6D5EF8]/10 border-[#6D5EF8] text-[#6D5EF8]"
                              : "bg-[#09090B] border-[#27272A] text-slate-500 hover:text-slate-300"
                          }`}
                        >
                          <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? "currentColor" : "none"} />
                        </button>

                        <button
                          type="button"
                          aria-label={isExpanded ? "Collapse role description" : "Expand role description"}
                          onClick={() => setExpandedId(isExpanded ? null : job.id)}
                          className="p-2 bg-[#09090B] border border-[#27272A] rounded-xl text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                        >
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-5 pt-3 border-t border-[#27272A]/50 bg-[#09090B]/30 space-y-2 animate-slide-up">
                        <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
                          Sample Job Description Context
                        </h5>
                        <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line font-sans">
                          {job.jdFullText}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center bg-[#111827] border border-[#27272A] rounded-[24px] space-y-2">
                <h4 className="text-xs font-bold text-white">No Matching Role Templates</h4>
                <p className="text-[10.5px] text-slate-500">Adjust your search filter or log a custom application directly.</p>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Manual Application Tracker */
        <div className="space-y-5 animate-fade-in">
          <div className="bg-[#111827] border border-[#27272A] p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-indigo-500/10 text-[#6D5EF8] border border-indigo-500/20 flex items-center justify-center select-none shrink-0">
                <FileCheck className="h-5 w-5" />
              </span>
              <div>
                <h4 className="text-xs font-bold text-white font-sans">Personal Application Log</h4>
                <p className="text-[10px] text-slate-400">
                  Track external job applications manually and launch practice interviews per role.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="text-center bg-[#09090B] border border-[#27272A] px-3 py-1.5 rounded-lg">
                <span className="text-slate-500 text-[9px] block">TRACKED</span>
                <span className="text-sm font-extrabold text-white">{applications.length}</span>
              </div>
              <div className="text-center bg-[#09090B] border border-[#27272A] px-3 py-1.5 rounded-lg">
                <span className="text-slate-500 text-[9px] block">INTERVIEWS</span>
                <span className="text-sm font-extrabold text-[#6D5EF8]">
                  {applications.filter((a) => a.status === "Interview Scheduled").length}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            {applications.length > 0 ? (
              applications.map((app) => {
                const logoInfo = getCompanyLogo(app.companyName);
                const isExpanded = expandedId === app.id;

                return (
                  <div
                    key={app.id}
                    className={`bg-[#111827] border rounded-[18px] transition-all overflow-hidden ${
                      isExpanded ? "border-[#6D5EF8]" : "border-[#27272A]"
                    }`}
                  >
                    <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex gap-4 items-center min-w-0">
                        <span
                          className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${logoInfo.bg} flex items-center justify-center text-xs font-black shrink-0 select-none shadow-md`}
                        >
                          {logoInfo.char}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <h4 className="text-xs font-bold text-white truncate max-w-[260px] font-sans">{app.roleTitle}</h4>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                            <span className="font-semibold text-indigo-400">{app.companyName}</span>
                            <span>•</span>
                            <span className="text-slate-500">
                              {app.timestamp ? new Date(app.timestamp).toLocaleDateString() : "Saved"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        <select
                          aria-label={`Update status for ${app.roleTitle}`}
                          value={app.status || "Submitted"}
                          onChange={(e) => handleUpdateTrackedStatus(app.id, e.target.value as JobApplication["status"])}
                          className="bg-[#09090B] border border-[#27272A] text-slate-200 rounded-lg px-2.5 py-1 text-[10px] font-mono cursor-pointer"
                        >
                          {APPLICATION_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onPracticeJob(app.companyName, app.roleTitle, app.jdFullText || app.screeningFeedback || "")}
                          className="px-3 py-1.5 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Zap className="h-3 w-3" />
                          <span>Practice</span>
                        </button>

                        <button
                          type="button"
                          aria-label="Toggle application notes"
                          onClick={() => setExpandedId(isExpanded ? null : app.id)}
                          className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-4 pt-2 border-t border-[#27272A]/40 bg-[#09090B]/30">
                        <p className="text-[11px] text-slate-300 font-sans">
                          {app.screeningFeedback || "No notes recorded yet for this application."}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center bg-[#111827] border border-[#27272A] rounded-[24px] space-y-3">
                <h4 className="text-xs font-bold text-white">No Applications Logged Yet</h4>
                <p className="text-[10.5px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Track external applications you submit so you can launch targeted prep sessions per role.
                </p>
                <button
                  type="button"
                  onClick={() => openLogModal()}
                  className="px-4 py-2 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setIsLogModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-application-modal-title"
            className="bg-[#111827] border border-[#27272A] max-w-md w-full rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
              <div>
                <h3 id="log-application-modal-title" className="text-sm font-bold text-white">Log External Application</h3>
                <p className="text-[10px] text-slate-400">Saved locally to your SQLite workspace tracker.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsLogModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveApplicationLog} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase font-mono">Company *</label>
                <input
                  type="text"
                  required
                  value={logCompany}
                  onChange={(e) => setLogCompany(e.target.value)}
                  placeholder="e.g. Stripe"
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-200 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase font-mono">Role Title *</label>
                <input
                  type="text"
                  required
                  value={logRole}
                  onChange={(e) => setLogRole(e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-200 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase font-mono">Category</label>
                  <select
                    value={logCategory}
                    onChange={(e) => setLogCategory(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] text-slate-200 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Systems">Systems</option>
                    <option value="Product">Product</option>
                    <option value="Security">Security</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase font-mono">Status</label>
                  <select
                    value={logStatus}
                    onChange={(e) => setLogStatus(e.target.value as JobApplication["status"])}
                    className="w-full bg-[#09090B] border border-[#27272A] text-slate-200 rounded-xl px-3 py-2 text-xs"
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
                <label className="text-[9px] font-bold text-slate-400 uppercase font-mono">Notes / Referral / Link</label>
                <textarea
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Optional recruiter contact, job posting link, or prep focus..."
                  className="w-full bg-[#09090B] border border-[#27272A] text-slate-200 rounded-xl p-2.5 text-xs"
                />
              </div>

              {logError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">
                  {logError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="flex-1 py-2 bg-slate-900 border border-[#27272A] text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingLog}
                  className="flex-1 py-2 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-xl text-xs font-bold cursor-pointer"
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
