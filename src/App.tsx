import React, { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { Loader, Moon, Sparkles, Sun } from "lucide-react";
import { AppTab, parseAppRoute, routeToPath } from "./lib/router";
import { InterviewSession } from "./types";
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
      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
      : notification.type === "error"
      ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
      : "bg-indigo-500/15 border-indigo-500/30 text-indigo-300";

  return (
    <div
      className={`fixed ${topClass} right-6 z-50 p-4 rounded-xl border shadow-lg max-w-sm animate-slide-up flex gap-3 items-start text-xs font-mono backdrop-blur-md ${toneClass}`}
    >
      <span className="w-2 h-2 rounded-full bg-current mt-1.5 shrink-0" />
      <p>{notification.message}</p>
    </div>
  );
}

function EvaluationLoadingState({ fullscreen = false }: { fullscreen?: boolean }) {
  const inner = (
    <div className="text-center max-w-xl mx-auto space-y-5 animate-fade-in">
      <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
        <Loader className="h-10 w-10 text-[#6D5EF8] animate-spin" />
        <Sparkles className="h-4 w-4 text-[#6D5EF8] absolute m-auto animate-pulse" />
      </div>
      <h3 className="text-base font-bold text-white">Compiling AI Evaluation Scorecard...</h3>
      <p className="text-xs text-slate-400 font-mono leading-relaxed">
        Evaluating domain accuracy, STAR evidence, technical clarity, and structured hiring bar alignment...
      </p>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-[#09090B]/95 backdrop-blur-xl flex items-center justify-center p-6">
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

  const showNotification = useCallback((message: string, type: "success" | "error" | "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const handleSetTheme = (newTheme: "cosmic-dark" | "nordic-slate") => {
    setTheme(newTheme);
    localStorage.setItem("recruiter_theme", newTheme);
    showNotification(
      `UI Theme switched to ${newTheme === "nordic-slate" ? "Light Mode" : "Present (Dark) Mode"}`,
      "success"
    );
  };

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
        workspace.setSessionsHistory((current) => {
          const found = current.find((s) => s.id === parsed.interviewId);
          if (found) {
            interviewFlow.hydrateReplayFromSession(found);
          }
          return current;
        });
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
    workspace.setSessionsHistory,
    interviewFlow.hydrateReplayFromSession,
    interviewFlow.clearReplayReport
  ]);

  const handleSetTab = (tab: string) => {
    interviewFlow.clearReplayReport();
    navigateTo(tab as AppTab);
  };

  if (!workspace.currentUser || authResetRoute.active) {
    return (
      <>
        <ToastBanner notification={notification} topClass="top-5" />
        <AuthPage
          onLoginSuccess={() => {
            setAuthResetRoute({ active: false, token: "" });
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
      </>
    );
  }

  if (workspace.currentUser && interviewFlow.activeSessionQuestions) {
    return (
      <>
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
            onExitSession={() => {
              interviewFlow.setActiveSessionQuestions(null);
              navigateTo("home");
              showNotification("Exited live simulation session.", "info");
            }}
          />
        </WorkspaceErrorBoundary>
      </>
    );
  }

  const currentUser = workspace.currentUser;

  return (
    <div className={`flex min-h-screen text-[var(--text-main,#F4F4F5)] font-sans theme-${theme} bg-[var(--bg-app,#09090B)]`}>
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetTab}
        currentUser={currentUser}
        onOpenProfile={() => handleSetTab("profile")}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
        <header className="sticky top-0 z-40 bg-[#09090B]/70 backdrop-blur-xl border-b border-white/10 px-6 py-3.5 flex items-center justify-between shadow-[0_4px_20px_0_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-2 glass-pill px-3 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]" />
            <span className="text-[10px] font-bold text-slate-300 uppercase font-mono tracking-wider">
              Recruiter Agent Active
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 glass-pill p-1 rounded-xl">
              <button
                type="button"
                aria-label="Switch to Light Mode"
                onClick={() => handleSetTheme("nordic-slate")}
                title="Light Mode (Sun)"
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                  theme === "nordic-slate"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Switch to Dark Mode"
                onClick={() => handleSetTheme("cosmic-dark")}
                title="Present Mode (Moon)"
                className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                  theme === "cosmic-dark"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 glass-pill px-3 py-1 rounded-xl">
              <div className="w-5 h-5 rounded-full overflow-hidden bg-slate-800 border border-white/20 flex items-center justify-center shrink-0">
                {currentUser.profilePhoto ? (
                  <img
                    src={currentUser.profilePhoto}
                    alt="User"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[10px]">{currentUser.avatarEmoji || "🦊"}</span>
                )}
              </div>
              <span className="text-[10.5px] font-bold text-slate-200 font-mono">
                Candidate: {currentUser.name}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 flex flex-col p-6 max-w-7xl w-full mx-auto space-y-6">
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
                  <Loader className="h-7 w-7 text-[#6D5EF8] animate-spin mx-auto" />
                  <p className="text-xs text-slate-400 font-mono">Loading workspace module...</p>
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
                onApplicationSubmitted={workspace.handleApplicationPersisted}
                onApplicationStatusChange={workspace.handleApplicationStatusChange}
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
              />
            )}

            {!interviewFlow.isEvaluationLoading && activeTab === "resume" && (
              <EnterpriseResumeScanner currentUser={currentUser} />
            )}

            {!interviewFlow.isEvaluationLoading && activeTab === "calibrate" && <VoiceCalibrator />}

            {!interviewFlow.isEvaluationLoading && activeTab === "rag" && <RAGKnowledgeHub />}
            </Suspense>
          </WorkspaceErrorBoundary>

          {activeTab === "profile" && (
            <footer
              id="recruiter-footer"
              className="mt-auto pt-6 pb-2 border-t border-[#1F2937]/40 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 font-mono tracking-wide gap-2"
            >
              <span>&copy; {new Date().getFullYear()} Recruiter AI Pro. All rights reserved.</span>
              <div className="flex gap-3 text-[10px] text-slate-600">
                <span>Session Auth &amp; Security Controls Active</span>
                <span>•</span>
                <span>SQLite Workspace</span>
              </div>
            </footer>
          )}
        </main>
      </div>

      <BottomNav activeTab={activeTab} setActiveTab={handleSetTab} currentUser={currentUser} />
    </div>
  );
}
