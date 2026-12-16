import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Loader, Mic } from "lucide-react";
import { AppTab, parseAppRoute, routeToPath } from "./lib/router";
import { InterviewSession, isClientAdminRole } from "./types";
import { useAuthWorkspace } from "./hooks/useAuthWorkspace";
import { useInterviewFlow } from "./hooks/useInterviewFlow";
import { broadcastAuthEvent } from "./lib/api";

import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import HomeDashboard from "./components/HomeDashboard";
import AuthPage from "./components/AuthPage";
import { WorkspaceErrorBoundary } from "./components/WorkspaceErrorBoundary";
import { NeuralPathwayCanvas } from "./components/neural/NeuralPathwayCanvas";
import { NeuralBrandMark, NeuralSectionTransition } from "./components/neural/NeuralPrimitives";

const InterviewWizard = lazy(() => import("./components/InterviewWizard"));
const ActiveInterview = lazy(() => import("./components/ActiveInterview"));
const JobsExplorer = lazy(() => import("./components/JobsExplorer"));
const AnalyticsView = lazy(() => import("./components/AnalyticsView"));
const StudyHub = lazy(() => import("./components/StudyHub"));
const ProfileSettings = lazy(() => import("./components/ProfileSettings"));
const FeedbackReport = lazy(() => import("./components/FeedbackReport"));
const EnterpriseResumeScanner = lazy(() => import("./components/EnterpriseResumeScanner"));
const VoiceCalibrator = lazy(() => import("./components/VoiceCalibrator"));
const RAGKnowledgeHub = lazy(() => import("./components/RAGKnowledgeHub"));
const AdminPanel = lazy(() => import("./components/AdminPanel"));

function ToastBanner({
  notification,
  topClass
}: {
  notification: { message: string; type: "success" | "error" | "info" } | null;
  topClass: string;
}) {
  if (!notification) return null;
  const toneClass =
    notification.type === "success"
      ? "neural-surface border-[var(--positive)]/40 text-[var(--positive)]"
      : notification.type === "error"
      ? "neural-surface border-[var(--negative)]/40 text-[var(--negative)]"
      : "neural-surface border-[var(--border-strong)] text-[var(--text-primary)]";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed ${topClass} right-4 sm:right-6 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl border sm:max-w-sm animate-slide-up flex gap-3 items-center text-xs font-mono ${toneClass}`}
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      <p className="min-w-0 break-words">{notification.message}</p>
    </div>
  );
}

function EvaluationLoadingState({ fullscreen = false }: { fullscreen?: boolean }) {
  const inner = (
    <div className="text-center max-w-md mx-auto space-y-4 animate-fade-in neural-surface p-8 rounded-2xl">
      <div className="w-11 h-11 mx-auto flex items-center justify-center rounded-xl bg-[rgba(59,130,246,0.12)] border border-[rgba(123,176,255,0.28)]">
        <Loader className="h-5 w-5 text-[var(--accent-ink)] animate-spin" strokeWidth={1.6} />
      </div>
      <h3
        className="text-base font-semibold text-[var(--text-primary)]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Compiling evaluation scorecard
      </h3>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Evaluating domain accuracy, STAR evidence, technical clarity, and hiring bar alignment.
      </p>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-[#040711]/92 backdrop-blur-md flex items-center justify-center p-6">
        {inner}
      </div>
    );
  }
  return <div className="py-24">{inner}</div>;
}

export default function App() {
  const initialRoute = React.useMemo(
    () => parseAppRoute(window.location.pathname, window.location.search),
    []
  );

  const [activeTab, setActiveTab] = useState<AppTab>(initialRoute.tab);
  const [deepLinkedInterviewId, setDeepLinkedInterviewId] = useState<string | null>(
    initialRoute.interviewId || null
  );
  const [authResetRoute, setAuthResetRoute] = useState<{ active: boolean; token: string }>(() => ({
    active: initialRoute.authMode === "reset",
    token: initialRoute.resetToken || ""
  }));
  const [notification, setNotification] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const theme = "cosmic-dark" as const;
  const [scannerPrefill, setScannerPrefill] = useState<{ role: string; jd: string } | null>(null);
  const [jobsPrefill, setJobsPrefill] = useState<string>("");

  const showNotification = useCallback((message: string, type: "success" | "error" | "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-nordic-slate");
    root.classList.add("theme-cosmic-dark");
    try {
      localStorage.removeItem("recruiter_theme");
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const navigateTo = useCallback((tab: AppTab, interviewId?: string) => {
    setActiveTab(tab);
    setDeepLinkedInterviewId(interviewId || null);
    const nextPath = routeToPath(tab, interviewId);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ tab, interviewId }, "", nextPath);
    }
  }, []);

  const interviewFlow = useInterviewFlow({
    showNotification,
    navigateToInterview: (id) => navigateTo("interview", id),
    onSessionCompleted: (session: InterviewSession) => {
      workspace.setSessionsHistory((prev) => [session, ...prev]);
    }
  });

  const workspace = useAuthWorkspace({
    showNotification,
    navigateToDashboard: () => navigateTo("dashboard"),
    navigateHome: () => navigateTo("home"),
    onHydrateReplay: interviewFlow.hydrateReplayFromSession,
    onClearReplay: interviewFlow.clearReplayAndActiveSession,
    deepLinkedInterviewId
  });

  const sessionsHistoryRef = useRef(workspace.sessionsHistory);
  useEffect(() => {
    sessionsHistoryRef.current = workspace.sessionsHistory;
  }, [workspace.sessionsHistory]);

  useEffect(() => {
    if (initialRoute.verifiedEmail !== undefined) {
      showNotification(
        `Email verified${initialRoute.verifiedEmail ? ` for ${initialRoute.verifiedEmail}` : ""}! You can now sign in.`,
        "success"
      );
      window.history.replaceState({}, "", routeToPath(initialRoute.tab, initialRoute.interviewId));
    }

    void workspace.checkActiveAuthSession(initialRoute.interviewId);

    const onPopState = () => {
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      setAuthResetRoute({
        active: parsed.authMode === "reset",
        token: parsed.resetToken || ""
      });
      setActiveTab(parsed.tab);
      setDeepLinkedInterviewId(parsed.interviewId || null);
      if (parsed.tab === "interview" && parsed.interviewId) {
        const found = sessionsHistoryRef.current.find((s) => s.id === parsed.interviewId);
        if (found) {
          interviewFlow.hydrateReplayFromSession(found);
        }
      } else {
        interviewFlow.clearReplayReport();
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [
    initialRoute,
    showNotification,
    workspace.checkActiveAuthSession,
    interviewFlow.hydrateReplayFromSession,
    interviewFlow.clearReplayReport
  ]);

  const handleSetTab = (tab: string) => {
    interviewFlow.clearReplayReport();
    const isAdminUser = Boolean(workspace.currentUser?.isAdmin || isClientAdminRole(workspace.currentUser?.role));
    if (tab === "admin" && !isAdminUser) {
      navigateTo("home");
      return;
    }
    navigateTo(tab as AppTab);
  };

  useEffect(() => {
    const isAdminUser = Boolean(workspace.currentUser?.isAdmin || isClientAdminRole(workspace.currentUser?.role));
    if (workspace.currentUser && activeTab === "admin" && !isAdminUser) {
      navigateTo("home");
    }
  }, [activeTab, workspace.currentUser, navigateTo]);

  if (!workspace.currentUser || authResetRoute.active) {
    return (
      <div className={`min-h-screen theme-${theme} bg-[var(--bg-app)] text-[var(--text-primary)]`}>
        <ToastBanner notification={notification} topClass="top-5" />
        <AuthPage
          onLoginSuccess={(loggedInUser) => {
            setAuthResetRoute({ active: false, token: "" });
            const isAdminLogin = Boolean(
              (loggedInUser as any)?.isAdmin || isClientAdminRole((loggedInUser as any)?.role)
            );
            if (isAdminLogin && !deepLinkedInterviewId) {
              navigateTo("admin");
            }
            if ((loggedInUser as any)?.id) {
              broadcastAuthEvent("login", (loggedInUser as any).id);
            }
            void workspace.checkActiveAuthSession(deepLinkedInterviewId);
          }}
          showNotification={showNotification}
          initialView={authResetRoute.active ? "reset" : "login"}
          initialResetToken={authResetRoute.token}
          onExitResetFlow={() => {
            setAuthResetRoute({ active: false, token: "" });
          }}
          onPasswordResetSuccess={() => {
            workspace.setCurrentUser(null);
            setAuthResetRoute({ active: false, token: "" });
          }}
        />
      </div>
    );
  }

  if (workspace.currentUser && interviewFlow.activeSessionQuestions) {
    return (
      <div className={`min-h-screen w-full theme-${theme} bg-[var(--bg-app)] text-[var(--text-primary)]`}>
        <ToastBanner notification={notification} topClass="top-5" />
        {interviewFlow.isEvaluationLoading && <EvaluationLoadingState fullscreen />}
        <WorkspaceErrorBoundary
          onResetWorkspace={() => {
            interviewFlow.setActiveSessionQuestions(null);
            navigateTo("home");
          }}
        >
          <ActiveInterview
            questions={interviewFlow.activeSessionQuestions}
            currentQuestionIndex={interviewFlow.currentQuestionIndex}
            onNextQuestion={interviewFlow.handleNextQuestion}
            onFinishInterview={interviewFlow.handleFinishInterview}
            persona={interviewFlow.activeInterviewerPersona}
            companyName={interviewFlow.activeCompany}
            roleName={interviewFlow.activeRole}
            interviewerCount={interviewFlow.activeInterviewerCount}
            resumeGaps={interviewFlow.activeResumeGaps}
            currentUser={workspace.currentUser}
            savedStarStories={workspace.savedStarStories}
            onExitSession={() => {
              interviewFlow.setActiveSessionQuestions(null);
              navigateTo("home");
              showNotification("Exited live simulation session.", "info");
            }}
          />
        </WorkspaceErrorBoundary>
      </div>
    );
  }

  const currentUser = workspace.currentUser;
  const tabTitleMap: Record<AppTab, string> = {
    home: "Overview",
    interview: "Interview Studio",
    rag: "RAG Knowledge Base",
    resume: "Resume Intelligence",
    jobs: "Roles & Applications",
    dashboard: "Performance Analytics",
    study: "Learning Hub",
    calibrate: "Voice Calibration",
    profile: "Profile & Settings",
    admin: "Admin Console"
  };

  if (
    !interviewFlow.isEvaluationLoading &&
    activeTab === "admin" &&
    currentUser &&
    Boolean(currentUser.isAdmin || isClientAdminRole(currentUser.role))
  ) {
    return (
      <div className="min-h-screen w-full">
        <ToastBanner notification={notification} topClass="top-4" />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#050914] text-[#F5F7FB] flex flex-col items-center justify-center gap-3">
              <Loader className="h-6 w-6 text-[#7BB0FF] animate-spin" strokeWidth={1.5} />
              <p className="text-sm text-[#A6B4CB]">Loading Admin Console…</p>
            </div>
          }
        >
          <AdminPanel
            currentUser={currentUser}
            onNavigateHome={() => handleSetTab("home")}
            onLogout={workspace.handleLogout}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className={`flex min-h-screen overflow-x-hidden text-[var(--text-primary)] font-sans theme-${theme} neural-workspace-bg`}>
      {/* Ambient Interactive Neural Pathway Canvas */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <NeuralPathwayCanvas intensity="workspace" />
      </div>

      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetTab}
        currentUser={currentUser}
        onOpenProfile={() => handleSetTab("profile")}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6 relative z-10">
        <header className="sticky top-0 z-40 h-16 bg-[#050914]/88 backdrop-blur-xl border-b border-[var(--border-hairline)] px-5 sm:px-8 lg:px-10 flex items-center justify-between gap-4 relative">
          <div className="neural-pathway-accent-line opacity-60 bottom-0 top-auto" aria-hidden="true" />
          <div className="flex items-center gap-3 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-xl bg-[#0b1327] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
              <NeuralBrandMark size={16} />
            </div>
            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[var(--text-muted)] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                Workspace
              </span>
              <span className="hidden sm:inline text-[var(--text-muted)]/50" aria-hidden="true">/</span>
              <span
                className="text-[14px] font-medium text-[var(--text-primary)] truncate whitespace-nowrap"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {tabTitleMap[activeTab] || "Workspace"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {activeTab !== "interview" && (
              <button
                type="button"
                onClick={() => handleSetTab("interview")}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-xl btn-secondary text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={1.75} aria-hidden="true" />
                <span>New interview</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSetTab("profile")}
              className="flex items-center gap-2 neural-surface hover:border-[var(--border-strong)] px-2.5 sm:px-3.5 py-1.5 rounded-xl cursor-pointer transition-colors"
            >
              <div className="w-6 h-6 rounded-full overflow-hidden bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                {currentUser.profilePhoto ? (
                  <img
                    src={currentUser.profilePhoto}
                    alt="User"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[11px] font-mono font-medium text-[var(--text-secondary)]">
                    {(currentUser.name || "C").slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[110px] sm:max-w-[200px] whitespace-nowrap">
                <span className="hidden sm:inline text-[var(--text-muted)] font-normal">Candidate: </span>
                {currentUser.name}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col min-w-0 px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9 max-w-[1400px] w-full mx-auto space-y-8">
          <ToastBanner notification={notification} topClass="top-18" />

          {interviewFlow.isEvaluationLoading && <EvaluationLoadingState />}

          {!interviewFlow.isEvaluationLoading && activeTab === "home" && (
            <NeuralSectionTransition transitionKey="tab-home">
              <HomeDashboard
                currentUser={currentUser}
                sessionsHistory={workspace.sessionsHistory}
                onStartInterview={() => handleSetTab("interview")}
                onExploreCompanies={(company) => {
                  setJobsPrefill(typeof company === "string" ? company : "");
                  handleSetTab("jobs");
                }}
                onNavigateToStudy={() => handleSetTab("study")}
                onNavigateToResume={() => handleSetTab("resume")}
                onNavigateToCalibrate={() => handleSetTab("calibrate")}
              />
            </NeuralSectionTransition>
          )}

          <WorkspaceErrorBoundary onResetWorkspace={() => handleSetTab("home")}>
            <Suspense
              fallback={
                <div className="py-24 text-center space-y-3 animate-fade-in">
                  <Loader className="h-6 w-6 text-[var(--accent-ink)] animate-spin mx-auto" strokeWidth={1.5} />
                  <p className="text-sm text-[var(--text-muted)]">Loading workspace module…</p>
                </div>
              }
            >
            {!interviewFlow.isEvaluationLoading && activeTab !== "home" && (
              <NeuralSectionTransition transitionKey={`tab-${activeTab}`}>
                {activeTab === "interview" && (
                  <>
                    {!interviewFlow.activeSessionQuestions && !interviewFlow.latestFeedbackReport && (
                      <InterviewWizard
                        onStartSimulation={interviewFlow.handleStartSimulation}
                        isAnalyzing={interviewFlow.isWizardAnalyzing}
                        sessionsHistory={workspace.sessionsHistory}
                        onNavigateToCalibrate={() => handleSetTab("calibrate")}
                      />
                    )}

                    {interviewFlow.latestFeedbackReport && !interviewFlow.activeSessionQuestions && (
                      <FeedbackReport
                        evaluation={interviewFlow.latestFeedbackReport}
                        onBackToDashboard={() => {
                          interviewFlow.clearReplayReport();
                          navigateTo("home");
                        }}
                        onNavigateToStudy={() => {
                          interviewFlow.clearReplayReport();
                          navigateTo("study");
                        }}
                        questions={interviewFlow.activeAnswers.map((ans) => ({
                          id: ans.questionId,
                          text: ans.questionText,
                          expectedFocus: "",
                          type: ans.type
                        }))}
                        answers={interviewFlow.activeAnswers}
                        sessionMeta={interviewFlow.activeReplayMeta || undefined}
                      />
                    )}
                  </>
                )}

                {activeTab === "jobs" && (
                  <JobsExplorer
                    applications={workspace.applications}
                    initialSearchQuery={jobsPrefill}
                    onPracticeJob={interviewFlow.handlePracticeJobDirect}
                    onAuditResumeForJob={(role, jdText) => {
                      setScannerPrefill({ role, jd: jdText });
                      handleSetTab("resume");
                    }}
                    onApplicationSubmitted={workspace.handleApplicationPersisted}
                    onApplicationStatusChange={workspace.handleApplicationStatusChange}
                    onApplicationDeleted={workspace.handleApplicationDeleted}
                    savedStarStories={workspace.savedStarStories}
                    currentUser={currentUser}
                  />
                )}

                {activeTab === "dashboard" && (
                  <AnalyticsView
                    currentUser={currentUser}
                    sessionsHistory={workspace.sessionsHistory}
                    onStartInterview={() => handleSetTab("interview")}
                    onDeleteSession={workspace.handleDeleteSession}
                    onClearAllSessions={workspace.handleClearAllSessions}
                    onViewFeedback={(feedback, sessionId) => {
                      const matched = sessionId
                        ? workspace.sessionsHistory.find((s) => s.id === sessionId)
                        : undefined;
                      if (matched) {
                        interviewFlow.hydrateReplayFromSession(matched);
                      } else {
                        interviewFlow.setLatestFeedbackReport(feedback);
                      }
                      navigateTo("interview", sessionId);
                    }}
                  />
                )}

                {activeTab === "study" && (
                  <StudyHub
                    currentUser={currentUser}
                    savedStarStories={workspace.savedStarStories}
                    onSaveStarStory={workspace.handleSaveStarStory}
                    onDeleteStarStory={workspace.handleDeleteStarStory}
                    onUseTemplate={interviewFlow.handlePracticeJobDirect}
                  />
                )}

                {activeTab === "profile" && (
                  <ProfileSettings
                    currentUser={currentUser}
                    sessionsHistory={workspace.sessionsHistory}
                    savedStarStories={workspace.savedStarStories}
                    applications={workspace.applications}
                    onLogout={workspace.handleLogout}
                    onUpdateUser={workspace.handleUpdateCurrentUser}
                    onAccountDeleted={workspace.handleAccountDeleted}
                  />
                )}

                {activeTab === "resume" && (
                  <EnterpriseResumeScanner
                    currentUser={currentUser}
                    initialTargetRole={scannerPrefill?.role}
                    initialJobDescription={scannerPrefill?.jd}
                  />
                )}

                {activeTab === "calibrate" && <VoiceCalibrator />}

                {activeTab === "rag" && <RAGKnowledgeHub />}
              </NeuralSectionTransition>
            )}
            </Suspense>
          </WorkspaceErrorBoundary>

          <footer
            id="recruiter-footer"
            className="mt-auto pt-8 pb-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-center justify-between text-xs text-[var(--text-muted)] gap-2"
          >
            <span>&copy; {new Date().getFullYear()} Recruiter AI Pro. All rights reserved.</span>
            <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
              <span>Interview Studio</span>
              <span aria-hidden="true">·</span>
              <span>Private Workspace</span>
            </div>
          </footer>
        </main>
      </div>

      <BottomNav activeTab={activeTab} setActiveTab={handleSetTab} currentUser={currentUser} />
    </div>
  );
}
