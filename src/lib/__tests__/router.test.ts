import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseAppRoute, routeToPath } from "../router";
import { computeCalibratedDifficulty } from "../calibration";
import { getPanelSpeakerForTurn, resolvePanelistVoiceSettings } from "../voiceProfiles";

describe("Frontend History Router — parseAppRoute & routeToPath", () => {
  it("parses root, trailing slashes, and top-level feature tabs", () => {
    assert.deepEqual(parseAppRoute("/", ""), { tab: "home", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/jobs/", ""), { tab: "jobs", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/dashboard", ""), { tab: "dashboard", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/study", ""), { tab: "study", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/resume", ""), { tab: "resume", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/calibrate", ""), { tab: "calibrate", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/rag", ""), { tab: "rag", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/profile", ""), { tab: "profile", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/interview", ""), { tab: "interview", verifiedEmail: undefined });
    assert.deepEqual(parseAppRoute("/admin", ""), { tab: "admin", verifiedEmail: undefined });
    assert.equal(routeToPath("admin"), "/admin");
  });

  it("deep-links to specific interview reports and preserves encoded IDs", () => {
    const parsed = parseAppRoute("/interviews/sess%2042", "");
    assert.equal(parsed.tab, "interview");
    assert.equal(parsed.interviewId, "sess 42");
    assert.equal(routeToPath("interview", "sess 42"), "/interviews/sess%2042");
  });

  it("parses password reset and email verification query parameters", () => {
    assert.deepEqual(parseAppRoute("/reset-password", "?token=abc-123"), {
      tab: "home",
      authMode: "reset",
      resetToken: "abc-123"
    });
    assert.deepEqual(parseAppRoute("/dashboard", "?verified=true&email=ada@example.com"), {
      tab: "dashboard",
      verifiedEmail: "ada@example.com"
    });
  });

  it("falls back unknown routes to home and serializes paths consistently", () => {
    assert.deepEqual(parseAppRoute("/does-not-exist", ""), { tab: "home", verifiedEmail: undefined });
    assert.equal(routeToPath("home"), "/");
    assert.equal(routeToPath("jobs"), "/jobs");
    assert.equal(routeToPath("interview"), "/interview");
  });

  it("calibrates target interview difficulty dynamically from historical scores", () => {
    assert.equal(computeCalibratedDifficulty([]).wizardDifficulty, "hard");
    assert.equal(computeCalibratedDifficulty([]).averageScore, null);

    assert.equal(computeCalibratedDifficulty([{ score: 52 }, { score: 58 }]).wizardDifficulty, "easy");
    assert.equal(computeCalibratedDifficulty([{ score: 66 }, { score: 70 }]).wizardDifficulty, "medium");
    assert.equal(computeCalibratedDifficulty([{ score: 80 }, { score: 84 }]).wizardDifficulty, "hard");
    assert.equal(computeCalibratedDifficulty([{ score: 91 }, { score: 93 }]).wizardDifficulty, "staff");
  });

  it("assigns distinct speakers and TTS voice profiles across Sarah, David, and Marcus", () => {
    assert.equal(getPanelSpeakerForTurn(0, 3, "mentor").name, "Sarah Jenkins");
    assert.equal(getPanelSpeakerForTurn(1, 3, "mentor").name, "David Chen");
    assert.equal(getPanelSpeakerForTurn(2, 3, "mentor").name, "Marcus Brody");
    assert.equal(getPanelSpeakerForTurn(0, 1, "architect").name, "David Chen");
    assert.equal(getPanelSpeakerForTurn(0, 1, "product_leader").name, "Marcus Brody");

    const mockVoices = [
      { name: "Microsoft Zira Desktop", lang: "en-US" },
      { name: "Microsoft David Desktop", lang: "en-US" },
      { name: "Microsoft Guy Online", lang: "en-US" }
    ];

    const sarah = resolvePanelistVoiceSettings(0, mockVoices, 1.0, 1.0);
    const david = resolvePanelistVoiceSettings(1, mockVoices, 1.0, 1.0);
    const marcus = resolvePanelistVoiceSettings(2, mockVoices, 1.0, 1.0);

    assert.equal(sarah.voice?.name, "Microsoft Zira Desktop");
    assert.equal(david.voice?.name, "Microsoft David Desktop");
    assert.equal(marcus.voice?.name, "Microsoft Guy Online");
    assert.ok(sarah.pitch > david.pitch && david.pitch > marcus.pitch);
    assert.notEqual(david.rate, marcus.rate);
  });
});
