export interface AiModelCatalogEntry {
  id: string;
  label: string;
  tier: "flash-lite" | "flash" | "frontier";
  status: "active" | "deprecated" | "legacy";
  notes: string;
}

/**
 * Authoritative server-side allowlist of Gemini model identifiers supported for admin configuration.
 * Preserves legacy/deprecated IDs that upstream auto-routes for backward compatibility while
 * labeling active recommended tiers.
 */
export const AI_MODEL_CATALOG: readonly AiModelCatalogEntry[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    tier: "flash-lite",
    status: "active",
    notes: "Default high-volume, lowest-latency tier for interview evaluation and ATS parsing."
  },
  {
    id: "gemini-3.6-flash",
    label: "Gemini 3.6 Flash",
    tier: "flash",
    status: "active",
    notes: "Balanced speed and reasoning depth for complex technical interviews."
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    tier: "flash",
    status: "active",
    notes: "Low-latency Gemini 4 tier for fast structured feedback."
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    tier: "frontier",
    status: "active",
    notes: "High-capability Gemini 4 tier for deep technical & system-design grading."
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    tier: "frontier",
    status: "active",
    notes: "Frontier Gemini 4 reasoning tier for maximum evaluation accuracy."
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite",
    tier: "flash-lite",
    status: "legacy",
    notes: "Legacy Flash-Lite fallback tier."
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash (Deprecated — Auto-Routed)",
    tier: "flash",
    status: "deprecated",
    notes: "Deprecated upstream; requests auto-route to newer Flash generations."
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Deprecated — Auto-Routed)",
    tier: "flash",
    status: "deprecated",
    notes: "Deprecated upstream; requests auto-route to newer Flash-Lite/Flash generations."
  }
] as const;

export const ALLOWED_AI_MODEL_IDS = new Set<string>(AI_MODEL_CATALOG.map((m) => m.id));

export function isAllowedAiModel(modelId: string): boolean {
  return ALLOWED_AI_MODEL_IDS.has(modelId.trim());
}
