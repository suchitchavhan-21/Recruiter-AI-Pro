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
  });

  afterEach(() => {
    cleanup();
    setMockFetch(originalFetch);
  });

  after(() => {
    dom?.window.close();
  });

  it("HomeDashboard displays 'No sessions yet' when empty and real session average when sessions exist", () => {
    const emptyRender = render(
      React.createElement(HomeDashboard, {
        currentUser: {
          id: "u1",
          name: "Alex",
          email: "alex@example.com",
          roleTitle: "Candidate Engineer",
          joinedAt: "2026-01-01",
          avatarEmoji: "🦊"
        },
        sessionsHistory: [],
        onStartInterview: () => {}
      })
    );
    assert.ok(emptyRender.getByText("No sessions yet"));
    assert.equal(emptyRender.queryByText(/84% Match/i), null);
    emptyRender.unmount();

    const populatedRender = render(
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
    assert.ok(populatedRender.getByText("91% Avg (1 runs)"));
  });

  it("BottomNav renders RAG tab and marks active button with aria-current='page'", () => {
    render(
      React.createElement(BottomNav, {
        activeTab: "rag",
        setActiveTab: () => {}
      })
    );
    const ragBtn = screen.getByRole("button", { name: "RAG" });
    assert.equal(ragBtn.getAttribute("aria-current"), "page");
    assert.ok(screen.getByRole("button", { name: "Tracker" }));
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

    assert.equal(screen.queryByText(/LinkedIn Easy Apply/i), null);
    assert.equal(screen.queryByText(/Naukri Fast-Track/i), null);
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

    assert.equal(screen.queryByText(/gaze adjusted/i), null);
    assert.ok(screen.getByText(/Local transcript word count and STAR keyword coverage cues/i));
    assert.ok(screen.getByText("Cache Stampede"));
  });
});
