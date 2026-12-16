import React, { useState, useRef, useEffect } from "react";
import { apiFetch } from "../lib/api";
import {
  Building2,
  User,
  Users,
  MessageSquare,
  Cpu,
  Layers,
  Code2,
  Compass,
  Target,
  Zap,
  ChevronRight,
  ChevronLeft,
  Info,
  Upload,
  CheckCircle2,
  AlertCircle,
  Mic,
  Sliders,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { COMPANY_PRESETS, CompanyPreset, CompanyRolePreset } from "../data/companyRoles";
import { normalizeSeniorityLevel } from "../data/targetRoles";
import { InterviewSession } from "../types";
import { computeCalibratedDifficulty } from "../lib/calibration";
import { NEURAL_EASE } from "./neural/NeuralPrimitives";

const sarahImg = "/assets/sarah.png";
const davidImg = "/assets/david.png";
const marcusImg = "/assets/marcus.png";

interface InterviewWizardProps {
  onStartSimulation: (config: {
    company: string;
    role: string;
    jdText: string;
    style: "behavioral" | "technical" | "system_design" | "coding" | "leadership" | "hybrid" | "custom";
    customStyleFocus?: string;
    difficulty: "Entry" | "Mid" | "Senior" | "Expert";
    seniorityLevel?: string;
    persona: "mentor" | "architect" | "product_leader";
    interviewerCount: number;
    useRagContext?: boolean;
    resumeContext?: string;
    resumeGaps?: string[];
  }) => void;
  isAnalyzing: boolean;
  sessionsHistory?: InterviewSession[];
  onNavigateToCalibrate?: () => void;
}

export default function InterviewWizard({
  onStartSimulation,
  isAnalyzing,
  sessionsHistory = [],
  onNavigateToCalibrate
}: InterviewWizardProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 8;

  // AI Panel Simulator state
  const [interviewerCount, setInterviewerCount] = useState<number>(3);

  // UI Expanded Selection States
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("google");
  const [customCompanyName, setCustomCompanyName] = useState<string>("");
  
  const [selectedRoleTitle, setSelectedRoleTitle] = useState<string>("");
  const [customRoleName, setCustomRoleName] = useState<string>("");
  
  const [jdText, setJdText] = useState<string>("");
  
  // 7 Styles supported (plus free-form custom format)
  const [selectedStyle, setSelectedStyle] = useState<
    "behavioral" | "technical" | "system_design" | "coding" | "leadership" | "hybrid" | "custom"
  >("hybrid");
  const [customStyleFocus, setCustomStyleFocus] = useState<string>("");
  
  const calibration = computeCalibratedDifficulty(sessionsHistory);

  // 6 Difficulties calibrated dynamically when past scores exist
  const [selectedDifficulty, setSelectedDifficulty] = useState<"easy" | "medium" | "hard" | "faang" | "staff" | "principal">(
    () => calibration.wizardDifficulty
  );
  
  // 7 Personas requested
  const [selectedPersona, setSelectedPersona] = useState<"mentor" | "architect" | "director" | "recruiter" | "strict_faang" | "friendly_startup" | "executive">("mentor");

  // Filtering states for Step 1
  const [companyFilter, setCompanyFilter] = useState<"all" | "ai" | "cloud" | "fintech" | "startup" | "enterprise" | "gaming" | "healthcare">("all");
  const [useRagContext, setUseRagContext] = useState<boolean>(true);
  const [useSavedResume, setUseSavedResume] = useState<boolean>(true);
  const [latestResume, setLatestResume] = useState<{
    resumeName: string;
    targetRole?: string;
    parsedContent?: string;
    missingSkills?: string[];
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    apiFetch("/api/resumes?limit=1")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const first = Array.isArray(data?.resumes) ? data.resumes[0] : null;
        if (mounted && first?.resumeName) {
          const rawMissing =
            first.analysis?.sections?.skills?.missing ||
            first.analysis?.deterministicMetrics?.missingRoleKeywords ||
            [];
          const missingSkills = Array.isArray(rawMissing)
            ? rawMissing.map((s: any) => String(s || "").trim()).filter(Boolean).slice(0, 8)
            : [];
          setLatestResume({
            resumeName: first.resumeName,
            targetRole: first.targetRole,
            parsedContent: first.parsedContent,
            missingSkills
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Notice & Dialog states
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showTemporarySuccess = (msg: string) => {
    setSuccessNotice(msg);
    setValidationError(null);
    setTimeout(() => setSuccessNotice(null), 4000);
  };

  const showTemporaryError = (msg: string) => {
    setValidationError(msg);
    setTimeout(() => setValidationError(null), 4000);
  };

  const companyList = COMPANY_PRESETS;
  const selectedCompany = companyList.find(c => c.id === selectedCompanyId);

  // Filter companies based on exact criteria
  const filteredCompanies = companyList.filter(c => {
    if (companyFilter === "all") return true;
    const ind = c.industry.toLowerCase();
    const id = c.id;
    if (companyFilter === "ai") return ind.includes("ai") || id === "openai";
    if (companyFilter === "cloud") return ind.includes("cloud") || id === "microsoft" || id === "amazon";
    if (companyFilter === "fintech") return ind.includes("financial") || id === "stripe";
    if (companyFilter === "startup") return id === "openai" || ind.includes("api");
    if (companyFilter === "enterprise") return id === "google" || id === "microsoft";
    if (companyFilter === "gaming") return ind.includes("gaming") || id === "netflix" || id === "google";
    if (companyFilter === "healthcare") return ind.includes("health") || id === "microsoft";
    return true;
  });

  const handleSelectCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setSelectedRoleTitle(""); 
    setCustomCompanyName("");
    setValidationError(null);
    
    const comp = companyList.find(c => c.id === companyId);
    if (comp && comp.roles.length > 0) {
      setSelectedRoleTitle(comp.roles[0].title);
      setJdText(comp.roles[0].text);
    }
  };

  const handleSelectRole = (role: CompanyRolePreset) => {
    setSelectedRoleTitle(role.title);
    setJdText(role.text);
    setCustomRoleName("");
    setValidationError(null);
  };

  // Step 3 Actions
  const handleAutoFill = () => {
    if (selectedCompanyId === "custom") {
      setJdText(`About the Role:
We are looking for a Senior Product Engineer to join our growing team. You will lead development of critical user workflows, optimize performance, and mentor other engineers.
Requirements:
- 4+ years of professional React and TypeScript development.
- Deep alignment with user experience, beautiful clean layouts, and responsive components.
- Experience with Node.js APIs and state synchronization.`);
      showTemporarySuccess("Autofilled customized startup engineering JD template.");
    } else if (selectedCompany) {
      const activeRole = selectedCompany.roles.find(r => r.title === selectedRoleTitle);
      if (activeRole) {
        setJdText(activeRole.text);
        showTemporarySuccess(`Autofilled official JD requirements for ${activeRole.title}.`);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name)) {
      showTemporaryError("Direct JD import supports plain-text (.txt or .md) files. Please paste PDF/DOCX text manually.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = (event.target?.result as string) || "";
      if (text.trim()) {
        setJdText(text.trim());
        showTemporarySuccess(`Imported job requirements from "${file.name}" (${(file.size / 1024).toFixed(1)} KB).`);
      } else {
        showTemporaryError(`"${file.name}" appears empty. Please paste the job description directly.`);
      }
    };
    reader.readAsText(file);
  };

  const getActiveCompanyDisplay = () => {
    if (selectedCompanyId === "custom") {
      return customCompanyName.trim() || "Custom Enterprise";
    }
    return selectedCompany?.name || "Target Company";
  };

  const getActiveRoleDisplay = () => {
    if (selectedCompanyId === "custom" || customRoleName) {
      return customRoleName.trim() || "Systems Engineer";
    }
    return selectedRoleTitle || "Systems Architect";
  };

  const handleNextStep = () => {
    setValidationError(null);
    if (currentStep === 1) {
      if (selectedCompanyId === "custom" && !customCompanyName.trim()) {
        showTemporaryError("Please specify your custom company name.");
        return;
      }
      if (selectedCompanyId !== "custom" && selectedCompany && !selectedRoleTitle) {
        setSelectedRoleTitle(selectedCompany.roles[0].title);
        setJdText(selectedCompany.roles[0].text);
      }
    }
    if (currentStep === 2) {
      if (selectedCompanyId === "custom" && !customRoleName.trim()) {
        showTemporaryError("Please specify your custom role title.");
        return;
      }
      if (selectedCompanyId !== "custom" && !selectedRoleTitle) {
        showTemporaryError("Please select a target role preset.");
        return;
      }
    }
    if (currentStep === 3) {
      if (!jdText.trim()) {
        showTemporaryError("Please paste, upload, or autofill job description requirements.");
        return;
      }
    }
    if (currentStep === 4) {
      if (selectedStyle === "custom" && !customStyleFocus.trim()) {
        showTemporaryError("Please specify your custom interview format (e.g., Product Case Study, Executive Pitch, Healthcare Scenario).");
        return;
      }
    }

    if (currentStep < totalSteps) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handlePrevStep = () => {
    setValidationError(null);
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleStart = () => {
    let mappedDifficulty: "Entry" | "Mid" | "Senior" | "Expert" = "Senior";
    if (selectedDifficulty === "easy") {
      mappedDifficulty = "Entry";
    } else if (selectedDifficulty === "medium") {
      mappedDifficulty = "Mid";
    } else if (selectedDifficulty === "hard" || selectedDifficulty === "faang") {
      mappedDifficulty = "Senior";
    } else if (selectedDifficulty === "staff" || selectedDifficulty === "principal") {
      mappedDifficulty = "Expert";
    }

    let mappedPersona: "mentor" | "architect" | "product_leader" = "mentor";
    if (selectedPersona === "mentor" || selectedPersona === "recruiter" || selectedPersona === "friendly_startup") {
      mappedPersona = "mentor";
    } else if (selectedPersona === "architect" || selectedPersona === "strict_faang") {
      mappedPersona = "architect";
    } else if (selectedPersona === "director" || selectedPersona === "executive") {
      mappedPersona = "product_leader";
    }

    const seniorityLevel = normalizeSeniorityLevel(selectedDifficulty);

    onStartSimulation({
      company: getActiveCompanyDisplay(),
      role: getActiveRoleDisplay(),
      jdText: jdText,
      style: selectedStyle,
      ...(selectedStyle === "custom" && customStyleFocus.trim()
        ? { customStyleFocus: customStyleFocus.trim() }
        : {}),
      difficulty: mappedDifficulty,
      seniorityLevel,
      persona: mappedPersona,
      interviewerCount: interviewerCount,
      useRagContext,
      resumeContext:
        useSavedResume && latestResume?.parsedContent
          ? `Saved Resume (${latestResume.resumeName}${latestResume.targetRole ? ` for ${latestResume.targetRole}` : ""}):\n${latestResume.parsedContent.slice(0, 3200)}`
          : undefined,
      resumeGaps:
        useSavedResume && latestResume?.missingSkills?.length
          ? latestResume.missingSkills
          : undefined
    });
  };

  const styleLabels: Record<string, string> = {
    behavioral: "STAR Behavioral",
    technical: "Technical Core",
    system_design: "System Design",
    coding: "Live Coding",
    leadership: "Engineering Leadership",
    hybrid: "Mixed Hybrid",
    custom: customStyleFocus.trim() ? `Custom · ${customStyleFocus.trim()}` : "Any / Custom Format"
  };

  const difficultyLabels: Record<string, string> = {
    easy: "Easy · Associate",
    medium: "Medium · L4",
    hard: "Hard · Senior / L5",
    faang: "FAANG Caliber",
    staff: "Staff Engineer · L6",
    principal: "Principal Architect · L7"
  };

  const personaLabels: Record<string, string> = {
    mentor: "Growth Mentor",
    architect: "Strict Architect",
    director: "Product Director",
    recruiter: "Behavioral Recruiter",
    strict_faang: "Strict FAANG",
    friendly_startup: "Friendly Startup",
    executive: "Executive VP"
  };

  const stepLabels = [
    "Company",
    "Role",
    "Requirements",
    "Style",
    "Difficulty",
    "Panel",
    "Persona",
    "Launch"
  ];

  return (
    <div className="w-full max-w-4xl min-w-0 mx-auto space-y-6 animate-fade-in">
      {/* Step Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span className="text-xs font-mono text-[var(--accent-ink)] tabular-nums">
            Step {currentStep} of {totalSteps}
          </span>
          <h2
            className="text-xl md:text-2xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight mt-1"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {currentStep === 1 && "Choose target company"}
            {currentStep === 2 && "Select target position"}
            {currentStep === 3 && "Job description requirements"}
            {currentStep === 4 && "Interview style & format"}
            {currentStep === 5 && "Target interview difficulty"}
            {currentStep === 6 && "Interview panel size"}
            {currentStep === 7 && "Interviewer persona"}
            {currentStep === 8 && "Launch mock simulator"}
          </h2>
        </div>

        {/* Progress bar & Voice Calibration shortcut */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto shrink-0">
          {onNavigateToCalibrate && (
            <button
              type="button"
              onClick={onNavigateToCalibrate}
              className="h-9 px-3 btn-secondary rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sliders className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={1.6} />
              <span>Audio check</span>
            </button>
          )}
          <div className="w-full sm:w-48 space-y-1.5 shrink-0">
            <div className="flex justify-between text-xs font-mono text-[var(--text-muted)] tabular-nums">
              <span>Pathway progress</span>
              <span className="text-[var(--accent-gold)]">{Math.round((currentStep / totalSteps) * 100)}%</span>
            </div>
            <div className="h-1.5 w-full bg-[var(--bg-raised)] rounded-full overflow-hidden border border-[var(--border-hairline)]">
              <div
                className="h-full bg-gradient-to-r from-[#3b82f6] via-[#7bb0ff] to-[#dfb95b]"
                style={{
                  width: `${(currentStep / totalSteps) * 100}%`,
                  transition: "width 240ms cubic-bezier(0.22, 1, 0.36, 1)"
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Connected Neural Pathway Step Rail */}
      <div className="flex flex-wrap items-center gap-1 w-full max-w-full min-w-0 pb-1">
        {stepLabels.map((label, idx) => {
          const stepNum = idx + 1;
          const isCurrent = stepNum === currentStep;
          const isCompleted = stepNum < currentStep;
          const canJump = isCompleted && !isAnalyzing;
          return (
            <React.Fragment key={label}>
              <button
                type="button"
                disabled={!canJump && !isCurrent}
                onClick={() => {
                  if (canJump) {
                    setValidationError(null);
                    setCurrentStep(stepNum);
                  }
                }}
                className={`h-8 px-2 rounded-lg text-[11px] font-mono shrink-0 whitespace-nowrap transition-all border flex items-center gap-1.5 ${
                  isCurrent
                    ? "bg-[var(--btn-primary-bg)] border-transparent text-[var(--btn-primary-fg)] font-medium shadow-sm"
                    : canJump
                    ? "bg-[var(--bg-card)] border-[var(--accent)]/35 text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                    : "bg-[var(--bg-app)]/70 border-[var(--border-hairline)] text-[var(--text-muted)] opacity-65 cursor-default"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCurrent
                      ? "bg-[#3b82f6]"
                      : isCompleted
                      ? "bg-[#dfb95b]"
                      : "bg-[var(--border-strong)]"
                  }`}
                  aria-hidden="true"
                />
                <span>{stepNum}. {label}</span>
              </button>
              {idx < stepLabels.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`hidden sm:block h-px w-1.5 shrink-0 transition-colors ${
                    isCompleted
                      ? "bg-gradient-to-r from-[#3b82f6] to-[#dfb95b]"
                      : "bg-[var(--border-hairline)]"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Main Form Box */}
      <div className="bento-card p-6 md:p-8 min-h-[400px] flex flex-col justify-between relative overflow-hidden">
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept=".txt,.md,.pdf,.doc,.docx"
          onChange={handleFileUpload}
        />

        {validationError && (
          <div className="mb-4 p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{validationError}</span>
            </div>
            <button
              onClick={() => setValidationError(null)}
              className="text-[var(--negative)] opacity-80 hover:opacity-100 p-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}

        {successNotice && (
          <div className="mb-4 p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{successNotice}</span>
            </div>
            <button
              onClick={() => setSuccessNotice(null)}
              className="text-[var(--positive)] opacity-80 hover:opacity-100 p-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}

        <motion.div
          key={currentStep}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: NEURAL_EASE }}
          className="flex-1 pb-8"
        >
          {/* STEP 1: COMPANY SELECTION */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                Choose a target employer preset or specify a custom company to shape question focus.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "All Companies" },
                  { id: "ai", label: "AI & Lab" },
                  { id: "cloud", label: "Cloud Platforms" },
                  { id: "fintech", label: "FinTech" },
                  { id: "startup", label: "Startup Labs" },
                  { id: "enterprise", label: "Enterprise" },
                  { id: "gaming", label: "Gaming" },
                  { id: "healthcare", label: "Healthcare" }
                ].map((tag) => (
                  <button
                    key={tag.id}
                    onClick={() => setCompanyFilter(tag.id as any)}
                    className={`h-8 px-3 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                      companyFilter === tag.id
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium"
                        : "bg-[var(--bg-app)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {filteredCompanies.map((c) => {
                  const isSelected = selectedCompanyId === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => handleSelectCompany(c.id)}
                      className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-28 ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex justify-between items-start w-full">
                        <span className="w-8 h-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-primary)] text-xs font-mono font-medium shrink-0">
                          {c.name.charAt(0)}
                        </span>
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                      </div>
                      <div>
                        <h4 className="text-sm font-medium text-[var(--text-primary)] truncate">{c.name}</h4>
                        <span className="text-xs text-[var(--text-muted)] font-mono block truncate mt-0.5">
                          {c.industry}
                        </span>
                      </div>
                    </button>
                  );
                })}

                <button
                  onClick={() => handleSelectCompany("custom")}
                  className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-28 ${
                    selectedCompanyId === "custom"
                      ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                      : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex justify-between items-start w-full">
                    <span className="w-8 h-8 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)]">
                      <Building2 className="h-4 w-4" strokeWidth={1.5} />
                    </span>
                    {selectedCompanyId === "custom" && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-[var(--text-primary)]">Custom / Other</h4>
                    <span className="text-xs text-[var(--text-muted)] font-mono block mt-0.5">
                      Define your company
                    </span>
                  </div>
                </button>
              </div>

              {selectedCompanyId === "custom" && (
                <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5 max-w-md animate-slide-up">
                  <label htmlFor="custom-company-input" className="block text-xs text-[var(--text-secondary)] font-mono">
                    Employer name *
                  </label>
                  <input
                    id="custom-company-input"
                    type="text"
                    placeholder="Anthropic, Linear, Figma, Vercel"
                    className="w-full surface-input rounded-lg h-9 px-3 text-xs"
                    value={customCompanyName}
                    onChange={(e) => setCustomCompanyName(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 2: ROLE SELECTION */}
          {currentStep === 2 && (
            <div className="space-y-5 animate-fade-in">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Select your target role track at {getActiveCompanyDisplay()}.
              </p>

              {selectedCompanyId !== "custom" && selectedCompany ? (
                <div className="space-y-2.5">
                  {selectedCompany.roles.map((role) => {
                    const isSelected = selectedRoleTitle === role.title;
                    return (
                      <button
                        key={role.title}
                        onClick={() => handleSelectRole(role)}
                        className={`w-full p-4 rounded-xl text-left border transition-colors cursor-pointer flex items-center justify-between gap-4 ${
                          isSelected
                            ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                            : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div>
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--accent-ink)]">
                            {role.category}
                          </span>
                          <h4 className="text-sm font-medium text-[var(--text-primary)] mt-1.5">{role.title}</h4>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-[var(--accent)] flex items-center justify-center text-white text-xs shrink-0">
                            ✓
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5 max-w-md">
                  <label htmlFor="custom-role-input" className="block text-xs text-[var(--text-secondary)] font-mono">
                    Target role title *
                  </label>
                  <input
                    id="custom-role-input"
                    type="text"
                    placeholder="Senior Frontend Engineer, Staff PM"
                    className="w-full surface-input rounded-lg h-9 px-3 text-xs"
                    value={customRoleName}
                    onChange={(e) => setCustomRoleName(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 3: JOB DESCRIPTION INPUT */}
          {currentStep === 3 && (
            <div className="space-y-5 animate-fade-in">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                  Paste job listing requirements. Questions and evaluation rubrics adapt directly to this text.
                </p>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 px-3 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                    <span>Upload File</span>
                  </button>
                  {selectedCompanyId !== "custom" && (
                    <button
                      type="button"
                      onClick={handleAutoFill}
                      className="h-8 px-3 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Autofill Template</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id="wizard-jd-textarea"
                rows={9}
                placeholder="Paste requirements, stack, and responsibilities"
                className="w-full surface-input rounded-xl p-4 text-xs leading-relaxed font-mono"
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
              />
            </div>
          )}

          {/* STEP 4: INTERVIEW STYLE */}
          {currentStep === 4 && (
            <div className="space-y-6 animate-fade-in">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Choose the round focus to tailor question types and rubric criteria.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {[
                  { id: "behavioral", title: "STAR Behavioral", desc: "Focuses on STAR evidence, conflict resolution, and ownership.", icon: MessageSquare },
                  { id: "technical", title: "Technical Core", desc: "Tests runtime complexity, debugging, and framework fundamentals.", icon: Cpu },
                  { id: "system_design", title: "System Design", desc: "Covers databases, caching, queues, and reliability trade-offs.", icon: Layers },
                  { id: "coding", title: "Live Coding", desc: "Focuses on algorithms, data structures, and edge-case analysis.", icon: Code2 },
                  { id: "leadership", title: "Engineering Leadership", desc: "Assesses technical strategy, mentoring, and stakeholder trade-offs.", icon: Compass },
                  { id: "hybrid", title: "Mixed Hybrid", desc: "Balances architectural deep-dives with behavioral scenarios.", icon: Target },
                  { id: "custom", title: "Any / Custom Format", desc: "Case study, product sense, domain round, or your own rules.", icon: Sliders }
                ].map((style) => {
                  const isSelected = selectedStyle === style.id;
                  const StyleIcon = style.icon;
                  return (
                    <button
                      key={style.id}
                      onClick={() => setSelectedStyle(style.id as any)}
                      className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-36 ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex justify-between items-center w-full">
                        <StyleIcon className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-medium text-[var(--text-primary)]">{style.title}</h4>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2">{style.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedStyle === "custom" && (
                <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] space-y-2">
                  <label
                    htmlFor="custom-style-focus"
                    className="block text-xs font-mono text-[var(--accent-ink)]"
                  >
                    Custom Interview Format / Round Focus
                  </label>
                  <input
                    id="custom-style-focus"
                    type="text"
                    value={customStyleFocus}
                    onChange={(e) => setCustomStyleFocus(e.target.value)}
                    placeholder="e.g., Product Case Study & GTM Strategy, Clinical Trial Design, Security Incident Tabletop..."
                    className="w-full surface-input rounded-lg px-3.5 py-2 text-xs text-[var(--text-primary)]"
                    maxLength={240}
                  />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    The AI panel will conduct this exact interview format tailored to your target role and JD.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 5: DIFFICULTY SELECTION */}
          {currentStep === 5 && (
            <div className="space-y-6 animate-fade-in">
              <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-mono text-[var(--accent-ink)] block">
                    Adaptive difficulty calibration · {calibration.label}
                  </span>
                  <p className="text-xs text-[var(--text-secondary)]">{calibration.reason}</p>
                </div>
                {selectedDifficulty !== calibration.wizardDifficulty && (
                  <button
                    type="button"
                    onClick={() => setSelectedDifficulty(calibration.wizardDifficulty)}
                    className="h-8 px-3 btn-primary rounded-lg text-xs font-mono font-medium shrink-0 cursor-pointer"
                  >
                    Apply Calibrated Level
                  </button>
                )}
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Select target difficulty. Higher levels apply stricter follow-ups and rubric grading.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {[
                  { id: "easy", title: "Easy", info: "Associate", desc: "Core syntax, foundational workflows, and operational hygiene." },
                  { id: "medium", title: "Medium", info: "L4 Professional", desc: "Architectural awareness and practical optimization trade-offs." },
                  { id: "hard", title: "Hard", info: "Senior / L5", desc: "Distributed limits, failure modes, and mentoring scope." },
                  { id: "faang", title: "FAANG Caliber", info: "Big Tech Bar", desc: "Evaluation matching Google L5 and Meta IC5 hiring bars." },
                  { id: "staff", title: "Staff Engineer", info: "L6 Leadership", desc: "Multi-team architecture, isolation, and strategic trade-offs." },
                  { id: "principal", title: "Principal Architect", info: "L7 Executive", desc: "Cross-org system boundaries and high-scale reliability." }
                ].map((diff) => {
                  const isSelected = selectedDifficulty === diff.id;
                  return (
                    <button
                      key={diff.id}
                      onClick={() => setSelectedDifficulty(diff.id as any)}
                      className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-32 ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div>
                        <h4 className="text-sm font-medium text-[var(--text-primary)]">{diff.title}</h4>
                        <span className="text-xs text-[var(--accent-ink)] font-mono block mt-0.5">{diff.info}</span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-normal line-clamp-2 mt-1.5">
                        {diff.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 6: INTERVIEW PANEL SIZE */}
          {currentStep === 6 && (
            <div className="space-y-6 animate-fade-in">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Choose a 1-on-1 interview or a multi-interviewer panel with distinct technical and behavioral perspectives.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { id: 1, title: "Single Interviewer", icon: User, desc: "A 1-on-1 conversation with your selected persona." },
                  { id: 2, title: "Two Interviewers", icon: Users, desc: "Two recruiters covering technical and behavioral depth." },
                  { id: 3, title: "Full Board Panel", icon: Building2, desc: "HR Manager, Principal Engineer, and Hiring Manager." }
                ].map((panel) => {
                  const isSelected = interviewerCount === panel.id;
                  const PanelIcon = panel.icon;
                  return (
                    <button
                      key={panel.id}
                      onClick={() => setInterviewerCount(panel.id)}
                      className={`p-5 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-40 ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex justify-between items-center w-full">
                        <PanelIcon className="h-5 w-5 text-[var(--accent-ink)]" strokeWidth={1.5} />
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-medium text-[var(--text-primary)]">{panel.title}</h4>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{panel.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-3">
                <h4 className="text-xs font-mono text-[var(--text-muted)]">Panel members</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(() => {
                    const list = [
                      { id: 0, name: "Sarah Jenkins", role: "HR Manager", focus: "Behavioral", img: sarahImg },
                      { id: 1, name: "David Chen", role: "Principal Engineer", focus: "Technical", img: davidImg },
                      { id: 2, name: "Marcus Brody", role: "Hiring Manager", focus: "Leadership", img: marcusImg }
                    ];

                    let mappedPersona = "mentor";
                    if (selectedPersona === "mentor" || selectedPersona === "recruiter" || selectedPersona === "friendly_startup") {
                      mappedPersona = "mentor";
                    } else if (selectedPersona === "architect" || selectedPersona === "strict_faang") {
                      mappedPersona = "architect";
                    } else if (selectedPersona === "director" || selectedPersona === "executive") {
                      mappedPersona = "product_leader";
                    }

                    let selectedList: typeof list = [];
                    if (!interviewerCount || interviewerCount === 1) {
                      if (mappedPersona === "architect") {
                        selectedList = [list[1]];
                      } else if (mappedPersona === "product_leader") {
                        selectedList = [list[2]];
                      } else {
                        selectedList = [list[0]];
                      }
                    } else if (interviewerCount === 2) {
                      selectedList = [list[0], list[1]];
                    } else {
                      selectedList = list.slice(0, interviewerCount);
                    }

                    return selectedList.map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center gap-3 p-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg"
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden border border-[var(--border-strong)] shrink-0">
                          <img
                            src={member.img}
                            alt={member.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-xs font-medium text-[var(--text-primary)] truncate">{member.name}</h5>
                          <p className="text-xs text-[var(--text-muted)] font-mono truncate">
                            {member.role} · {member.focus}
                          </p>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: INTERVIEWER PERSONALITY */}
          {currentStep === 7 && (
            <div className="space-y-6 animate-fade-in">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Select your lead interviewer style to set questioning cadence and critique strictness.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {[
                  { id: "mentor", title: "Growth Mentor", style: "Supportive coach", desc: "Constructive guidance and clear coaching suggestions." },
                  { id: "architect", title: "Strict Architect", style: "Technical depth", desc: "Probes system limits, concurrency gaps, and locks." },
                  { id: "director", title: "Product Director", style: "Strategic growth", desc: "Probes customer trade-offs and prioritization criteria." },
                  { id: "recruiter", title: "Behavioral Recruiter", style: "STAR & culture", desc: "Focuses on ownership, delegation, and STAR metrics." },
                  { id: "strict_faang", title: "Strict FAANG", style: "Big Tech bar", desc: "Direct follow-ups on bottlenecks and latency targets." },
                  { id: "friendly_startup", title: "Friendly Startup", style: "Velocity", desc: "Values practical shipping speed and end-to-end ownership." },
                  { id: "executive", title: "Executive VP", style: "Board level", desc: "Probes org impact, scoping, and resource strategy." }
                ].map((p) => {
                  const isSelected = selectedPersona === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPersona(p.id as any)}
                      className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex flex-col justify-between h-40 ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex justify-between items-center w-full">
                        <span className="text-xs text-[var(--accent-ink)] font-mono">{p.style}</span>
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-medium text-[var(--text-primary)] truncate">{p.title}</h4>
                        <p className="text-xs text-[var(--text-secondary)] leading-normal line-clamp-3">{p.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 8: READY TO LAUNCH */}
          {currentStep === 8 && (
            <div className="space-y-6 animate-fade-in max-w-xl mx-auto text-center">
              <div className="w-11 h-11 bg-[var(--bg-raised)] border border-[var(--border-strong)] rounded-xl flex items-center justify-center text-[var(--accent-ink)] mx-auto">
                <Mic className="h-5 w-5" strokeWidth={1.5} />
              </div>

              <div>
                <h3 className="text-lg font-medium text-[var(--text-primary)] tracking-tight">
                  Session configuration complete
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Review your simulation parameters before entering the boardroom.
                </p>
              </div>

              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 text-left space-y-3.5 font-mono text-xs text-[var(--text-secondary)]">
                <div className="flex justify-between border-b border-[var(--border-hairline)] pb-2 text-[var(--text-muted)]">
                  <span>Parameter</span>
                  <span>Selection</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Target employer</span>
                  <span className="text-[var(--text-primary)] font-medium">{getActiveCompanyDisplay()}</span>
                </div>

                <div className="flex justify-between gap-4">
                  <span className="text-[var(--text-muted)] shrink-0">Position title</span>
                  <span className="text-[var(--text-primary)] font-medium text-right break-words">
                    {getActiveRoleDisplay()}
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Interview style</span>
                  <span className="text-[var(--accent-ink)] font-medium">{styleLabels[selectedStyle] || selectedStyle}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Difficulty</span>
                  <span className="text-[var(--positive)] font-medium">{difficultyLabels[selectedDifficulty] || selectedDifficulty}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Persona</span>
                  <span className="text-[var(--text-primary)] font-medium">{personaLabels[selectedPersona] || selectedPersona}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Panel size</span>
                  <span className="text-[var(--text-primary)] font-medium">
                    {interviewerCount === 1
                      ? "1 (Single)"
                      : interviewerCount === 2
                      ? "2 (Duo panel)"
                      : "3 (Full panel)"}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1">
                  <span className="text-[var(--text-muted)]">Knowledge grounding</span>
                  <label className="flex items-center gap-2 text-xs font-mono cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useRagContext}
                      onChange={(e) => setUseRagContext(e.target.checked)}
                      className="rounded border-[var(--border-strong)] cursor-pointer"
                    />
                    <span className={useRagContext ? "text-[var(--positive)]" : "text-[var(--text-secondary)]"}>
                      {useRagContext ? "Use RAG KB (if online)" : "Direct JD analysis"}
                    </span>
                  </label>
                </div>

                {latestResume && (
                  <div className="space-y-2 py-1">
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Resume tailoring</span>
                      <label className="flex items-center gap-2 text-xs font-mono cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useSavedResume}
                          onChange={(e) => setUseSavedResume(e.target.checked)}
                          className="rounded border-[var(--border-strong)] cursor-pointer"
                        />
                        <span className="text-[var(--text-primary)] truncate max-w-[200px]">
                          {latestResume.resumeName}
                        </span>
                      </label>
                    </div>
                    {useSavedResume && latestResume.missingSkills && latestResume.missingSkills.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] px-3 py-2 text-[11px]">
                        <span className="text-[var(--accent-ink)]">Probing ATS gaps</span>
                        <span className="text-[var(--text-secondary)] truncate max-w-[320px]">
                          {latestResume.missingSkills.slice(0, 5).join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--text-secondary)] leading-relaxed font-sans flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2 items-start">
                    <Info className="h-4 w-4 text-[var(--text-muted)] shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>Respond either by typing or speaking with your system microphone.</span>
                  </div>
                  {onNavigateToCalibrate && (
                    <button
                      type="button"
                      onClick={onNavigateToCalibrate}
                      className="text-xs font-medium text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5" strokeWidth={1.6} />
                      <span>Calibrate voice &amp; mic</span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg border border-[var(--warning)]/30 bg-[var(--bg-card)] px-3 py-2.5 text-xs text-[var(--text-secondary)] leading-relaxed font-sans">
                  <strong className="font-medium text-[var(--warning)]">Privacy notice: </strong>
                  Job descriptions and responses are processed by Gemini models to generate questions and rubric feedback. Avoid submitting secrets or private identifiers.
                </div>
              </div>

              {isAnalyzing && (
                <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2">
                  <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mx-auto" />
                  <span className="text-xs font-mono text-[var(--text-secondary)] block">
                    Synthesizing role-specific questions
                  </span>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Wizard Controls */}
        <div className="flex justify-between border-t border-[var(--border-hairline)] pt-4 mt-auto">
          <button
            type="button"
            onClick={handlePrevStep}
            disabled={currentStep === 1 || isAnalyzing}
            className="h-9 px-4 btn-secondary rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            <span>Back</span>
          </button>

          {currentStep < totalSteps ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <span>Continue</span>
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              disabled={isAnalyzing}
              className="h-9 px-5 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Zap className="h-4 w-4" strokeWidth={1.5} />
              <span>Begin Simulation</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
