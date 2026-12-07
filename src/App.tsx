import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Loader, Moon, Sun } from "lucide-react";
import { AppTab, parseAppRoute, routeToPath } from "./lib/router";
import { InterviewSession, isClientAdminRole } from "./types";
import { useAuthWorkspace } from "./hooks/useAuthWorkspace";
import { useInterviewFlow } from "./hooks/useInterviewFlow";

import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import HomeDashboard from "./components/HomeDashboard";
import AuthPage from "./components/AuthPage";
import { WorkspaceErrorBoundary } from "./components/WorkspaceErrorBoundary";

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
      ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]"
      : notification.type === "error"
      ? "bg-[var(--bg-card)] border-[var(--negative)]/40 text-[var(--negative)]"
      : "bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)]";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed ${topClass} right-4 sm:right-6 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl border sm:max-w-sm animate-slide-up flex gap-3 items-center text-xs font-mono ${toneClass}`}
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
      <p className="min-w-0 break-words">{notification.message}</p>
    </div>
  );
}

function EvaluationLoadingState({ fullscreen = false }: { fullscreen?: boolean }) {
  const inner = (
    <div className="text-center max-w-md mx-auto space-y-4 animate-fade-in">
      <div className="w-10 h-10 mx-auto flex items-center justify-center rounded-xl bg-[var(--bg-raised)] border border-[var(--border-hairline)]">
        <Loader className="h-5 w-5 text-[var(--accent-ink)] animate-spin" strokeWidth={1.5} />
      </div>
      <h3 className="text-base font-medium text-[var(--text-primary)]">Compiling evaluation scorecard</h3>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Evaluating domain accuracy, STAR evidence, technical clarity, and hiring bar alignment.
      </p>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--bg-app)]/95 flex items-center justify-center p-6">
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
  const [theme, setTheme] = useState<"cosmic-dark" | "nordic-slate">(() => {
    return (localStorage.getItem("recruiter_theme") as "cosmic-dark" | "nordic-slate") || "cosmic-dark";
  });
  const [scannerPrefill, setScannerPrefill] = useState<{ role: string; jd: string } | null>(null);

  const showNotification = useCallback((message: string, type: "success" | "error" | "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const handleSetTheme = (newTheme: "cosmic-dark" | "nordic-slate") => {
    setTheme(newTheme);
    localStorage.setItem("recruiter_theme", newTheme);
    showNotification(
      `UI Theme switched to ${newTheme === "nordic-slate" ? "Light Mode" : "Dark Mode"}`,
      "success"
    );
  };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-cosmic-dark", "theme-nordic-slate");
    root.classList.add(`theme-${theme}`);
  }, [theme]);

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
    rag: "RAG Knowledge",
    resume: "Resume Scanner",
    jobs: "Roles & Tracker",
    dashboard: "Analytics",
    study: "Study Hub",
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
            <div className="min-h-screen bg-[#050914] text-[#F4F7FC] flex flex-col items-center justify-center gap-3">
              <Loader className="h-6 w-6 text-[#60A5FA] animate-spin" strokeWidth={1.5} />
              <p className="text-xs font-mono text-[#A2AEC1]">Initializing NEURAL Admin Console</p>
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
    <div className={`flex min-h-screen text-[var(--text-primary)] font-sans theme-${theme} bg-[var(--bg-app)]`}>
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetTab}
        currentUser={currentUser}
        onOpenProfile={() => handleSetTab("profile")}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
        <header className="sticky top-0 z-40 h-16 bg-[var(--bg-app)]/90 backdrop-blur-md border-b border-[var(--border-hairline)] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-xl bg-[var(--bg-raised)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="5" cy="14" r="2.2" fill="var(--accent)" />
                <circle cx="15" cy="6" r="2.2" fill="var(--accent-gold, #DFB95B)" />
                <path d="M6.8 12.6C9.4 10.6 10.6 9.4 13.2 7.4" stroke="var(--text-secondary)" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
              <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                {tabTitleMap[activeTab] || "Workspace"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-1 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-1 rounded-full">
              <button
                type="button"
                aria-label="Switch to Light Mode"
                onClick={() => handleSetTheme("nordic-slate")}
                title="Light Mode"
                className={`p-1.5 rounded-full transition-colors flex items-center justify-center cursor-pointer ${
                  theme === "nordic-slate"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sun className="h-4 w-4" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                aria-label="Switch to Dark Mode"
                onClick={() => handleSetTheme("cosmic-dark")}
                title="Dark Mode"
                className={`p-1.5 rounded-full transition-colors flex items-center justify-center cursor-pointer ${
                  theme === "cosmic-dark"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Moon className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSetTab("profile")}
              className="flex items-center gap-2 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] px-2.5 sm:px-3.5 py-1.5 rounded-full cursor-pointer transition-colors"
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
              <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[110px] sm:max-w-[200px]">
                <span className="hidden sm:inline text-[var(--text-muted)] font-normal">Candidate: </span>
                {currentUser.name}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          <ToastBanner notification={notification} topClass="top-18" />

          {interviewFlow.isEvaluationLoading && <EvaluationLoadingState />}

          {!interviewFlow.isEvaluationLoading && activeTab === "home" && (
            <HomeDashboard
              currentUser={currentUser}
              sessionsHistory={workspace.sessionsHistory}
              onStartInterview={() => handleSetTab("interview")}
              onExploreCompanies={() => handleSetTab("jobs")}
              onNavigateToStudy={() => handleSetTab("study")}
              onNavigateToResume={() => handleSetTab("resume")}
              onNavigateToCalibrate={() => handleSetTab("calibrate")}
            />
          )}

          <WorkspaceErrorBoundary onResetWorkspace={() => handleSetTab("home")}>
            <Suspense
              fallback={
                <div className="py-20 text-center space-y-3 animate-fade-in">
                  <Loader className="h-6 w-6 text-[var(--accent-ink)] animate-spin mx-auto" strokeWidth={1.5} />
                  <p className="text-xs text-[var(--text-muted)] font-mono">Loading workspace module</p>
                </div>
              }
            >
            {!interviewFlow.isEvaluationLoading && activeTab === "interview" && (
              <>
                {!interviewFlow.activeSessionQuestions && !interviewFlow.latestFeedbackReport && (
                  <InterviewWizard
                    onStartSimulation={interviewFlow.handleStartSimulation}
                    isAnalyzing={interviewFlow.isWizardAnalyzing}
                    sessionsHistory={workspace.sessionsHistory}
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

            {!interviewFlow.isEvaluationLoading && activeTab === "jobs" && (
              <JobsExplorer
                applications={workspace.applications}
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

            {!interviewFlow.isEvaluationLoading && activeTab === "dashboard" && (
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

            {!interviewFlow.isEvaluationLoading && activeTab === "study" && (
              <StudyHub
                currentUser={currentUser}
                savedStarStories={workspace.savedStarStories}
                onSaveStarStory={workspace.handleSaveStarStory}
                onDeleteStarStory={workspace.handleDeleteStarStory}
                onUseTemplate={interviewFlow.handlePracticeJobDirect}
              />
            )}

            {!interviewFlow.isEvaluationLoading && activeTab === "profile" && (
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

            {!interviewFlow.isEvaluationLoading && activeTab === "resume" && (
              <EnterpriseResumeScanner
                currentUser={currentUser}
                initialTargetRole={scannerPrefill?.role}
                initialJobDescription={scannerPrefill?.jd}
              />
            )}

            {!interviewFlow.isEvaluationLoading && activeTab === "calibrate" && <VoiceCalibrator />}

            {!interviewFlow.isEvaluationLoading && activeTab === "rag" && <RAGKnowledgeHub />}
            </Suspense>
          </WorkspaceErrorBoundary>

          <footer
            id="recruiter-footer"
            className="mt-auto pt-6 pb-2 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-center justify-between text-[11px] text-[var(--text-muted)] font-mono tracking-wide gap-2"
          >
            <span>&copy; {new Date().getFullYear()} Recruiter AI Pro. All rights reserved.</span>
            <div className="flex gap-3 text-[11px] text-[var(--text-muted)]">
              <span>Session Auth &amp; Security Controls Active</span>
              <span>·</span>
              <span>SQLite Workspace</span>
            </div>
          </footer>
        </main>
      </div>

      <BottomNav activeTab={activeTab} setActiveTab={handleSetTab} currentUser={currentUser} />
    </div>
  );
}
