export interface PanelSpeakerMeta {
  id: 0 | 1 | 2;
  name: string;
  role: string;
  focus: string;
  avatarUrl: string;
  liveVoiceName: "Aoede" | "Charon" | "Puck";
}

export const PANEL_SPEAKER_META: PanelSpeakerMeta[] = [
  {
    id: 0,
    name: "Sarah Jenkins",
    role: "VP of People & Culture",
    focus: "Behavioral & EQ",
    avatarUrl: "/assets/sarah.png",
    liveVoiceName: "Aoede"
  },
  {
    id: 1,
    name: "David Chen",
    role: "Principal Systems Architect",
    focus: "Technical Architecture",
    avatarUrl: "/assets/david.png",
    liveVoiceName: "Charon"
  },
  {
    id: 2,
    name: "Marcus Brody",
    role: "Head of Engineering",
    focus: "Executive Strategy",
    avatarUrl: "/assets/marcus.png",
    liveVoiceName: "Puck"
  }
];

export function getActivePanelSpeakers(
  interviewerCount: number = 3,
  persona: string = "mentor"
): PanelSpeakerMeta[] {
  const count = Math.max(1, Math.min(3, Math.round(interviewerCount || 1)));
  if (count === 1) {
    if (persona === "architect") return [PANEL_SPEAKER_META[1]];
    if (persona === "product_leader") return [PANEL_SPEAKER_META[2]];
    return [PANEL_SPEAKER_META[0]];
  }
  return PANEL_SPEAKER_META.slice(0, count);
}

export function getPanelSpeakerForTurn(
  turnIndex: number,
  interviewerCount: number = 3,
  persona: string = "mentor"
): PanelSpeakerMeta {
  const panel = getActivePanelSpeakers(interviewerCount, persona);
  const safeIndex = Math.max(0, turnIndex);
  return panel[safeIndex % panel.length] || PANEL_SPEAKER_META[0];
}

export interface VoiceProfileChoice<T extends { name: string; lang: string }> {
  voice: T | null;
  pitch: number;
  rate: number;
}

const FEMALE_VOICE_RE =
  /samantha|zira|hazel|susan|karen|moira|tessa|fiona|lisa|amy|victoria|zoe|female|sara|jenny|aria|libby|sonia/i;
const ARCHITECT_MALE_VOICE_RE =
  /david|daniel|alex|mark|paul|george|ravi|male/i;
const EXECUTIVE_MALE_VOICE_RE =
  /guy|ryan|richard|peter|james|brian|christopher|steve|andrew|william|male/i;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number(val.toFixed(2))));
}

/**
 * Selects distinct voice, pitch, and cadence per panelist so Sarah, David, and Marcus
 * remain audibly distinguishable even when limited system voices are installed.
 */
export function resolvePanelistVoiceSettings<T extends { name: string; lang: string }>(
  speakerId: 0 | 1 | 2,
  voices: T[],
  baseRate: number = 0.95,
  basePitch: number = 1.0
): VoiceProfileChoice<T> {
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = enVoices.length > 0 ? enVoices : voices;

  const findUnused = (pattern: RegExp, excludeNames: Set<string>): T | null =>
    pool.find((v) => !excludeNames.has(v.name) && pattern.test(v.name)) || null;

  const sarahVoice = findUnused(FEMALE_VOICE_RE, new Set()) || pool[0] || null;
  const usedBySarah = sarahVoice ? new Set([sarahVoice.name]) : new Set<string>();

  const davidVoice =
    findUnused(ARCHITECT_MALE_VOICE_RE, usedBySarah) ||
    pool.find((v) => !usedBySarah.has(v.name)) ||
    pool[1] ||
    pool[0] ||
    null;
  const usedBySarahOrDavid = new Set([
    ...(sarahVoice ? [sarahVoice.name] : []),
    ...(davidVoice ? [davidVoice.name] : [])
  ]);

  const marcusVoice =
    findUnused(EXECUTIVE_MALE_VOICE_RE, usedBySarahOrDavid) ||
    pool.find((v) => !usedBySarahOrDavid.has(v.name)) ||
    pool.find((v) => davidVoice && v.name !== davidVoice.name && (!sarahVoice || v.name !== sarahVoice.name)) ||
    pool[pool.length - 1] ||
    null;

  if (speakerId === 0) {
    return {
      voice: sarahVoice,
      pitch: clamp(basePitch + 0.08, 0.6, 1.5),
      rate: clamp(baseRate * 0.98, 0.7, 1.4)
    };
  }
  if (speakerId === 1) {
    return {
      voice: davidVoice,
      pitch: clamp(basePitch - 0.08, 0.6, 1.5),
      rate: clamp(baseRate * 0.94, 0.7, 1.4)
    };
  }
  return {
    voice: marcusVoice,
    pitch: clamp(basePitch - 0.14, 0.6, 1.5),
    rate: clamp(baseRate * 1.03, 0.7, 1.4)
  };
}
