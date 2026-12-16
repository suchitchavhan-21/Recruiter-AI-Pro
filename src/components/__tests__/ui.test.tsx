import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React from "react";

let render: typeof import("@testing-library/react").render;
let cleanup: typeof import("@testing-library/react").cleanup;
let fireEvent: typeof import("@testing-library/react").fireEvent;
let screen: typeof import("@testing-library/react").screen;
let waitFor: typeof import("@testing-library/react").waitFor;

let HomeDashboard: typeof import("../HomeDashboard").default;
let BottomNav: typeof import("../BottomNav").default;
let AnalyticsView: typeof import("../AnalyticsView").default;
let JobsExplorer: typeof import("../JobsExplorer").default;
let BoardroomDrawer: typeof import("../boardroom/BoardroomDrawer").BoardroomDrawer;
let ActiveInterview: typeof import("../ActiveInterview").default;
let ProfileSettings: typeof import("../ProfileSettings").default;
let AdminPanel: typeof import("../AdminPanel").default;
let RAGKnowledgeHub: typeof import("../RAGKnowledgeHub").default;
let AuthPage: typeof import("../auth/AuthPage").default;
let ForgotPasswordForm: typeof import("../auth/ForgotPasswordForm").ForgotPasswordForm;
let ResetPasswordForm: typeof import("../auth/ResetPasswordForm").ResetPasswordForm;
let EmailVerification: typeof import("../auth/EmailVerification").EmailVerification;
let FeedbackReport: typeof import("../FeedbackReport").default;
let StudyHub: typeof import("../StudyHub").default;
let InterviewWizard: typeof import("../InterviewWizard").default;
let EnterpriseResumeScanner: typeof import("../EnterpriseResumeScanner").default;
let VoiceCalibrator: typeof import("../VoiceCalibrator").default;
let Sidebar: typeof import("../Sidebar").default;
let WorkspaceErrorBoundary: typeof import("../WorkspaceErrorBoundary").WorkspaceErrorBoundary;
let BoardroomTopBar: typeof import("../boardroom/BoardroomTopBar").BoardroomTopBar;
let BoardroomControlDock: typeof import("../boardroom/BoardroomControlDock").BoardroomControlDock;
let QuestionGlassCard: typeof import("../boardroom/QuestionGlassCard").QuestionGlassCard;
let CandidateDesk: typeof import("../boardroom/CandidateDesk").CandidateDesk;
let CandidateVideoTile: typeof import("../boardroom/CandidateVideoTile").CandidateVideoTile;
let AudioSettingsModal: typeof import("../boardroom/AudioSettingsModal").AudioSettingsModal;
let ExitConfirmModal: typeof import("../boardroom/ExitConfirmModal").ExitConfirmModal;
let PresentationModal: typeof import("../boardroom/PresentationModal").PresentationModal;
let HumanAvatar: typeof import("../boardroom/HumanAvatar").HumanAvatar;
let apiFetch: typeof import("../../lib/api").apiFetch;
let mapBackendInterview: typeof import("../../hooks/useAuthWorkspace").mapBackendInterview;

const originalFetch = globalThis.fetch;
let dom: JSDOM;

function setMockFetch(mockImpl: typeof fetch) {
  globalThis.fetch = mockImpl;
  if (dom?.window) {
    dom.window.fetch = mockImpl;
  }
}

function installDomGlobals(instance: JSDOM) {
  const { window } = instance;

  (globalThis as any).window = window;
  (globalThis as any).document = window.document;
  (globalThis as any).localStorage = window.localStorage;
  (globalThis as any).HTMLElement = window.HTMLElement;
  (globalThis as any).Element = window.Element;
  (globalThis as any).Node = window.Node;
  (globalThis as any).Event = window.Event;
  (globalThis as any).CustomEvent = window.CustomEvent;
  (globalThis as any).MouseEvent = window.MouseEvent;
  (globalThis as any).HTMLInputElement = window.HTMLInputElement;
  (globalThis as any).HTMLSelectElement = window.HTMLSelectElement;
  (globalThis as any).HTMLTextAreaElement = window.HTMLTextAreaElement;
  (globalThis as any).getComputedStyle = window.getComputedStyle.bind(window);
  (globalThis as any).FileReader = window.FileReader;
  (globalThis as any).requestAnimationFrame =
    window.requestAnimationFrame?.bind(window) || ((cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
  (globalThis as any).cancelAnimationFrame =
    window.cancelAnimationFrame?.bind(window) || ((id: any) => clearTimeout(id));
  Object.defineProperty(globalThis, "navigator", {
    value: window.navigator,
    configurable: true,
    writable: true
  });
}

describe("Frontend Component Behavior Tests (jsdom + @testing-library/react)", () => {
  before(async () => {
    dom = new JSDOM("<!doctype html><html><body></body></html>", {
      url: "http://localhost:3000"
    });
    installDomGlobals(dom);

    const rtl = await import("@testing-library/react");
    render = rtl.render;
    cleanup = rtl.cleanup;
    fireEvent = rtl.fireEvent;
    screen = rtl.screen;
    waitFor = rtl.waitFor;

    HomeDashboard = (await import("../HomeDashboard")).default;
    BottomNav = (await import("../BottomNav")).default;
    AnalyticsView = (await import("../AnalyticsView")).default;
    JobsExplorer = (await import("../JobsExplorer")).default;
    BoardroomDrawer = (await import("../boardroom/BoardroomDrawer")).BoardroomDrawer;
    ActiveInterview = (await import("../ActiveInterview")).default;
    ProfileSettings = (await import("../ProfileSettings")).default;
    AdminPanel = (await import("../AdminPanel")).default;
    RAGKnowledgeHub = (await import("../RAGKnowledgeHub")).default;
    AuthPage = (await import("../auth/AuthPage")).default;
    ForgotPasswordForm = (await import("../auth/ForgotPasswordForm")).ForgotPasswordForm;
    ResetPasswordForm = (await import("../auth/ResetPasswordForm")).ResetPasswordForm;
    EmailVerification = (await import("../auth/EmailVerification")).EmailVerification;
    FeedbackReport = (await import("../FeedbackReport")).default;
    StudyHub = (await import("../StudyHub")).default;
    InterviewWizard = (await import("../InterviewWizard")).default;
    EnterpriseResumeScanner = (await import("../EnterpriseResumeScanner")).default;
    VoiceCalibrator = (await import("../VoiceCalibrator")).default;
    Sidebar = (await import("../Sidebar")).default;
    WorkspaceErrorBoundary = (await import("../WorkspaceErrorBoundary")).WorkspaceErrorBoundary;
    BoardroomTopBar = (await import("../boardroom/BoardroomTopBar")).BoardroomTopBar;
    BoardroomControlDock = (await import("../boardroom/BoardroomControlDock")).BoardroomControlDock;
    QuestionGlassCard = (await import("../boardroom/QuestionGlassCard")).QuestionGlassCard;
    CandidateDesk = (await import("../boardroom/CandidateDesk")).CandidateDesk;
    CandidateVideoTile = (await import("../boardroom/CandidateVideoTile")).CandidateVideoTile;
    AudioSettingsModal = (await import("../boardroom/AudioSettingsModal")).AudioSettingsModal;
    ExitConfirmModal = (await import("../boardroom/ExitConfirmModal")).ExitConfirmModal;
    PresentationModal = (await import("../boardroom/PresentationModal")).PresentationModal;
    HumanAvatar = (await import("../boardroom/HumanAvatar")).HumanAvatar;
    apiFetch = (await import("../../lib/api")).apiFetch;
    mapBackendInterview = (await import("../../hooks/useAuthWorkspace")).mapBackendInterview;
  });

  afterEach(() => {
    cleanup();
    setMockFetch(originalFetch);
  });

  after(() => {
    dom?.window.close();
  });

  it("HomeDashboard displays honest empty state, accurate latest vs average benchmarks, and real calibration status", () => {
    dom.window.localStorage.clear();
    const emptyRender = render(
      React.createElement(HomeDashboard, {
        currentUser: {
          id: "u1",
          name: "Alex Rivera",
          email: "alex@example.com",
          roleTitle: "Candidate Engineer",
          joinedAt: "2026-01-01",
          avatarEmoji: "🦊"
        },
        sessionsHistory: [],
        onStartInterview: () => {}
      })
    );
    assert.ok(emptyRender.getByText(/Welcome back,/i));
    assert.ok(emptyRender.getByText("Alex"));
    assert.ok(emptyRender.getAllByText("No sessions yet").length >= 1);
    assert.equal(emptyRender.getByTestId("latest-benchmark-value").textContent, "—");
    assert.equal(emptyRender.getByTestId("active-track-value").textContent, "Not assessed");
    assert.ok(emptyRender.queryByText(/84% Match/i) === null, "Expected no fabricated 84% Match text");
    assert.ok(
      emptyRender.queryByText(/Voice & whiteboard ready/i) === null,
      "Expected no unconditional static Voice & whiteboard ready claim"
    );
    assert.ok(
      emptyRender.queryByText(/General engineering/i) === null,
      "Expected no fake General engineering active track on empty state"
    );
    assert.ok(emptyRender.getByText("Not calibrated"));
    emptyRender.unmount();

    // Single-session grammar & values
    const singleRender = render(
      React.createElement(HomeDashboard, {
        sessionsHistory: [
          {
            id: "s1",
            timestamp: "Today",
            company: "Stripe",
            role: "Backend Engineer",
            persona: "architect",
            analysis: { difficulty: "Senior", skills: [], companyTrends: "", questions: [] },
            answers: [],
            evaluation: {
              overallRating: "Strong Hire",
              overallFeedback: "Solid",
              strengths: [],
              improvements: [],
              questionBreakdown: []
            },
            score: 91
          }
        ],
        onStartInterview: () => {}
      })
    );
    assert.ok(singleRender.getByText("91% Avg (1 run)"));
    assert.equal(singleRender.getByTestId("latest-benchmark-value").textContent, "91%");
    assert.equal(singleRender.getByTestId("active-track-value").textContent, "Stripe · Backend Engineer");
    singleRender.unmount();

    // Multi-session: latest benchmark MUST reflect latest session (94%), distinct from average (82%)
    dom.window.localStorage.setItem("voice_calibrated_active", "true");
    dom.window.localStorage.setItem("voice_calibrated_wpm", "142");
    const multiRender = render(
      React.createElement(HomeDashboard, {
        sessionsHistory: [
          {
            id: "s-old",
            timestamp: "2026-01-10T10:00:00Z",
            company: "Amazon",
            role: "SDE II",
            persona: "architect",
            analysis: { difficulty: "Mid", skills: [], companyTrends: "", questions: [] },
            answers: [],
            evaluation: {
              overallRating: "Lean Hire",
              overallFeedback: "Good",
              strengths: [],
              improvements: [],
              questionBreakdown: []
            },
            score: 70
          },
          {
            id: "s-new",
            timestamp: "2026-02-15T10:00:00Z",
            company: "Stripe",
            role: "Staff Backend Engineer",
            persona: "architect",
            analysis: { difficulty: "Staff", skills: [], companyTrends: "", questions: [] },
            answers: [],
            evaluation: {
              overallRating: "Strong Hire",
              overallFeedback: "Excellent",
              strengths: [],
              improvements: [],
              questionBreakdown: []
            },
            score: 94
          }
        ],
        onStartInterview: () => {}
      })
    );
    assert.ok(multiRender.getByText("82% Avg (2 runs)"));
    assert.equal(multiRender.getByTestId("latest-benchmark-value").textContent, "94%");
    assert.equal(multiRender.getByTestId("active-track-value").textContent, "Stripe · Staff Backend Engineer");
    assert.ok(multiRender.getByText("142 WPM"));
    assert.ok(multiRender.getByText("Calibrated"));
    assert.ok(multiRender.getByText("Audio profile calibrated"));
    dom.window.localStorage.clear();
  });

  it("HomeDashboard wires every primary CTA, telemetry action, preparation tool, and role pattern to its callback with company handoff", () => {
    const calls = {
      interview: 0,
      resume: 0,
      companies: 0,
      study: 0,
      calibrate: 0
    };
    const companyArgs: Array<string | undefined> = [];

    render(
      React.createElement(HomeDashboard, {
        currentUser: null,
        sessionsHistory: [],
        onStartInterview: () => {
          calls.interview += 1;
        },
        onNavigateToResume: () => {
          calls.resume += 1;
        },
        onExploreCompanies: (company) => {
          calls.companies += 1;
          companyArgs.push(company);
        },
        onNavigateToStudy: () => {
          calls.study += 1;
        },
        onNavigateToCalibrate: () => {
          calls.calibrate += 1;
        }
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Start mock interview/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Audit resume$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Explore roles/i }));
    fireEvent.click(screen.getByRole("button", { name: /Audio check/i }));
    fireEvent.click(screen.getByRole("button", { name: /Open boardroom/i }));

    // All 4 Preparation Tools cards
    fireEvent.click(screen.getByRole("button", { name: /Mock interview boardroom/i }));
    fireEvent.click(screen.getByRole("button", { name: /ATS resume audit/i }));
    fireEvent.click(screen.getByRole("button", { name: /Roles & application tracker/i }));
    fireEvent.click(screen.getByRole("button", { name: /STAR story bank & study hub/i }));

    // Role pattern templates + browse all
    fireEvent.click(screen.getByRole("button", { name: /Explore Google practice template/i }));
    fireEvent.click(screen.getByRole("button", { name: /Explore Netflix practice template/i }));
    fireEvent.click(screen.getByRole("button", { name: /Browse all role templates/i }));

    assert.equal(calls.interview, 3, "Expected Start mock interview + Open boardroom + Mock interview boardroom");
    assert.equal(calls.resume, 2, "Expected Audit resume + ATS resume audit");
    assert.equal(calls.companies, 5, "Expected Explore roles + Tracker + Google + Netflix + Browse all");
    assert.deepEqual(companyArgs, [undefined, undefined, "Google", "Netflix", undefined]);
    assert.equal(calls.study, 1, "Expected STAR story bank & study hub");
    assert.equal(calls.calibrate, 1, "Expected Audio check");
  });

  it("HomeDashboard truthfully reflects real microphone readiness, active live meter, cleanup, and permission denial", async () => {
    let trackStopped = false;
    const origMediaDevices = dom.window.navigator.mediaDevices;

    Object.defineProperty(dom.window.navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [
            {
              stop: () => {
                trackStopped = true;
              }
            }
          ]
        })
      }
    });

    try {
      render(
        React.createElement(HomeDashboard, {
          currentUser: null,
          sessionsHistory: [],
          onStartInterview: () => {}
        })
      );

      assert.equal(screen.getByTestId("mic-status-label").textContent, "Microphone not connected");
      assert.equal(screen.queryByRole("meter"), null);

      fireEvent.click(screen.getByRole("button", { name: /Test mic/i }));
      await waitFor(() => {
        assert.equal(screen.getByTestId("mic-status-label").textContent, "Microphone active");
        assert.ok(screen.getByRole("meter", { name: /Live microphone input level/i }));
      });

      fireEvent.click(screen.getByRole("button", { name: /Stop mic/i }));
      assert.equal(trackStopped, true, "Expected active MediaStream track to stop on Stop mic");
      assert.equal(screen.getByTestId("mic-status-label").textContent, "Microphone not connected");
      cleanup();

      // Permission denied flow
      Object.defineProperty(dom.window.navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => {
            throw new Error("NotAllowedError");
          }
        }
      });

      render(
        React.createElement(HomeDashboard, {
          currentUser: null,
          sessionsHistory: [],
          onStartInterview: () => {}
        })
      );
      fireEvent.click(screen.getByRole("button", { name: /Test mic/i }));
      await waitFor(() => {
        assert.equal(screen.getByTestId("mic-status-label").textContent, "Microphone permission denied");
      });
    } finally {
      Object.defineProperty(dom.window.navigator, "mediaDevices", {
        configurable: true,
        value: origMediaDevices
      });
    }
  });

  it("BottomNav renders 5 primary controls and opens More drawer with RAG Knowledge Base marked active", () => {
    let selected = "";
    render(
      React.createElement(BottomNav, {
        activeTab: "rag",
        setActiveTab: (tab) => {
          selected = tab;
        }
      })
    );
    assert.ok(screen.getByRole("button", { name: "Overview" }));
    assert.ok(screen.getByRole("button", { name: "Interview" }));
    assert.ok(screen.getByRole("button", { name: "Resume" }));
    assert.ok(screen.getByRole("button", { name: "Tracker" }));
    assert.ok(screen.queryByRole("button", { name: "Voice" }) === null);

    fireEvent.click(screen.getByRole("button", { name: /More navigation options/i }));
    const ragBtn = screen.getByRole("button", { name: /RAG Knowledge Base/i });
    assert.equal(ragBtn.getAttribute("aria-current"), "page");
    fireEvent.click(ragBtn);
    assert.equal(selected, "rag");
  });

  it("AnalyticsView renders 'Not assessed' for empty tracks and displays real DB analytics", async () => {
    setMockFetch((async () =>
      new Response(
        JSON.stringify({
          success: true,
          stats: {
            totalInterviews: 1,
            avgScore: 86,
            atsScore: 79,
            matchScore: 82,
            resumeCount: 1,
            latestResumeName: "alex_resume.pdf",
            latestResumeTargetRole: "Backend Engineer"
          },
          competencies: [
            { subject: "Technical Depth", score: 88, sampleCount: 3, fullMark: 100 },
            { subject: "Behavioral STAR", score: null, sampleCount: 0, fullMark: 100 }
          ],
          improvements: ["Expand chaos testing depth"]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch);

    render(
      React.createElement(AnalyticsView, {
        currentUser: {
          id: "u1",
          name: "Alex Rivera",
          email: "alex@example.com",
          roleTitle: "Engineer",
          joinedAt: "2026-01-01",
          avatarEmoji: "🦊"
        },
        sessionsHistory: [],
        onStartInterview: () => {}
      })
    );

    await waitFor(() => {
      assert.ok(screen.getByText(/79% ATS/));
    });

    fireEvent.click(screen.getByRole("button", { name: /Performance/i }));
    await waitFor(() => {
      assert.ok(screen.getByText("Technical Depth"));
    });
    assert.ok(screen.getByText("88% (3)"));
    assert.ok(screen.getByText("Not assessed"));
  });

  it("JobsExplorer exposes honest practice templates + manual Log Application modal without fake LinkedIn/Naukri apply", async () => {
    let submittedApp: any = null;
    let statusUpdated: { id: string; status: string } | null = null;

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/csrf-token")) {
        return new Response(JSON.stringify({ csrfToken: "test-csrf-token" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (url.endsWith("/api/applications") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            application: {
              id: "app-new-1",
              company: "Acme Corp",
              role: "Backend Engineer",
              roleCategory: "Engineering",
              status: "Submitted",
              notes: "Applied directly on company site"
            }
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/applications/") && url.endsWith("/status") && init?.method === "PATCH") {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(JobsExplorer, {
        applications: [
          {
            id: "existing-1",
            timestamp: "2026-02-01T00:00:00Z",
            companyId: "stripe",
            companyName: "Stripe",
            roleTitle: "API Engineer",
            roleCategory: "Engineering",
            applicantName: "Alex",
            applicantEmail: "alex@example.com",
            coverLetter: "",
            status: "Submitted",
            appliedSlot: "Manual Tracker",
            screeningFeedback: "Phone screen soon",
            matchScore: 0
          }
        ],
        onPracticeJob: () => {},
        onApplicationSubmitted: (app) => {
          submittedApp = app;
        },
        onApplicationStatusChange: (id, status) => {
          statusUpdated = { id, status };
        }
      })
    );

    assert.ok(screen.queryByText(/LinkedIn Easy Apply/i) === null, "Expected no LinkedIn Easy Apply text");
    assert.ok(screen.queryByText(/Naukri Fast-Track/i) === null, "Expected no Naukri Fast-Track text");
    assert.ok(screen.getByText(/Practice Role Templates & Application Tracker/i));

    // Switch to My Tracker tab and update existing application status
    fireEvent.click(screen.getByRole("button", { name: /My Tracker/i }));
    const statusSelect = screen.getByLabelText("Update status for API Engineer") as HTMLSelectElement;
    fireEvent.change(statusSelect, { target: { value: "Screening" } });
    await waitFor(() => {
      assert.deepEqual(statusUpdated, { id: "existing-1", status: "Screening" });
    });

    // Open Log Application modal and submit manual record
    fireEvent.click(screen.getByRole("button", { name: /Log Application/i }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Stripe"), { target: { value: "Acme Corp" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Senior Backend Engineer"), {
      target: { value: "Backend Engineer" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Save to Tracker/i }));

    await waitFor(() => {
      assert.equal(submittedApp?.companyName, "Acme Corp");
    });
  });

  it("BoardroomDrawer coach tab shows real word counts and WPM without fabricated gaze/confidence stats", () => {
    render(
      React.createElement(BoardroomDrawer, {
        sidebarType: "coach",
        onClose: () => {},
        onSelectTab: () => {},
        currentQuestion: {
          id: 1,
          text: "Describe your caching strategy.",
          type: "technical",
          expectedFocus: "Cache invalidation & TTL"
        },
        currentQuestionIndex: 0,
        totalQuestions: 5,
        roleName: "Backend Engineer",
        answerText:
          "We implemented Redis write-through caching with short TTLs and idempotency keys across thirty words here to validate exact delivery pace measurement during live interview simulations.",
        onAnswerChange: () => {},
        isListening: false,
        onToggleListening: () => {},
        soundBars: [20, 30, 40],
        checkSituation: false,
        checkTask: false,
        checkAction: false,
        checkResult: false,
        duration: 15,
        scratchNotes: "",
        onScratchNotesChange: () => {},
        currentPanel: [],
        getDynamicCoachFeedback: () => ({
          concepts: ["Write-through", "Cache Stampede", "TTL"],
          starSituation: "Describe high-read load",
          starAction: "Detail cache eviction",
          focusHint: "Focus on stale read prevention."
        }),
        formatTime: (s) => `${s}s`,
        onSubmitAnswer: () => {},
        isLastQuestion: false
      })
    );

    assert.ok(screen.queryByText(/gaze adjusted/i) === null, "Expected no fabricated gaze adjusted text");
    assert.ok(screen.getByText(/Local transcript word count and STAR keyword coverage cues/i));
    assert.ok(screen.getByText("Cache Stampede"));
  });

  it("apiFetch deduplicates concurrent 401 refresh requests via HttpOnly cookies without persisting JWTs in localStorage", async () => {
    let refreshCalls = 0;
    let refreshed = false;
    dom.window.localStorage.setItem("access_token", "stale-leftover");
    dom.window.localStorage.setItem("refresh_token", "stale-leftover-refresh");

    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/csrf-token")) {
        return new Response(JSON.stringify({ csrfToken: "csrf-refresh-1" }), { status: 200 });
      }
      if (url.endsWith("/api/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 25));
        refreshed = true;
        return new Response(
          JSON.stringify({
            success: true,
            csrfToken: "csrf-refresh-2"
          }),
          { status: 200 }
        );
      }
      if (!refreshed) {
        return new Response(JSON.stringify({ error: { code: "TOKEN_EXPIRED" } }), { status: 401 });
      }
      return new Response(JSON.stringify({ ok: true, url }), { status: 200 });
    }) as typeof fetch);

    const results = await Promise.all([apiFetch("/api/one"), apiFetch("/api/two"), apiFetch("/api/three")]);
    assert.equal(refreshCalls, 1);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200, 200]
    );
    assert.equal(dom.window.localStorage.getItem("access_token"), null);
    assert.equal(dom.window.localStorage.getItem("refresh_token"), null);
    dom.window.localStorage.clear();
  });

  it("ActiveInterview reveals question subtitle via fallback timer when speechSynthesis.onstart does not fire", async () => {
    class MockUtterance {
      text: string;
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: any = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const prevSynth = (dom.window as any).speechSynthesis;
    const prevGlobalSynth = (globalThis as any).speechSynthesis;
    const prevUtterance = (globalThis as any).SpeechSynthesisUtterance;

    const silentSynth = {
      cancel: () => {},
      getVoices: () => [],
      speak: () => {},
      onvoiceschanged: null
    };
    (dom.window as any).speechSynthesis = silentSynth;
    (globalThis as any).speechSynthesis = silentSynth;
    (globalThis as any).SpeechSynthesisUtterance = MockUtterance;

    try {
      const targetText = "How do you prevent write skew anomalies under snapshot isolation?";
      render(
        React.createElement(ActiveInterview, {
          questions: [
            {
              id: 1,
              text: targetText,
              type: "technical",
              expectedFocus: "MVCC serializability"
            }
          ],
          currentQuestionIndex: 0,
          onNextQuestion: () => {},
          onFinishInterview: () => {},
          persona: "architect",
          companyName: "CockroachDB",
          roleName: "Staff Engineer",
          interviewerCount: 1,
          onExitSession: () => {}
        })
      );

      await waitFor(
        () => {
          assert.ok(screen.getByText(/write skew anomalies/i));
        },
        { timeout: 3000 }
      );
    } finally {
      if (prevSynth === undefined) delete (dom.window as any).speechSynthesis;
      else (dom.window as any).speechSynthesis = prevSynth;
      if (prevGlobalSynth === undefined) delete (globalThis as any).speechSynthesis;
      else (globalThis as any).speechSynthesis = prevGlobalSynth;
      if (prevUtterance === undefined) delete (globalThis as any).SpeechSynthesisUtterance;
      else (globalThis as any).SpeechSynthesisUtterance = prevUtterance;
    }
  });

  it("preserves ISO timestamps for locale-independent streak math and deletes tracked applications", async () => {
    const todayIso = new Date().toISOString();
    const mapped = mapBackendInterview({
      id: "sess-iso-1",
      createdAt: todayIso,
      company: "Stripe",
      role: "Staff Engineer",
      persona: "architect",
      score: 94,
      questions: [],
      answers: []
    });
    assert.equal(mapped.timestamp, todayIso);

    setMockFetch((async () => new Response("{}", { status: 404 })) as typeof fetch);
    render(
      React.createElement(AnalyticsView, {
        currentUser: null,
        sessionsHistory: [mapped],
        onStartInterview: () => {}
      })
    );
    assert.ok(screen.getByText(/1 Day/));
    cleanup();

    let deletedId = "";
    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/applications/app-del-1") && init?.method === "DELETE") {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(JobsExplorer, {
        applications: [
          {
            id: "app-del-1",
            timestamp: todayIso,
            companyId: "linear",
            companyName: "Linear",
            roleTitle: "Infra Engineer",
            roleCategory: "Engineering",
            applicantName: "Alex",
            applicantEmail: "alex@example.com",
            coverLetter: "",
            status: "Submitted",
            appliedSlot: "Manual Tracker",
            screeningFeedback: "",
            matchScore: 0
          }
        ],
        onPracticeJob: () => {},
        onApplicationDeleted: (id) => {
          deletedId = id;
        }
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /My Tracker/i }));
    fireEvent.click(screen.getByLabelText("Delete application for Infra Engineer"));
    await waitFor(() => {
      assert.equal(deletedId, "app-del-1");
    });
  });

  it("ProfileSettings lists/revokes active sessions and confirms permanent account deletion", async () => {
    let deletedAccountCalled = false;
    let deletedCallbackFired = false;

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/sessions") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            success: true,
            sessions: [
              {
                id: "sess-device-1",
                browser: "Chrome 132",
                operatingSystem: "Windows",
                ipAddress: "127.0.0.1",
                loginTime: new Date().toISOString(),
                isActive: true
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/api/sessions/sess-device-1") && init?.method === "DELETE") {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.endsWith("/api/account") && init?.method === "DELETE") {
        deletedAccountCalled = true;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(ProfileSettings, {
        currentUser: {
          id: "u-prof-1",
          name: "Alex",
          email: "alex@example.com",
          roleTitle: "Candidate Engineer",
          joinedAt: "2026-01-01T00:00:00Z",
          avatarEmoji: "🦊"
        },
        onAccountDeleted: () => {
          deletedCallbackFired = true;
        }
      })
    );

    await waitFor(() => {
      assert.ok(screen.getByText(/Chrome 132/));
    });

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    await waitFor(() => {
      assert.ok(screen.queryByText(/Chrome 132/) === null, "Expected revoked session Chrome 132 to be removed");
    });

    fireEvent.click(screen.getByRole("button", { name: /Delete Account/i }));
    fireEvent.change(screen.getByPlaceholderText("Type DELETE"), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Permanent Delete/i }));

    await waitFor(() => {
      assert.equal(deletedAccountCalled, true);
      assert.equal(deletedCallbackFired, true);
    });
  });

  it("BottomNav displays Admin Console in More drawer exclusively for admin users", () => {
    render(
      React.createElement(BottomNav, {
        activeTab: "home",
        setActiveTab: () => {},
        currentUser: {
          id: "u-cand",
          name: "Cand",
          email: "c@example.com",
          roleTitle: "Candidate Engineer",
          joinedAt: "2026-01-01T00:00:00Z",
          avatarEmoji: "🦊",
          role: "candidate"
        }
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /More navigation options/i }));
    assert.ok(screen.queryByRole("button", { name: /Admin Console/i }) === null, "Candidate should not see Admin nav");
    cleanup();

    render(
      React.createElement(BottomNav, {
        activeTab: "admin",
        setActiveTab: () => {},
        currentUser: {
          id: "u-adm",
          name: "Admin",
          email: "a@example.com",
          roleTitle: "Super Admin",
          joinedAt: "2026-01-01T00:00:00Z",
          avatarEmoji: "🛡️",
          role: "super_admin",
          isAdmin: true
        }
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /More navigation options/i }));
    const adminBtn = screen.getByRole("button", { name: /Admin Console/i });
    assert.equal(adminBtn.getAttribute("aria-current"), "page");
  });

  it("ActiveInterview shows unsupported notice instead of faking listening state when SpeechRecognition is absent", () => {
    const prevRec = (dom.window as any).SpeechRecognition;
    const prevWebkitRec = (dom.window as any).webkitSpeechRecognition;
    delete (dom.window as any).SpeechRecognition;
    delete (dom.window as any).webkitSpeechRecognition;

    try {
      render(
        React.createElement(ActiveInterview, {
          questions: [{ id: 1, text: "Explain CAP theorem.", type: "technical", expectedFocus: "Consistency" }],
          currentQuestionIndex: 0,
          onNextQuestion: () => {},
          onFinishInterview: () => {},
          persona: "architect",
          companyName: "Stripe",
          roleName: "Backend Engineer",
          interviewerCount: 1
        })
      );

      fireEvent.click(screen.getByRole("button", { name: /Voice Stream/i }));
      const micBtn = screen.getByTitle(/Start Live Voice Answer/i);
      fireEvent.click(micBtn);
      assert.ok(screen.getByText(/Live speech recognition is unsupported in this browser/i));
    } finally {
      if (prevRec !== undefined) (dom.window as any).SpeechRecognition = prevRec;
      if (prevWebkitRec !== undefined) (dom.window as any).webkitSpeechRecognition = prevWebkitRec;
    }
  });

  it("AdminPanel loads users/overview and executes status toggle and audited deletion", async () => {
    let statusPayload: any = null;
    let deletedPayload: any = null;

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/admin/me/security")) {
        return new Response(
          JSON.stringify({
            success: true,
            security: {
              userId: "u-admin-1",
              email: "admin@example.com",
              role: "super_admin",
              roleTitle: "Super Admin",
              permissions: ["admin:access", "overview:read", "users:read", "users:suspend", "users:delete", "audit:read"],
              mfaEnabled: false,
              recoveryCodesRemaining: 0,
              freshAuthRemainingSeconds: 600
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/overview")) {
        return new Response(
          JSON.stringify({
            success: true,
            overview: {
              totalUsers: 2,
              activeAdmins: 1,
              suspendedUsers: 0,
              activeSessions: 1,
              interviewsCount: 0,
              resumesCount: 0,
              aiCalls24h: 0,
              ragDocsCount: 0,
              deniedOrFailed24h: 0,
              roleBreakdown: [{ role: "super_admin", count: 1 }, { role: "candidate", count: 1 }]
            },
            securityHighlights: {
              lockedAccounts: 0,
              deniedAuthz24h: 0,
              tokenReuseAlerts7d: 0,
              mfaAdoption: { enabled: 0, totalAdmins: 1 }
            }
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/users?") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            success: true,
            total: 1,
            piiUnmasked: true,
            users: [
              {
                id: "u-target-1",
                fullName: "Target Candidate",
                email: "target@example.com",
                role: "candidate",
                accountStatus: "active",
                emailVerified: true,
                createdAt: new Date().toISOString()
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/activities?") || url.startsWith("/api/admin/audit-logs?")) {
        return new Response(JSON.stringify({ success: true, total: 0, activities: [], logs: [] }), { status: 200 });
      }
      if (url.endsWith("/api/admin/users/u-target-1/status") && init?.method === "POST") {
        statusPayload = JSON.parse(String(init.body || "{}"));
        return new Response(JSON.stringify({ success: true, message: "Account status updated to blocked." }), { status: 200 });
      }
      if (url.endsWith("/api/admin/users/u-target-1") && init?.method === "DELETE") {
        deletedPayload = JSON.parse(String(init.body || "{}"));
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(AdminPanel, {
        currentUser: {
          id: "u-admin-1",
          name: "Root Admin",
          email: "admin@example.com",
          roleTitle: "Super Admin",
          joinedAt: new Date().toISOString(),
          avatarEmoji: "🛡️",
          role: "super_admin",
          isAdmin: true,
          permissions: ["admin:access", "overview:read", "users:read", "users:suspend", "users:delete", "audit:read"]
        }
      })
    );

    // Overview renders real SQLite KPI cards
    await waitFor(() => {
      assert.ok(screen.getByText(/Total Users/i));
      assert.ok(screen.getByText(/AI Token Usage/i));
    });

    // Collapsible desktop sidebar toggles cleanly
    fireEvent.click(screen.getByRole("button", { name: /Collapse sidebar/i }));
    assert.ok(screen.getByRole("button", { name: /Expand sidebar/i }));

    fireEvent.click(screen.getAllByRole("button", { name: /^User Management$/i })[0]);
    await waitFor(() => {
      assert.ok(screen.getByText("Target Candidate"));
    });

    fireEvent.click(screen.getByRole("button", { name: /Suspend/i }));
    const suspendReasonBox = await waitFor(() => screen.getByLabelText(/Audit Justification Reason/i));
    fireEvent.change(suspendReasonBox, { target: { value: "Suspicious activity review" } });
    fireEvent.click(screen.getByRole("button", { name: /Suspend Account/i }));
    await waitFor(() => {
      assert.deepEqual(statusPayload, { status: "blocked", reason: "Suspicious activity review" });
      assert.ok(screen.getByText("blocked"));
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete user target@example.com" }));
    const reasonBox = await waitFor(() => screen.getByLabelText(/Audit Justification Reason/i));
    fireEvent.change(reasonBox, { target: { value: "Account removal requested" } });
    fireEvent.click(screen.getByRole("button", { name: /Delete Permanently/i }));
    await waitFor(() => {
      assert.deepEqual(deletedPayload, { reason: "Account removal requested" });
      assert.ok(screen.queryByText("Target Candidate") === null, "Deleted user should disappear");
    });
  });

  it("AdminPanel hides restricted sections for limited support_admin permissions", async () => {
    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/admin/overview")) {
        return new Response(
          JSON.stringify({
            stats: {
              totalUsers: 5,
              activeUsers: 5,
              newRegistrations24h: 1,
              newRegistrations7d: 2,
              activeAdmins: 1,
              suspendedUsers: 0,
              activeSessions: 1,
              interviewsCount: 2,
              activeInterviewsCount: 1,
              completedInterviewsCount: 1,
              resumesCount: 2,
              aiCalls24h: 10,
              aiCalls7d: 25,
              aiTokens7d: 5000,
              aiDailySeries: [],
              ragDocsCount: 1,
              deniedOrFailed24h: 0,
              roleBreakdown: [{ role: "support_admin", count: 1 }]
            },
            securityHighlights: {
              lockedAccounts: 0,
              deniedAuthz24h: 0,
              tokenReuseAlerts7d: 0,
              mfaAdoption: { enabled: 1, totalAdmins: 1 }
            }
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/admin/users")) {
        return new Response(JSON.stringify({ users: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof fetch);

    render(
      React.createElement(AdminPanel, {
        currentUser: {
          id: "u-support-1",
          name: "Support Operator",
          email: "support@example.com",
          roleTitle: "Support Admin",
          joinedAt: new Date().toISOString(),
          avatarEmoji: "🛟",
          role: "support_admin",
          isAdmin: true,
          permissions: ["admin:access", "overview:read", "users:read", "sessions:read"]
        }
      })
    );

    await waitFor(() => {
      assert.ok(screen.getAllByRole("button", { name: /^Overview$/i }).length > 0);
      assert.ok(screen.getAllByRole("button", { name: /^User Management$/i }).length > 0);
      assert.ok(screen.getAllByRole("button", { name: /^Security Centre$/i }).length > 0);
      assert.ok(screen.getAllByRole("button", { name: /^My MFA & Step-Up$/i }).length > 0);
    });

    assert.equal(screen.queryByRole("button", { name: /^Roles & Permissions$/i }), null);
    assert.equal(screen.queryByRole("button", { name: /^Audit Logs$/i }), null);
    assert.equal(screen.queryByRole("button", { name: /^Platform Settings$/i }), null);
  });

  it("RAGKnowledgeHub displays active index stats and executes text ingestion and search", async () => {
    let ingestedBody: any = null;
    let searchQuerySent = "";

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/rag/status")) {
        return new Response(JSON.stringify({ success: true, status: "active" }), { status: 200 });
      }
      if (url.endsWith("/api/rag/documents")) {
        return new Response(JSON.stringify({ success: true, documents: [] }), { status: 200 });
      }
      if (url.endsWith("/api/rag/ingest") && init?.method === "POST") {
        ingestedBody = JSON.parse(String(init.body || "{}"));
        return new Response(JSON.stringify({ success: true, chunks_created: 2 }), { status: 201 });
      }
      if (url.endsWith("/api/rag/search") && init?.method === "POST") {
        const body = JSON.parse(String(init.body || "{}"));
        searchQuerySent = body.query;
        return new Response(
          JSON.stringify({
            results: [
              {
                chunk_id: "c1",
                document_id: "d1",
                document_title: "Redis Playbook",
                chunk_index: 0,
                text: "Use idempotency keys with Redis TTLs.",
                score: 0.91
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(React.createElement(RAGKnowledgeHub));

    await waitFor(() => {
      assert.ok(screen.getByText(/FAISS 768-D/i));
    });

    fireEvent.change(screen.getByPlaceholderText(/Distributed consensus rubric/i), {
      target: { value: "Redis Playbook" }
    });
    fireEvent.change(screen.getByPlaceholderText(/Paste technical requirements/i), {
      target: { value: "Always configure idempotency keys and bounded TTLs in Redis clusters." }
    });
    fireEvent.click(screen.getByRole("button", { name: /Chunk & index text/i }));

    await waitFor(() => {
      assert.equal(ingestedBody?.title, "Redis Playbook");
    });

    fireEvent.change(screen.getByPlaceholderText(/Search passages/i), {
      target: { value: "Redis idempotency" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Run semantic search/i }));

    await waitFor(() => {
      assert.equal(searchQuerySent, "Redis idempotency");
      assert.ok(screen.getByText(/Use idempotency keys with Redis TTLs/i));
    });
  });

  it("AuthPage, FeedbackReport, and StudyHub render core workflows cleanly", async () => {
    render(
      React.createElement(AuthPage, {
        onLoginSuccess: () => {},
        showNotification: () => {}
      })
    );
    assert.ok(screen.getByRole("heading", { name: "Sign in" }));
    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));
    assert.ok(screen.getByRole("heading", { name: "Create account" }));
    cleanup();

    render(
      React.createElement(FeedbackReport, {
        evaluation: {
          overallRating: "Strong Hire",
          score: 92,
          overallFeedback: "Clear distributed systems trade-offs.",
          strengths: ["Strong consistency reasoning"],
          improvements: ["Mention tail latency percentiles"],
          questionBreakdown: [
            {
              questionText: "Design a rate limiter.",
              critique: "Covered token bucket well.",
              modelAnswer: "Use Redis Lua scripts for atomic token updates.",
              score: 92
            }
          ]
        },
        onBackToDashboard: () => {},
        onNavigateToStudy: () => {},
        questions: [{ id: 1, text: "Design a rate limiter.", type: "technical", expectedFocus: "Atomicity" }],
        answers: [{ questionId: 1, questionText: "Design a rate limiter.", type: "technical", answerText: "Token bucket in Redis." }]
      })
    );
    assert.ok(screen.getByText("Strong Hire"));
    assert.ok(screen.getByText(/Clear distributed systems trade-offs/i));
    cleanup();

    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/evaluate-star")) {
        return new Response(
          JSON.stringify({
            overallRating: "Strong Hire",
            critiqueSituation: "Clear scale target",
            critiqueTask: "Well scoped",
            critiqueAction: "Detailed rollout",
            critiqueResult: "Quantified p99 win",
            expertModelStory: "Reduced checkout p99 by 45%."
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    let savedStoryPayload: any = null;
    render(
      React.createElement(StudyHub, {
        currentUser: null,
        savedStarStories: [],
        onSaveStarStory: async (story) => {
          savedStoryPayload = story;
          return true;
        },
        onDeleteStarStory: async () => {}
      })
    );
    fireEvent.change(screen.getByPlaceholderText(/Describe the context/i), { target: { value: "Checkout latency spike" } });
    fireEvent.change(screen.getByPlaceholderText(/What was your specific mandate/i), { target: { value: "Cut p99 below 200ms" } });
    fireEvent.change(screen.getByPlaceholderText(/Explain technologies/i), { target: { value: "Added Redis cache" } });
    fireEvent.change(screen.getByPlaceholderText(/Quantify latency/i), { target: { value: "p99 dropped 45%" } });
    fireEvent.click(screen.getByRole("button", { name: /Grade STAR Story Narrative/i }));

    await waitFor(() => {
      assert.ok(screen.getByText(/Reduced checkout p99 by 45%/i));
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Story to Answer Bank/i }));
    await waitFor(() => {
      assert.equal(savedStoryPayload?.situation, "Checkout latency spike");
    });
  });

  it("Sidebar enforces role-gated Admin Console visibility and WorkspaceErrorBoundary recovers from render errors", () => {
    let selectedTab = "";
    let openedProfile = false;

    render(
      React.createElement(Sidebar, {
        activeTab: "home",
        setActiveTab: (t) => {
          selectedTab = t;
        },
        currentUser: {
          id: "u1",
          name: "Candidate",
          email: "c@example.com",
          roleTitle: "Candidate Engineer",
          joinedAt: "2026-01-01T00:00:00Z",
          avatarEmoji: "🦊",
          role: "candidate"
        },
        onOpenProfile: () => {
          openedProfile = true;
        }
      })
    );
    assert.ok(screen.queryByRole("button", { name: /Admin Console/i }) === null, "Candidate must not see Admin Console");
    fireEvent.click(screen.getByRole("button", { name: /RAG Knowledge/i }));
    assert.equal(selectedTab, "rag");
    fireEvent.click(screen.getByRole("button", { name: /Profile Active/i }));
    assert.equal(openedProfile, true);
    cleanup();

    render(
      React.createElement(Sidebar, {
        activeTab: "admin",
        setActiveTab: () => {},
        currentUser: {
          id: "u2",
          name: "Root",
          email: "a@example.com",
          roleTitle: "Platform Admin",
          joinedAt: "2026-01-01T00:00:00Z",
          avatarEmoji: "🛡️",
          role: "platform_admin",
          isAdmin: true
        },
        onOpenProfile: () => {}
      })
    );
    assert.ok(screen.getByRole("button", { name: /Admin Console/i }));
    cleanup();

    let resetCalled = false;
    let shouldThrow = true;
    const Bomb = () => {
      if (shouldThrow) throw new Error("Simulated widget crash");
      return React.createElement("div", null, "Recovered cleanly");
    };
    const origConsoleError = console.error;
    console.error = () => {};
    try {
      render(
        React.createElement(
          WorkspaceErrorBoundary,
          {
            onResetWorkspace: () => {
              resetCalled = true;
              shouldThrow = false;
            },
            children: React.createElement(Bomb)
          }
        )
      );
      assert.ok(screen.getByText(/Workspace Module Interrupted/i));
      assert.ok(screen.getByText(/Simulated widget crash/i));
      fireEvent.click(screen.getByRole("button", { name: /Recover Workspace/i }));
      assert.equal(resetCalled, true);
      assert.ok(screen.getByText("Recovered cleanly"));
    } finally {
      console.error = origConsoleError;
    }
  });

  it("ForgotPasswordForm, ResetPasswordForm OTP/grant steps, and EmailVerification handle form submission", async () => {
    let forgotEmail = "";
    render(
      React.createElement(ForgotPasswordForm, {
        isLoading: false,
        onSubmit: (d) => {
          forgotEmail = d.email;
        },
        onNavigateLogin: () => {}
      })
    );
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "reset@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Send verification code/i }));
    assert.equal(forgotEmail, "reset@example.com");
    cleanup();

    let otpChecked: { email: string; otp: string } | null = null;
    let resetSubmitted: any = null;
    render(
      React.createElement(ResetPasswordForm, {
        recoveryEmail: "reset@example.com",
        successNotice: "Code sent",
        isLoading: false,
        onVerifyOtp: async (email, otp) => {
          otpChecked = { email, otp };
          return "grant-abc-123";
        },
        onSubmit: (d) => {
          resetSubmitted = d;
        },
        onNavigateLogin: () => {}
      })
    );
    fireEvent.change(screen.getByPlaceholderText("12345678"), { target: { value: "87654321" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify 8-digit code/i }));
    await waitFor(() => {
      assert.deepEqual(otpChecked, { email: "reset@example.com", otp: "87654321" });
      assert.ok(screen.getByPlaceholderText("Min. 8 characters"));
    });
    fireEvent.change(screen.getByPlaceholderText("Min. 8 characters"), { target: { value: "StrongPass123!" } });
    fireEvent.change(screen.getByPlaceholderText("Re-enter new password"), { target: { value: "StrongPass123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Update password/i }));
    assert.equal(resetSubmitted?.token, "grant-abc-123");
    assert.equal(resetSubmitted?.password, "StrongPass123!");
    cleanup();

    let verifyClicked = false;
    render(
      React.createElement(EmailVerification, {
        email: "verify@example.com",
        verificationLink: "http://localhost:3000/api/auth/verify-email?token=abc",
        isLoading: false,
        onVerifyAndLogin: () => {
          verifyClicked = true;
        }
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Verify Email & Sign In/i }));
    assert.equal(verifyClicked, true);
  });

  it("InterviewWizard validates custom company input, steps through stages, and launches simulation", () => {
    let launchedConfig: any = null;
    render(
      React.createElement(InterviewWizard, {
        isAnalyzing: false,
        sessionsHistory: [],
        onStartSimulation: (cfg) => {
          launchedConfig = cfg;
        }
      })
    );

    // Selecting Custom company without entering name triggers validation error
    fireEvent.click(screen.getByRole("button", { name: /Custom/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    assert.ok(screen.getByText(/Please specify your custom company name/i));

    // Switch back to Google preset and advance through all 8 steps
    fireEvent.click(screen.getByRole("button", { name: /Google/i }));
    for (let step = 1; step < 8; step++) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /Begin Simulation/i }));
    assert.equal(launchedConfig?.company, "Google");
    assert.ok(launchedConfig?.jdText.length >= 10);
  });

  it("EnterpriseResumeScanner validates file type/size client-side, selects 2026 role + level, and scans valid resume files", async () => {
    let scanCalled = false;
    let postedBody: any = null;
    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/resumes") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ success: true, resumes: [] }), { status: 200 });
      }
      if (url.endsWith("/api/scan-resume") && init?.method === "POST") {
        scanCalled = true;
        postedBody = JSON.parse(String(init.body || "{}"));
        return new Response(
          JSON.stringify({
            success: true,
            resumeId: "res-ui-1",
            seniorityLevel: postedBody.seniorityLevel || "Senior",
            atsScore: 87,
            atsMatch: 84,
            parsedText: "Senior AI / LLM Engineer\n- Scaled RAG + pgvector",
            recruiterExecutiveSummary: "Strong AI systems background.",
            grammarIssues: [],
            roadmapRecommendations: [],
            roleAlignment: {
              targetRoleAlignmentScore: 84,
              detectedCurrentRole: postedBody.targetRole || "AI / LLM Engineer",
              targetRoleAlignmentFeedback: "Solid match.",
              presentTechSkills: ["RAG", "Embeddings"],
              missingTechSkills: ["Evaluation"]
            }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    const { container } = render(
      React.createElement(EnterpriseResumeScanner, {
        currentUser: { id: "u1", name: "Alex", email: "alex@example.com", roleTitle: "Engineer", joinedAt: "2026-01-01", avatarEmoji: "🦊" }
      })
    );

    const roleSelect = container.querySelector("#scanner-target-role") as HTMLSelectElement;
    const levelSelect = container.querySelector("#scanner-seniority-level") as HTMLSelectElement;
    assert.ok(roleSelect);
    assert.ok(levelSelect);
    const optionValues = Array.from(roleSelect.options).map((o) => o.value);
    assert.ok(optionValues.includes("AI / LLM Engineer"));
    assert.ok(optionValues.includes("MLOps / Eval Engineer"));
    assert.ok(optionValues.includes("Security Engineer"));
    assert.ok(optionValues.includes("Product Manager"));
    assert.ok(optionValues.includes("Staff / Principal Engineer"));

    fireEvent.change(roleSelect, { target: { value: "AI / LLM Engineer" } });
    fireEvent.change(levelSelect, { target: { value: "Staff" } });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    assert.ok(fileInput);

    // Reject unsupported executable extension
    const badFile = new dom.window.File(["binary"], "malware.exe", { type: "application/octet-stream" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await waitFor(() => {
      assert.ok(screen.getByText(/Unsupported file format/i));
    });
    assert.equal(scanCalled, false);

    // Fill optional Target Job Description before scanning
    const jdInput = container.querySelector("#scanner-jd-input") as HTMLTextAreaElement;
    assert.ok(jdInput);
    fireEvent.change(jdInput, { target: { value: "Seeking AI / LLM Engineer with RAG, pgvector, and TypeScript experience." } });

    // Accept valid txt resume and render ATS score
    const validResume = new dom.window.File(
      ["Alex Rivera - Staff AI / LLM Engineer with 6+ years building RAG and pgvector pipelines cutting latency by 40%."],
      "alex_resume.txt",
      { type: "text/plain" }
    );
    fireEvent.change(fileInput, { target: { files: [validResume] } });
    await waitFor(() => {
      assert.equal(scanCalled, true);
      assert.equal(postedBody?.targetRole, "AI / LLM Engineer");
      assert.equal(postedBody?.seniorityLevel, "Staff");
      assert.ok(screen.getAllByText(/87%/).length >= 1);
    });
  });

  it("VoiceCalibrator switches calibration tabs and persists calibrated profile", () => {
    let savedSettings: any = null;
    dom.window.localStorage.clear();

    render(
      React.createElement(VoiceCalibrator, {
        onCalibrationComplete: (s) => {
          savedSettings = s;
        }
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /3\. Synthesis Tuner/i }));
    assert.ok(screen.getByText(/Voice Playback Calibration/i));

    fireEvent.click(screen.getByRole("button", { name: /Save Voice Profile Settings/i }));
    assert.equal(dom.window.localStorage.getItem("voice_calibrated_active"), "true");
    assert.equal(savedSettings?.speakingPace, "Perfect");
    dom.window.localStorage.clear();
  });

  it("Boardroom subcomponents render controls, warnings, modals, and Escape close cleanly", () => {
    let submittedSkip: boolean | null = null;
    let closedExit = false;
    let finishedEarly = false;
    let closedAudio = false;
    let closedPresentation = false;

    render(
      React.createElement(
        "div",
        null,
        React.createElement(BoardroomTopBar, {
          companyName: "Stripe",
          roleName: "Staff Engineer",
          duration: 65,
          isPaused: false,
          onTogglePause: () => {},
          currentQuestionIndex: 0,
          questions: [{ id: 1, text: "Explain Raft leader election.", type: "technical", expectedFocus: "Quorums" }],
          onOpenAudioSettings: () => {},
          voiceEnabled: true,
          onToggleVoice: () => {},
          onOpenExitModal: () => {},
          formatTime: (s: number) => `${s}s`
        }),
        React.createElement(HumanAvatar, {
          id: 0,
          name: "Sarah Jenkins",
          role: "VP People",
          focus: "Behavioral",
          isActive: true,
          isSpeaking: true,
          isThinking: false,
          accentColor: "#818cf8"
        }),
        React.createElement(CandidateVideoTile, {
          cameraOn: false,
          onToggleCamera: () => {},
          micOn: true,
          onToggleMic: () => {},
          isListening: false,
          soundBars: [20, 30, 40],
          candidateName: "Alex"
        }),
        React.createElement(QuestionGlassCard, {
          question: { id: 1, text: "Explain Raft leader election.", type: "technical", expectedFocus: "Quorums" },
          questionNumber: 1,
          totalQuestions: 3,
          speakerName: "David Chen",
          speakerRole: "Principal Architect",
          speakerImg: "/assets/david.png",
          onReplayAudio: () => {},
          isSpeaking: false
        }),
        React.createElement(CandidateDesk, {
          answerText: "",
          onAnswerChange: () => {},
          isListening: false,
          onToggleListening: () => {},
          soundBars: [20, 30],
          isGeneratingDraft: false,
          onGenerateDraft: () => {},
          onSubmitAnswer: (skip) => {
            submittedSkip = skip;
          },
          isLastQuestion: false,
          checkSituation: false,
          checkTask: false,
          checkAction: false,
          checkResult: false,
          currentQuestionIndex: 0
        }),
        React.createElement(BoardroomControlDock, {
          micOn: true,
          onToggleMic: () => {},
          cameraOn: false,
          onToggleCamera: () => {},
          showCaptions: true,
          onToggleCaptions: () => {},
          handRaised: false,
          onToggleHandRaised: () => {},
          onOpenPresentation: () => {},
          voiceEnabled: true,
          onToggleVoice: () => {},
          onOpenAudioSettings: () => {},
          activeSidebar: null,
          onSelectSidebar: () => {},
          onOpenExitModal: () => {}
        }),
        React.createElement(ExitConfirmModal, {
          isOpen: true,
          onClose: () => {
            closedExit = true;
          },
          onConfirmExit: () => {},
          onFinishEarly: () => {
            finishedEarly = true;
          },
          questionsAnswered: 1,
          totalQuestions: 3
        }),
        React.createElement(AudioSettingsModal, {
          isOpen: true,
          onClose: () => {
            closedAudio = true;
          },
          voicePitch: 1.0,
          onVoicePitchChange: () => {},
          voiceRate: 1.0,
          onVoiceRateChange: () => {},
          voiceVolume: 1.0,
          onVoiceVolumeChange: () => {},
          voiceEnabled: true,
          onToggleVoice: () => {},
          onTestVoice: () => {}
        }),
        React.createElement(PresentationModal, {
          isOpen: true,
          onClose: () => {
            closedPresentation = true;
          },
          roleName: "Staff Engineer",
          companyName: "Stripe"
        })
      )
    );

    assert.ok(screen.getByText(/Explain Raft leader election/i));
    assert.ok(screen.getByText(/Leave Live Boardroom/i));
    assert.ok(screen.getByText(/Audio & Voice Synthesis Calibration/i));
    assert.ok(screen.getByText(/Executive Boardroom Screen Share/i));

    // Empty answer triggers warning, then Submit Anyway submits skip=true
    fireEvent.click(screen.getByRole("button", { name: /Submit Answer & Next Question/i }));
    assert.ok(screen.getByText(/Your answer is currently empty/i));
    fireEvent.click(screen.getByRole("button", { name: /Submit Anyway/i }));
    assert.equal(submittedSkip, true);

    fireEvent.click(screen.getByRole("button", { name: /Finish Early & View Evaluation/i }));
    assert.equal(finishedEarly, true);

    // Escape closes all open dialogs
    fireEvent.keyDown(dom.window, { key: "Escape" });
    assert.equal(closedExit, true);
    assert.equal(closedAudio, true);
    assert.equal(closedPresentation, true);
  });

  it("PresentationModal dynamically binds question brief, editable whiteboard nodes, and code scratchpad attachments", () => {
    const attachments: string[] = [];

    render(
      React.createElement(PresentationModal, {
        isOpen: true,
        onClose: () => {},
        roleName: "Staff Frontend Engineer",
        companyName: "Vercel",
        questionText: "How do you optimize streaming SSR hydration waterfalls?",
        questionType: "technical",
        expectedFocus: "Streaming boundaries, bundle splitting, INP",
        onAttachToAnswer: (snippet) => attachments.push(snippet)
      })
    );

    // Static demo-ware copy is gone; dynamic question brief is rendered
    assert.ok(screen.queryByText(/250,000 requests per second/i) === null);
    assert.ok(screen.getByText(/How do you optimize streaming SSR hydration waterfalls\?/i));
    assert.ok(screen.getByText(/Streaming boundaries, bundle splitting, INP/i));

    // Switch to Whiteboard tab, add custom node, and attach diagram
    fireEvent.click(screen.getByRole("button", { name: /Whiteboard/i }));
    fireEvent.change(screen.getByLabelText("Component label"), { target: { value: "Edge Router" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Node/i }));
    assert.ok(screen.getAllByText(/Edge Router/).length >= 1);
    fireEvent.click(screen.getByRole("button", { name: /Attach Diagram to Answer/i }));
    assert.equal(attachments.length, 1);
    assert.ok(attachments[0].includes("[Architecture Whiteboard]"));
    assert.ok(attachments[0].includes("Edge Router"));

    // Switch to Code Pad tab, edit snippet, and attach code
    fireEvent.click(screen.getByRole("button", { name: /Code Pad/i }));
    fireEvent.change(screen.getByLabelText("Interview code scratchpad"), {
      target: { value: "export function streamRoute() { return true; }" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Attach Code to Answer/i }));
    assert.equal(attachments.length, 2);
    assert.ok(attachments[1].includes("[Code Scratchpad"));
    assert.ok(attachments[1].includes("streamRoute"));
  });

  it("Sidebar and BottomNav reflect streamlined navigation without standalone Voice Tuner clutter", () => {
    render(
      React.createElement(
        "div",
        null,
        React.createElement(Sidebar, {
          activeTab: "home",
          setActiveTab: () => {},
          currentUser: { id: "u1", name: "Alex", email: "alex@example.com", roleTitle: "Engineer", joinedAt: "2026-01-01", avatarEmoji: "🦊", role: "candidate" },
          onOpenProfile: () => {}
        }),
        React.createElement(BottomNav, {
          activeTab: "home",
          setActiveTab: () => {},
          currentUser: { id: "u1", name: "Alex", email: "alex@example.com", roleTitle: "Engineer", joinedAt: "2026-01-01", avatarEmoji: "🦊", role: "candidate" }
        })
      )
    );

    assert.ok(screen.queryByText("Voice Tuner") === null);
    assert.ok(screen.queryByText("Voice") === null);
  });

  it("BoardroomDrawer inserts saved STAR stories and JobsExplorer cross-launches Audit Resume", () => {
    let draft = "";
    let auditedRole = "";

    const drawerRender = render(
      React.createElement(BoardroomDrawer, {
        sidebarType: "answer",
        onClose: () => {},
        onSelectTab: () => {},
        currentQuestion: {
          id: 1,
          text: "Describe a high-stakes production outage you resolved.",
          type: "behavioral",
          expectedFocus: "Ownership & root-cause rigor"
        },
        currentQuestionIndex: 0,
        totalQuestions: 5,
        roleName: "Backend Engineer",
        answerText: draft,
        onAnswerChange: (val) => {
          draft = val;
        },
        isListening: false,
        onToggleListening: () => {},
        soundBars: [20, 30],
        checkSituation: false,
        checkTask: false,
        checkAction: false,
        checkResult: false,
        duration: 15,
        scratchNotes: "",
        onScratchNotesChange: () => {},
        currentPanel: [],
        savedStarStories: [
          {
            id: "star-1",
            role: "Backend Engineer",
            company: "Stripe",
            title: "Webhook Retry Storm Mitigation",
            situation: "Webhook queue backed up during traffic spike.",
            task: "Stabilize delivery latency under 2s.",
            action: "Implemented exponential jitter and dead-letter partitioning.",
            result: "Reduced failed webhooks by 94%.",
            expertStory: "",
            timestamp: "2026-12-06T00:00:00.000Z"
          }
        ],
        getDynamicCoachFeedback: () => ({
          concepts: ["Ownership"],
          starSituation: "S",
          starAction: "A",
          focusHint: "H"
        }),
        formatTime: (s) => `${s}s`,
        onSubmitAnswer: () => {},
        isLastQuestion: false
      })
    );

    assert.ok(screen.getByText(/Webhook Retry Storm Mitigation/i));
    fireEvent.click(screen.getByRole("button", { name: /Insert STAR/i }));
    assert.ok(draft.includes("Webhook queue backed up"));
    assert.ok(draft.includes("Reduced failed webhooks by 94%."));
    drawerRender.unmount();

    render(
      React.createElement(JobsExplorer, {
        applications: [],
        onPracticeJob: () => {},
        onAuditResumeForJob: (role) => {
          auditedRole = role;
        }
      })
    );

    const auditButtons = screen.getAllByRole("button", { name: /Audit Resume/i });
    assert.ok(auditButtons.length >= 1);
    fireEvent.click(auditButtons[0]);
    assert.ok(auditedRole.length > 0);
  });

  it("verifies AuthPage removes shared-passcode UI + Scanner audit/comparison/export subtabs + AudioSettings Mic Check + BoardroomDrawer notes/board + Live Audio CTA", async () => {
    // 1. Root AuthPage wrapper never renders shared administrator passkey field
    const RootAuthPage = (await import("../AuthPage")).default;
    render(
      React.createElement(RootAuthPage, {
        onLoginSuccess: () => {},
        showNotification: () => {}
      })
    );
    assert.ok(screen.queryByPlaceholderText(/Enter administrator passkey/i) === null);
    assert.ok(screen.queryByRole("button", { name: /Administrator access/i }) === null);
    cleanup();

    // 2. EnterpriseResumeScanner + ScannerSummaryPanels + ScannerAuditTabs + ScannerComparisonAndExportTabs
    let patchScoreCalled = false;
    let scanRequests: any[] = [];
    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/resumes") && init?.method === "PATCH") {
        patchScoreCalled = true;
        return new Response("{}", { status: 200 });
      }
      if (url.startsWith("/api/resumes") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ resumes: [] }), { status: 200 });
      }
      if (url.endsWith("/api/scan-resume")) {
        const body = JSON.parse(String(init?.body || "{}"));
        scanRequests.push(body);
        const isRescan = typeof body.resumeText === "string" && body.resumeText.includes("38%");
        return new Response(
          JSON.stringify({
            success: true,
            resumeId: isRescan ? "res-tabs-2" : "res-tabs-1",
            keywordSource: "role_preset",
            atsScore: isRescan ? 89 : 81,
            atsMatch: isRescan ? 86 : 78,
            parsedText: isRescan
              ? "Alex Rivera\nWork History\nCut P99 by 38%.\nCore Competencies\nGo, PostgreSQL"
              : "Alex Rivera\nWork History\nBuilt scalable Go services.\nCore Competencies\nGo, PostgreSQL",
            recruiterExecutiveSummary: "Strong systems engineering alignment.",
            optimizedResumeText: "Alex Rivera\nWork History\nArchitected Go services cutting P99 latency 38%.",
            deterministicMetrics: {
              wordCount: 14,
              lineCount: 4,
              bulletCount: 1,
              quantifiedBulletCount: isRescan ? 1 : 0,
              quantifiedMetricTarget: 4,
              seniorityLevel: "Senior",
              keywordSource: "role_preset",
              contactSignals: { hasEmail: false, hasPhone: false, hasLinkedIn: false, hasGitHub: false },
              detectedSections: ["Experience", "Skills"],
              missingSections: ["Education", "Projects"],
              matchedRoleKeywords: ["Go", "PostgreSQL"],
              missingRoleKeywords: ["Kubernetes"],
              matchedConceptClusters: [],
              deterministicFormattingScore: 60,
              deterministicKeywordScore: 66
            },
            grammarIssues: [
              { id: "g1", category: "Impact", current: "Built scalable Go services.", suggested: "Architected Go services cutting P99 latency 38%.", reason: "Add quantitative impact." }
            ],
            roadmapRecommendations: [
              { id: "r1", priority: "High Priority", issue: "Quantify latency SLAs", explanation: "Add metrics", current: "Built scalable Go services.", suggested: "Cut P99 by 38%.", atsGain: "+6%" }
            ],
            roleAlignment: {
              targetRoleAlignmentScore: isRescan ? 86 : 78,
              detectedCurrentRole: "Backend Engineer",
              targetRoleAlignmentFeedback: "Solid base.",
              presentTechSkills: ["Go", "PostgreSQL"],
              missingTechSkills: ["Kubernetes"]
            },
            analysis: {
              summary: "Strong systems engineering alignment.",
              sections: {
                skills: { score: 80, found: ["Go", "PostgreSQL"], missing: ["Kubernetes"] },
                experience: { score: 82, feedback: "Good scope" },
                education: { score: 85, feedback: "BS CS" },
                projects: { score: 78, feedback: "Strong" },
                formatting: { score: 84, feedback: "Clean structure" }
              }
            }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch);

    const { container } = render(
      React.createElement(EnterpriseResumeScanner, {
        currentUser: { id: "u1", name: "Alex", email: "alex@example.com", roleTitle: "Engineer", joinedAt: "2026-01-01", avatarEmoji: "🦊" }
      })
    );
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new dom.window.File(["Alex Rivera Backend Engineer Go SQL"], "alex.txt", { type: "text/plain" })] }
    });
    await waitFor(() => {
      assert.equal(screen.getByTestId("measured-ats-score").textContent, "81");
    });

    // Verify Role preset match label when no JD was supplied & deterministic sections rendered in ATS Parameters
    assert.ok(screen.getByText(/Role preset match 78%/i));
    fireEvent.click(screen.getByRole("button", { name: /ATS Parameters/i }));
    assert.equal(screen.getAllByText("verified").length >= 2, true);

    fireEvent.click(screen.getByRole("button", { name: /Grammar Check/i }));
    assert.ok(screen.getByText(/Add quantitative impact/i));
    fireEvent.click(screen.getByRole("button", { name: /Skills & Keywords/i }));
    fireEvent.click(screen.getByRole("button", { name: /Experience Rewrites/i }));

    // Toggling Apply All Improvements updates working draft & estimate WITHOUT changing measured score or calling PATCH
    fireEvent.click(screen.getByRole("button", { name: /Optimization Roadmap/i }));
    fireEvent.click(screen.getByRole("button", { name: /Apply All Improvements/i }));
    assert.equal(patchScoreCalled, false, "Applying UI rewrites must NEVER call PATCH /api/resumes/:id to inflate measured score");
    assert.equal(screen.getByTestId("measured-ats-score").textContent, "81", "Measured ATS score must stay immutable until real rescan");
    assert.ok(screen.getByText(/Working draft estimate:/i));
    assert.ok(screen.getByText(/Before vs After Resume Comparison/i));

    // Clicking Rescan Revised Text calls POST /api/scan-resume with edited text and updates measured score
    fireEvent.click(screen.getByRole("button", { name: /Rescan Revised Text/i }));
    await waitFor(() => {
      assert.equal(scanRequests.length, 2);
      assert.equal(screen.getByTestId("measured-ats-score").textContent, "89");
      assert.ok(screen.getByText(/Baseline: 81% -> Rescanned: 89%/i));
    });

    fireEvent.click(screen.getByRole("button", { name: /Recruiter Review/i }));
    fireEvent.click(screen.getByRole("button", { name: /Exports/i }));
    cleanup();

    // 3. AudioSettingsModal Check Mic + CandidateDesk Gemini Live toggle + BoardroomDrawer notes/participants tabs
    let liveClicked = false;
    let scratchUpdated = "";
    render(
      React.createElement(
        "div",
        null,
        React.createElement(AudioSettingsModal, {
          isOpen: true,
          onClose: () => {},
          voicePitch: 1.0,
          onVoicePitchChange: () => {},
          voiceRate: 1.0,
          onVoiceRateChange: () => {},
          voiceVolume: 1.0,
          onVoiceVolumeChange: () => {},
          voiceEnabled: true,
          onToggleVoice: () => {},
          onTestVoice: () => {}
        }),
        React.createElement(CandidateDesk, {
          answerText: "Drafting response",
          onAnswerChange: () => {},
          isListening: false,
          onToggleListening: () => {},
          soundBars: [20, 40],
          isGeneratingDraft: false,
          onGenerateDraft: () => {},
          onSubmitAnswer: () => {},
          isLastQuestion: false,
          checkSituation: false,
          checkTask: false,
          checkAction: false,
          checkResult: false,
          currentQuestionIndex: 0,
          liveVoiceStatus: "idle",
          onToggleLiveVoice: () => {
            liveClicked = true;
          }
        }),
        React.createElement(BoardroomDrawer, {
          sidebarType: "notepad",
          onClose: () => {},
          onSelectTab: () => {},
          currentQuestion: { id: 1, text: "Design cache.", type: "technical", expectedFocus: "Eviction" },
          currentQuestionIndex: 0,
          totalQuestions: 3,
          roleName: "Backend Engineer",
          answerText: "",
          onAnswerChange: () => {},
          isListening: false,
          onToggleListening: () => {},
          soundBars: [20, 30],
          checkSituation: false,
          checkTask: false,
          checkAction: false,
          checkResult: false,
          duration: 12,
          scratchNotes: "Initial scratch note",
          onScratchNotesChange: (v) => {
            scratchUpdated = v;
          },
          currentPanel: [
            {
              id: 0,
              name: "Sarah Jenkins",
              role: "VP People",
              focus: "Behavioral",
              bio: "EQ",
              avatarUrl: "/assets/sarah.png",
              accentColor: "#818cf8",
              avatarVisuals: {
                skin: "#ffd8c2",
                lips: "#d16c6c",
                irisColor: "#3a5a81",
                eyeWidth: 8,
                eyeHeight: 8,
                mouthWidth: 16,
                mouthHeight: 4
              }
            }
          ],
          getDynamicCoachFeedback: () => ({ concepts: ["Eviction"], starSituation: "S", starAction: "A", focusHint: "H" }),
          formatTime: (s) => `${s}s`,
          onSubmitAnswer: () => {},
          isLastQuestion: false
        })
      )
    );

    fireEvent.click(screen.getByRole("button", { name: /Check Mic/i }));
    await waitFor(() => {
      assert.ok(screen.getByText(/Microphone hardware API is unavailable/i));
    });
    fireEvent.click(screen.getByRole("button", { name: /Voice Stream/i }));
    fireEvent.click(screen.getByRole("button", { name: /Gemini Live Audio/i }));
    assert.equal(liveClicked, true);
    fireEvent.change(screen.getByDisplayValue("Initial scratch note"), { target: { value: "Updated architecture scratch" } });
    assert.equal(scratchUpdated, "Updated architecture scratch");
  });

  it("supports Word-like TipTap Document Editor, suggestion accept/reject/custom-edit, save, re-analyze, diff, and same-format export", async () => {
    const apiRequests: Array<{ url: string; method: string; body?: any }> = [];
    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method || "GET";
      const body = typeof init?.body === "string" ? (() => { try { return JSON.parse(init.body); } catch { return init.body; } })() : undefined;
      apiRequests.push({ url, method, body });

      if (url.startsWith("/api/resumes") && method === "GET" && !url.includes("/export") && !url.includes("/revisions")) {
        return new Response(JSON.stringify({ resumes: [] }), { status: 200 });
      }
      if (url.endsWith("/api/scan-resume")) {
        return new Response(
          JSON.stringify({
            success: true,
            resumeId: "doc-edit-1",
            originalFormat: "docx",
            originalExtension: "docx",
            defaultExportFormat: "docx",
            hasOriginalFile: true,
            keywordSource: "role_preset",
            atsScore: 76,
            atsMatch: 74,
            baselineAtsScore: 76,
            parsedText: "Jordan Lee\nExperience\nBuilt Go APIs.\nManaged SQL clusters.",
            editorHtml: "<h1>Jordan Lee</h1><h2>Experience</h2><p>Built Go APIs.</p><p>Managed SQL clusters.</p>",
            editorText: "Jordan Lee\nExperience\nBuilt Go APIs.\nManaged SQL clusters.",
            suggestionStates: {},
            revisions: [{ id: "rev-1", revisionNumber: 1, label: "Initial Import", atsScore: 76, createdAt: "2026-12-15T10:00:00.000Z" }],
            grammarIssues: [
              { id: "g-1", category: "Impact", current: "Built Go APIs.", suggested: "Architected Go APIs reducing P99 by 32%.", reason: "Add measurable latency metric." }
            ],
            roadmapRecommendations: [
              { id: "r-2", priority: "Medium Priority", issue: "Expand database scale", explanation: "Clarify volume", current: "Managed SQL clusters.", suggested: "Operated multi-region PostgreSQL clusters.", atsGain: "+5%" }
            ],
            roleAlignment: { targetRoleAlignmentScore: 74, detectedCurrentRole: "Backend Engineer", targetRoleAlignmentFeedback: "Solid base.", presentTechSkills: ["Go"], missingTechSkills: ["Kubernetes"] },
            analysis: {
              summary: "Good base structure.",
              sections: {
                skills: { score: 74, found: ["Go"], missing: ["Kubernetes"] },
                experience: { score: 78, feedback: "Quantify latency" },
                education: { score: 85, feedback: "BS CS" },
                projects: { score: 75, feedback: "Good" },
                formatting: { score: 84, feedback: "Clean DOCX" }
              }
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/document") && method === "PUT") {
        return new Response(
          JSON.stringify({
            success: true,
            lastSavedAt: "2026-12-15T10:05:00.000Z",
            revisions: [
              { id: "rev-2", revisionNumber: 2, label: "Manual Save", atsScore: 76, createdAt: "2026-12-15T10:05:00.000Z" },
              { id: "rev-1", revisionNumber: 1, label: "Initial Import", atsScore: 76, createdAt: "2026-12-15T10:00:00.000Z" }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/reanalyze") && method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            resumeId: "doc-edit-1",
            originalFormat: "docx",
            defaultExportFormat: "docx",
            hasOriginalFile: true,
            atsScore: 88,
            atsMatch: 86,
            baselineAtsScore: 76,
            parsedText: "Jordan Lee\nExperience\nBuilt Go APIs.\nManaged SQL clusters.",
            editorHtml: body?.editorHtml || "",
            editorText: "Jordan Lee\nExperience\nArchitected Go APIs reducing P99 by 32%.\nManaged SQL clusters.",
            grammarIssues: [],
            roadmapRecommendations: [],
            revisions: [{ id: "rev-3", revisionNumber: 3, label: "Re-analyzed (88%)", atsScore: 88, createdAt: "2026-12-15T10:06:00.000Z" }],
            analysis: {
              summary: "Verified updated impact metrics.",
              sections: {
                skills: { score: 86, found: ["Go", "PostgreSQL"], missing: [] },
                experience: { score: 89, feedback: "Strong quantitative impact" },
                education: { score: 85, feedback: "BS CS" },
                projects: { score: 82, feedback: "Good" },
                formatting: { score: 86, feedback: "Clean DOCX" }
              }
            }
          }),
          { status: 200 }
        );
      }
      if (url.includes("/export")) {
        return new Response(new Blob(["PK\x03\x04mock-docx"]), {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "Content-Disposition": 'attachment; filename="jordan_edited.docx"',
            "X-Export-Format": "docx"
          }
        });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch);

    const { container } = render(
      React.createElement(EnterpriseResumeScanner, {
        currentUser: { id: "u1", name: "Jordan", email: "jordan@example.com", roleTitle: "Engineer", joinedAt: "2026-01-01", avatarEmoji: "🦊" }
      })
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new dom.window.File(["PK\x03\x04docx-bytes"], "jordan.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })] }
    });

    await waitFor(() => {
      assert.equal(screen.getByTestId("measured-ats-score").textContent, "76");
    });

    // Open Word-like Document Editor tab
    fireEvent.click(screen.getByRole("button", { name: /Document Editor/i }));
    await waitFor(() => {
      assert.ok(screen.getByTestId("resume-document-editor-surface"));
      assert.ok(screen.getByRole("button", { name: "Bold" }));
      assert.ok(screen.getByRole("button", { name: /Page Preview/i }));
    });

    // Reject second suggestion & accept first suggestion
    const rejectButtons = screen.getAllByRole("button", { name: /^Reject$/i });
    fireEvent.click(rejectButtons[0]);
    const acceptButtons = screen.getAllByRole("button", { name: /^Accept$/i });
    fireEvent.click(acceptButtons[0]);

    // Save draft manually
    fireEvent.click(screen.getByRole("button", { name: /Save Draft/i }));
    await waitFor(() => {
      assert.ok(apiRequests.some((r) => r.url.endsWith("/document") && r.method === "PUT"));
    });

    // Check Read-only Before vs After Diff shows rejected excluded list
    fireEvent.click(screen.getByRole("button", { name: /Before vs After/i }));
    assert.ok(screen.getByText(/Read-only Diff View/i));
    assert.ok(screen.getByText(/Rejected Suggestions — Excluded from Export/i));

    // Re-analyze saved edited document via real /reanalyze endpoint
    fireEvent.click(screen.getByRole("button", { name: /Rescan Revised Text/i }));
    await waitFor(() => {
      assert.ok(apiRequests.some((r) => r.url.endsWith("/reanalyze") && r.method === "POST"));
      assert.equal(screen.getByTestId("measured-ats-score").textContent, "88");
    });

    // Verify Exports tab renders Same-Format DOCX download & Original File download
    fireEvent.click(screen.getByRole("button", { name: /Exports/i }));
    const dlEdited = screen.getByRole("button", { name: /Download Edited DOCX/i });
    fireEvent.click(dlEdited);
    await waitFor(() => {
      assert.ok(apiRequests.some((r) => r.url.includes("/export?variant=edited&format=same")));
    });
  });

  it("StudyHub generates pre-interview JD Study Roadmap, InterviewWizard preserves custom style, and AnalyticsView shows rubric math", async () => {
    // 1. StudyHub JD Study Roadmap
    let capturedStudyBody: any = null;
    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/interviews/study-topics") && init?.method === "POST") {
        capturedStudyBody = JSON.parse(String(init.body || "{}"));
        return new Response(
          JSON.stringify({
            success: true,
            studyPlan: {
              roleTitle: "Senior Backend Engineer",
              seniorityLevel: "Senior",
              summary: "Focus on idempotent services and observability.",
              recommendedStudyOrder: ["Idempotent APIs"],
              handsOnDrills: ["Build outbox consumer"],
              mustKnowTopics: [
                {
                  id: "t-1",
                  topic: "Distributed Idempotency",
                  priority: "Core",
                  currentTechStandard: "2026 Outbox + OpenTelemetry",
                  whyItMatters: "Prevents duplicate side effects on retry.",
                  keyConcepts: ["Idempotency Key", "Outbox"],
                  studyChecklist: ["Compare at-least-once vs exactly-once"],
                  sampleQuestion: "How do you design an idempotent charge handler?",
                  structuredStudyGuide: "Store key atomically with domain write."
                }
              ]
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/api/analytics")) {
        return new Response(
          JSON.stringify({
            analytics: {
              totalInterviews: 0,
              averageScore: 0,
              bestScore: 0,
              resumeScore: 0,
              currentStreak: 0,
              competencies: []
            }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch);

    render(
      React.createElement(StudyHub, {
        currentUser: null,
        savedStarStories: [],
        onSaveStarStory: async () => true,
        onDeleteStarStory: async () => {}
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /JD Study Roadmap/i }));
    fireEvent.change(screen.getByPlaceholderText(/Paste the full job description/i), {
      target: { value: "Senior Backend Engineer building distributed payment APIs with Go and Kafka." }
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate JD Study Roadmap/i }));

    await waitFor(() => {
      assert.ok(screen.getByText("Distributed Idempotency"));
      assert.ok(screen.getByText(/2026 Outbox \+ OpenTelemetry/i));
      assert.ok(capturedStudyBody?.jd.includes("distributed payment APIs"));
    });
    cleanup();

    // 2. InterviewWizard preserves Any / Custom Format + focus
    let customLaunchCfg: any = null;
    render(
      React.createElement(InterviewWizard, {
        isAnalyzing: false,
        sessionsHistory: [],
        onStartSimulation: (cfg) => {
          customLaunchCfg = cfg;
        }
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Google/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i })); // Step 2
    fireEvent.click(screen.getByRole("button", { name: /Continue/i })); // Step 3
    fireEvent.click(screen.getByRole("button", { name: /Continue/i })); // Step 4
    fireEvent.click(screen.getByRole("button", { name: /Any \/ Custom Format/i }));
    fireEvent.change(screen.getByLabelText(/Custom Interview Format/i), {
      target: { value: "Clinical Product Case Study" }
    });
    for (let step = 4; step < 8; step++) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /Begin Simulation/i }));
    assert.equal(customLaunchCfg?.style, "custom");
    assert.equal(customLaunchCfg?.customStyleFocus, "Clinical Product Case Study");
    cleanup();

    // 3. AnalyticsView Performance tab exposes rubric & matrix methodology card
    render(
      React.createElement(AnalyticsView, {
        currentUser: null,
        sessionsHistory: [],
        onStartInterview: () => {}
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Performance/i }));
    assert.ok(screen.getByText(/How Interview Performance & Competency Matrix Work/i));
    assert.ok(screen.getByText(/Per-Question Scoring/i));
  });

  it("StudyHub Learn From Scratch tab creates C++ path, loads interactive lesson, grades practice, and launches mock interview", async () => {
    const lessonPayload = {
      id: "les-1",
      pathId: "path-1",
      moduleIndex: 0,
      title: "Stack Memory & RAII",
      status: "in_progress",
      bestScore: 0,
      attemptsCount: 0,
      lessonContent: {
        plainIntuition: "RAII ties cleanup directly to variable scope exit.",
        realWorldAnalogy: "Leaving a library checks your book automatically at the exit gate.",
        coreBlocks: [
          {
            heading: "Smart Pointer Cleanup",
            explanation: "unique_ptr frees memory deterministically.",
            exampleCode: "auto p = std::make_unique<int>(7);",
            codeLanguage: "cpp",
            walkthrough: "Destructor runs when leaving scope."
          }
        ],
        commonMistakes: ["Using raw delete everywhere"],
        practiceChecks: [
          {
            prompt: "Why is RAII safer than manual delete?",
            kind: "conceptual",
            expectedFocus: "Exception-safe automatic cleanup",
            hint: "Think about exceptions skipping manual cleanup."
          }
        ]
      }
    };

    const pathPayload = {
      id: "path-1",
      topic: "Modern C++",
      startingLevel: "absolute_beginner",
      goal: "Pass C++ systems interviews",
      summary: "Beginner-friendly C++ path.",
      modulesOutline: [
        {
          moduleIndex: 0,
          title: "Stack Memory & RAII",
          objective: "Understand scope-bound cleanup.",
          prerequisites: [],
          keyConcepts: ["RAII", "unique_ptr"],
          estimatedMinutes: 20
        }
      ],
      progressPercent: 0,
      currentModuleIndex: 0,
      updatedAt: "2026-12-16T10:00:00Z"
    };

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/learn/paths") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ success: true, paths: [] }), { status: 200 });
      }
      if (url.endsWith("/api/learn/paths") && init?.method === "POST") {
        return new Response(JSON.stringify({ success: true, path: pathPayload, lessons: [lessonPayload] }), {
          status: 201
        });
      }
      if (url.includes("/modules/0/generate")) {
        return new Response(JSON.stringify({ success: true, cached: false, lesson: lessonPayload, attempts: [] }), {
          status: 200
        });
      }
      if (url.includes("/attempt")) {
        return new Response(
          JSON.stringify({
            success: true,
            attempt: {
              id: "att-1",
              promptIndex: 0,
              promptText: "Why is RAII safer than manual delete?",
              userAnswer: "Destructors run even during exceptions.",
              score: 92,
              aiFeedback: {
                score: 92,
                isCorrect: true,
                conceptGaps: [],
                socraticHint: "Clear explanation!",
                modelExplanation: "Stack unwinding guarantees deterministic destructor calls."
              },
              createdAt: "2026-12-16T10:01:00Z"
            },
            lesson: { ...lessonPayload, status: "mastered", bestScore: 92, attemptsCount: 1 },
            path: { ...pathPayload, progressPercent: 100 }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch);

    let interviewHandoff: { company: string; role: string } | null = null;
    render(
      React.createElement(StudyHub, {
        currentUser: null,
        savedStarStories: [],
        onSaveStarStory: async () => true,
        onDeleteStarStory: async () => {},
        onUseTemplate: (company, role) => {
          interviewHandoff = { company, role };
        }
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Learn From Scratch/i }));
    fireEvent.click(screen.getByRole("button", { name: /C\+\+ from Scratch/i }));
    fireEvent.click(screen.getByRole("button", { name: /Start Path/i }));

    await waitFor(() => {
      assert.ok(screen.getByText(/RAII ties cleanup directly to variable scope exit/i));
      assert.ok(screen.getByText(/std::make_unique/i));
    });

    fireEvent.click(screen.getByRole("button", { name: /Active Recall Check/i }));
    fireEvent.change(screen.getByPlaceholderText(/Write your explanation or short code answer/i), {
      target: { value: "Destructors run automatically even on exception unwinding." }
    });
    fireEvent.click(screen.getByRole("button", { name: /Check My Understanding/i }));

    await waitFor(() => {
      assert.ok(screen.getByText(/Passed · 92\/100/i));
      assert.ok(screen.getByText(/100% Mastered/i));
    });

    fireEvent.click(screen.getByRole("button", { name: /Test Mastery in Mock Interview/i }));
    assert.equal((interviewHandoff as { company: string; role: string } | null)?.role, "Modern C++");
  });

  it("AUD-14: applySuggestionToEditorHtml preserves $100K/$& literals and htmlToPlainTextClient avoids double HTML entity unescaping", async () => {
    const { applySuggestionToEditorHtml, htmlToPlainTextClient } = await import("../resume-scanner/editorUtils");
    const baseHtml = "<p>Managed cloud migrations &amp; reduced spend across core services.</p>";
    const res = applySuggestionToEditorHtml(baseHtml, {
      before: "Managed cloud migrations & reduced spend",
      after: "Led cloud migrations, saving $100K & $& overhead"
    });
    assert.equal(res.applied, true);
    assert.ok(res.nextHtml.includes("$100K &amp; $&amp; overhead"));
    assert.equal(htmlToPlainTextClient("<p>&amp;lt;script&amp;gt;</p>"), "&lt;script&gt;");
  });

  it("AUTH-04 & AUTH-08: apiFetch notifies session invalidation on failed refresh and skips refresh retry on /api/logout", async () => {
    let refreshAttempts = 0;
    let invalidatedEvents = 0;
    const listener = () => {
      invalidatedEvents += 1;
    };
    dom.window.addEventListener("recruiter:session-invalidated", listener);

    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/csrf-token")) {
        return new Response(JSON.stringify({ csrfToken: "csrf-test-1" }), { status: 200 });
      }
      if (url.endsWith("/api/auth/refresh")) {
        refreshAttempts += 1;
        return new Response(JSON.stringify({ error: { code: "SESSION_REVOKED" } }), { status: 401 });
      }
      return new Response(JSON.stringify({ error: { code: "TOKEN_EXPIRED" } }), { status: 401 });
    }) as typeof fetch);

    try {
      const logoutRes = await apiFetch("/api/logout", { method: "POST" });
      assert.equal(logoutRes.status, 401);
      assert.equal(refreshAttempts, 0);

      const protectedRes = await apiFetch("/api/profile");
      assert.equal(protectedRes.status, 401);
      assert.equal(refreshAttempts, 1);
      assert.equal(invalidatedEvents, 1);
    } finally {
      dom.window.removeEventListener("recruiter:session-invalidated", listener);
    }
  });

  it("AdminPanel displays explicit error states with retry recovery and permission-denied alerts", async () => {
    let overviewAttempts = 0;

    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/admin/me/security")) {
        return new Response(
          JSON.stringify({
            success: true,
            security: {
              userId: "u-admin-1",
              email: "admin@example.com",
              role: "platform_admin",
              roleTitle: "Platform Admin",
              permissions: ["admin:access", "overview:read", "users:read"],
              mfaEnabled: true,
              recoveryCodesRemaining: 4,
              freshAuthRemainingSeconds: 600
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/overview")) {
        overviewAttempts += 1;
        if (overviewAttempts === 1) {
          return new Response(
            JSON.stringify({ error: { code: "DB_UNAVAILABLE", message: "Telemetry store temporarily unavailable." } }),
            { status: 503 }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            overview: {
              totalUsers: 42,
              activeUsers: 40,
              activeAdmins: 3,
              suspendedUsers: 2,
              activeSessions: 12,
              interviewsCount: 9,
              resumesCount: 15,
              aiCalls24h: 11,
              ragDocsCount: 4,
              deniedOrFailed24h: 0,
              roleBreakdown: [{ role: "candidate", count: 39 }]
            },
            securityHighlights: {
              lockedAccounts: 0,
              deniedAuthz24h: 0,
              tokenReuseAlerts7d: 0,
              mfaAdoption: { enabled: 3, totalAdmins: 3 }
            },
            platformHealth: { databaseOk: true, geminiConfigured: true, pythonRagReady: true, emailConfigured: false }
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/activities?")) {
        return new Response(JSON.stringify({ success: true, activities: [] }), { status: 200 });
      }
      if (url.startsWith("/api/admin/users?")) {
        return new Response(
          JSON.stringify({ error: { code: "FORBIDDEN", message: "Missing scope users:read on server." } }),
          { status: 403 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(AdminPanel, {
        currentUser: {
          id: "u-admin-1",
          name: "Platform Ops",
          email: "admin@example.com",
          roleTitle: "Platform Admin",
          joinedAt: new Date().toISOString(),
          avatarEmoji: "🛡️",
          role: "platform_admin",
          isAdmin: true,
          permissions: ["admin:access", "overview:read", "users:read"]
        }
      })
    );

    await waitFor(() => {
      assert.ok(screen.getByText(/Failed to Load Administrative Data/i));
      assert.ok(screen.getByText(/Telemetry store temporarily unavailable/i));
    });

    fireEvent.click(screen.getByRole("button", { name: /^Retry$/i }));
    await waitFor(() => {
      assert.ok(screen.getByText(/Total Users/i));
      assert.ok(screen.getByText("42"));
    });

    fireEvent.click(screen.getAllByRole("button", { name: /^User Management$/i })[0]);
    await waitFor(() => {
      assert.ok(screen.getByText(/Permission Denied/i));
      assert.ok(screen.getByText(/Missing scope users:read on server/i));
    });
  });

  it("AdminPanel supports server-side user pagination, user details inspection, AI allowlist, and RAG retrieval diagnostics", async () => {
    const requestedOffsets: string[] = [];
    let retrievalTestPayload: any = null;

    setMockFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/admin/me/security")) {
        return new Response(
          JSON.stringify({
            success: true,
            security: {
              userId: "u-admin-1",
              email: "admin@example.com",
              role: "super_admin",
              roleTitle: "Super Admin",
              permissions: ["admin:access", "overview:read", "users:read", "ai:read", "ai:configure", "rag:read", "rag:manage", "roles:read", "roles:assign"],
              mfaEnabled: true,
              recoveryCodesRemaining: 5,
              freshAuthRemainingSeconds: 600
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/overview")) {
        return new Response(
          JSON.stringify({
            success: true,
            overview: {
              totalUsers: 30,
              activeAdmins: 1,
              suspendedUsers: 0,
              activeSessions: 1,
              interviewsCount: 3,
              resumesCount: 2,
              aiCalls24h: 4,
              ragDocsCount: 2,
              deniedOrFailed24h: 0,
              roleBreakdown: [{ role: "candidate", count: 29 }]
            },
            securityHighlights: { lockedAccounts: 0, deniedAuthz24h: 0, tokenReuseAlerts7d: 0, mfaAdoption: { enabled: 1, totalAdmins: 1 } }
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/activities?")) {
        return new Response(JSON.stringify({ success: true, activities: [] }), { status: 200 });
      }
      if (url.startsWith("/api/admin/users?")) {
        const parsed = new URL(url, "http://localhost");
        const offset = parsed.searchParams.get("offset") || "0";
        requestedOffsets.push(offset);
        return new Response(
          JSON.stringify({
            success: true,
            total: 30,
            piiUnmasked: true,
            users: [
              {
                id: offset === "25" ? "u-page2-1" : "u-page1-1",
                fullName: offset === "25" ? "Second Page Candidate" : "First Page Candidate",
                email: offset === "25" ? "page2@example.com" : "page1@example.com",
                role: "candidate",
                accountStatus: "active",
                emailVerified: true,
                createdAt: new Date().toISOString()
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/users/u-page1-1")) {
        return new Response(
          JSON.stringify({
            success: true,
            user: {
              id: "u-page1-1",
              fullName: "First Page Candidate",
              email: "page1@example.com",
              role: "candidate",
              accountStatus: "active",
              emailVerified: true,
              mfaEnabled: false,
              createdAt: new Date().toISOString()
            },
            stats: {
              interviewsTotal: 4,
              completedInterviews: 3,
              avgInterviewScore: 84,
              resumesCount: 2,
              applicationsCount: 5,
              starStoriesCount: 3,
              activeSessionsCount: 1
            },
            recentActivities: []
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/ai-usage?")) {
        return new Response(
          JSON.stringify({
            success: true,
            geminiConfigured: true,
            allowedModels: [
              { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", tier: "standard", status: "active", notes: "Balanced" },
              { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", tier: "reasoning", status: "active", notes: "Deep reasoning" }
            ],
            config: { ai_daily_user_limit: 40, default_ai_model: "gemini-2.5-flash" },
            summary: {
              windowDays: 7,
              totalCalls: 10,
              failedCalls: 1,
              errorRate: 10,
              avgLatencyMs: 320,
              totalTokens: 12000,
              inputTokens: 7000,
              outputTokens: 5000,
              byAction: [],
              byModel: [{ model: "gemini-2.5-flash", calls: 10, failedCalls: 1, tokens: 12000, avgLatencyMs: 320 }],
              dailySeries: [],
              topUsers: []
            }
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/rag?")) {
        return new Response(
          JSON.stringify({
            success: true,
            pythonService: { ready: false },
            retrievalMode: "SQLite Lexical Fallback",
            duplicateTitles: [],
            corpus: { totalDocuments: 1, totalChunks: 2, documents: [] }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/rag/test-retrieval") && init?.method === "POST") {
        retrievalTestPayload = JSON.parse(String(init.body || "{}"));
        return new Response(
          JSON.stringify({
            success: true,
            engine: "sqlite_lexical_fallback",
            semanticVectorUsed: false,
            fallbackReason: "Python semantic FAISS service unreachable",
            query: retrievalTestPayload.query,
            latencyMs: 9,
            results: [
              {
                chunk_id: "c-1",
                document_id: "d-1",
                document_title: "Payment Systems Guide",
                chunk_index: 0,
                text: "Use idempotency keys for ledger retries.",
                score: 0.72
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/roles")) {
        return new Response(
          JSON.stringify({
            success: true,
            roles: [
              { key: "super_admin", name: "Super Admin", description: "Root", rank: 100, permissions: ["admin:access", "roles:assign"] },
              { key: "support_admin", name: "Support Admin", description: "Support", rank: 20, permissions: ["admin:access", "users:read"] }
            ],
            permissionCatalog: [
              { key: "admin:access", module: "core", description: "Access console", critical: false },
              { key: "roles:assign", module: "rbac", description: "Assign roles", critical: true }
            ],
            permissionMatrix: [
              {
                key: "roles:assign",
                module: "rbac",
                description: "Assign roles",
                critical: true,
                restrictedToSuperAdmin: true,
                actorCanGrant: true,
                grantedRoles: ["super_admin"]
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(AdminPanel, {
        currentUser: {
          id: "u-admin-1",
          name: "Root Admin",
          email: "admin@example.com",
          roleTitle: "Super Admin",
          joinedAt: new Date().toISOString(),
          avatarEmoji: "🛡️",
          role: "super_admin",
          isAdmin: true,
          permissions: ["admin:access", "overview:read", "users:read", "ai:read", "ai:configure", "rag:read", "rag:manage", "roles:read", "roles:assign"]
        }
      })
    );

    // Navigate to User Management & verify details + server-side pagination
    await waitFor(() => assert.ok(screen.getAllByRole("button", { name: /^User Management$/i }).length > 0));
    fireEvent.click(screen.getAllByRole("button", { name: /^User Management$/i })[0]);
    await waitFor(() => {
      assert.ok(screen.getByText("First Page Candidate"));
    });

    fireEvent.click(screen.getByRole("button", { name: /View details for page1@example\.com/i }));
    await waitFor(() => {
      assert.ok(screen.getByText(/ID: u-page1-1 · page1@example\.com/i));
      assert.ok(screen.getByText(/3\/4 \(84% avg\)/i));
      assert.ok(screen.getByText(/Private resume text and interview transcripts are withheld/i));
    });
    fireEvent.click(screen.getByRole("button", { name: /Close user details/i }));

    fireEvent.click(screen.getByRole("button", { name: /Next page/i }));
    await waitFor(() => {
      assert.ok(requestedOffsets.includes("25"));
      assert.ok(screen.getByText("Second Page Candidate"));
    });

    // AI Management allowlist verification
    fireEvent.click(screen.getAllByRole("button", { name: /^AI Management$/i })[0]);
    await waitFor(() => {
      const modelSelect = screen.getByLabelText(/Default Gemini Model Tier/i) as HTMLSelectElement;
      assert.ok(Array.from(modelSelect.options).some((o) => o.value === "gemini-2.5-pro"));
      assert.ok(screen.getByText(/Error Rate/i));
    });

    // RAG Retrieval Diagnostics verification
    fireEvent.click(screen.getAllByRole("button", { name: /^RAG Management$/i })[0]);
    const diagInput = await waitFor(() => screen.getByPlaceholderText(/Enter test query/i));
    fireEvent.change(diagInput, { target: { value: "idempotent ledger" } });
    fireEvent.click(screen.getByRole("button", { name: /^Test Retrieval$/i }));
    await waitFor(() => {
      assert.equal(retrievalTestPayload?.query, "idempotent ledger");
      assert.ok(screen.getByText(/sqlite_lexical_fallback \(lexical keyword match\)/i));
      assert.ok(screen.getByText(/Payment Systems Guide/i));
    });

    // RBAC Permission Matrix view verification
    fireEvent.click(screen.getAllByRole("button", { name: /^Roles & Permissions$/i })[0]);
    await waitFor(() => assert.ok(screen.getByRole("button", { name: /Full Matrix/i })));
    fireEvent.click(screen.getByRole("button", { name: /Full Matrix/i }));
    await waitFor(() => {
      assert.ok(screen.getAllByText(/Super Admin Only/i).length > 0);
    });
  });

  it("AdminPanel renders PII-gated user CSV export buttons and structured resume diff preview in inspector", async () => {
    let userExportUrl = "";

    setMockFetch((async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/admin/me/security")) {
        return new Response(
          JSON.stringify({
            success: true,
            security: {
              userId: "u-sec-1",
              email: "auditor@example.com",
              role: "security_auditor",
              roleTitle: "Security Auditor",
              permissions: [
                "admin:access",
                "overview:read",
                "users:read",
                "audit:export",
                "candidates:metadata_read",
                "candidates:content_read"
              ],
              mfaEnabled: true,
              recoveryCodesRemaining: 2,
              freshAuthRemainingSeconds: 600
            }
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/admin/overview")) {
        return new Response(
          JSON.stringify({
            success: true,
            overview: {
              totalUsers: 2,
              activeAdmins: 1,
              suspendedUsers: 0,
              activeSessions: 1,
              interviewsCount: 0,
              resumesCount: 1,
              aiCalls24h: 0,
              ragDocsCount: 0,
              deniedOrFailed24h: 0,
              roleBreakdown: []
            },
            securityHighlights: { lockedAccounts: 0, deniedAuthz24h: 0, tokenReuseAlerts7d: 0, mfaAdoption: { enabled: 1, totalAdmins: 1 } }
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/activities?")) {
        return new Response(JSON.stringify({ success: true, activities: [] }), { status: 200 });
      }
      if (url.startsWith("/api/admin/users/export")) {
        userExportUrl = url;
        return new Response("id,fullName\nu-1,Jane", { status: 200, headers: { "content-type": "text/csv" } });
      }
      if (url.startsWith("/api/admin/users?")) {
        return new Response(
          JSON.stringify({
            success: true,
            total: 1,
            piiUnmasked: false,
            users: [
              {
                id: "u-1",
                fullName: "Jane Candidate",
                email: "jane@example.com",
                phoneNumber: "****1234",
                role: "candidate",
                accountStatus: "active",
                emailVerified: true,
                createdAt: new Date().toISOString()
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/admin/resumes?")) {
        return new Response(
          JSON.stringify({
            success: true,
            total: 1,
            summary: { totalCount: 1, avgAtsScore: 91, incompleteParseCount: 0, editedOrExportedCount: 1 },
            resumes: [
              {
                id: "res-1",
                userEmail: "jane@example.com",
                resumeName: "jane-resume.docx",
                originalFormat: "docx",
                hasOriginalStorage: true,
                hasEditedStorage: true,
                parsingStatus: "parsed",
                atsScore: 91,
                targetRole: "Backend Engineer",
                fileSize: 12000,
                createdAt: new Date().toISOString()
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/admin/resumes/res-1/content")) {
        return new Response(
          JSON.stringify({
            success: true,
            resume: {
              id: "res-1",
              resumeName: "jane-resume.docx",
              targetRole: "Backend Engineer",
              originalFormat: "docx",
              originalStorageKey: "orig/res-1.docx",
              editedStorageKey: "edited/res-1.docx",
              lastExportFormat: "docx",
              baselineAtsScore: 72,
              atsScore: 91,
              parsedContent: "Legacy bullet\nCore: Go",
              editorText: "Improved bullet with 35% SLA gain\nCore: Go",
              suggestionStates: { s1: "accepted", s2: "rejected" }
            }
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch);

    render(
      React.createElement(AdminPanel, {
        currentUser: {
          id: "u-sec-1",
          name: "Auditor",
          email: "auditor@example.com",
          roleTitle: "Security Auditor",
          joinedAt: new Date().toISOString(),
          avatarEmoji: "🔍",
          role: "security_auditor",
          isAdmin: true,
          permissions: [
            "admin:access",
            "overview:read",
            "users:read",
            "audit:export",
            "candidates:metadata_read",
            "candidates:content_read"
          ]
        }
      })
    );

    fireEvent.click(screen.getAllByRole("button", { name: /^User Management$/i })[0]);
    await waitFor(() => {
      assert.ok(screen.getByRole("button", { name: /^Export CSV$/i }));
      assert.equal(screen.queryByRole("button", { name: /Export CSV \(PII\)/i }), null);
    });

    fireEvent.click(screen.getByRole("button", { name: /^Export CSV$/i }));
    const exportReason = await waitFor(() => screen.getByLabelText(/Audit Justification Reason/i));
    fireEvent.change(exportReason, { target: { value: "Compliance directory export" } });
    fireEvent.click(screen.getAllByRole("button", { name: /^Export CSV$/i }).slice(-1)[0]);
    await waitFor(() => {
      assert.ok(userExportUrl.includes("/api/admin/users/export?"));
      assert.ok(userExportUrl.includes("includePii=false"));
    });

    // Structured Resume Diff Viewer
    fireEvent.click(screen.getAllByRole("button", { name: /^Resume Management$/i })[0]);
    await waitFor(() => assert.ok(screen.getByRole("button", { name: /^Inspect$/i })));
    fireEvent.click(screen.getByRole("button", { name: /^Inspect$/i }));
    const inspectReason = await waitFor(() => screen.getByLabelText(/Audit Justification Reason/i));
    fireEvent.change(inspectReason, { target: { value: "Investigating ATS delta accuracy" } });
    fireEvent.click(screen.getByRole("button", { name: /View & Log Access/i }));

    await waitFor(() => {
      assert.ok(screen.getByText(/72% → 91% \(\+19\)/i));
      assert.ok(screen.getByText(/1 applied · 1 rejected/i));
      assert.ok(screen.getByText(/\+1 added lines/i));
      assert.ok(screen.getByText(/-1 removed lines/i));
      assert.ok(screen.getByText(/Improved bullet with 35% SLA gain/i));
    });
  });
});
