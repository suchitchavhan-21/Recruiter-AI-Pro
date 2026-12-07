import React, { useState, useEffect } from "react";
import { Sparkles, Database, Trash2, UploadCloud } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, ReasonPromptState } from "./AdminShared";

export interface AiUsageDataUI {
  geminiConfigured: boolean;
  config: {
    ai_daily_user_limit: number;
    default_ai_model: string;
  };
  summary: {
    windowDays: number;
    totalCalls: number;
    totalTokens: number;
    byAction: Array<{ action: string; calls: number; tokens: number }>;
    byModel: Array<{ model: string; calls: number; tokens: number }>;
    topUsers: Array<{ userId: string; email: string; calls: number; tokens: number }>;
  };
}

export interface RagAdminDataUI {
  pythonService: { ready: boolean };
  corpus: {
    totalDocuments: number;
    totalChunks: number;
    documents: Array<{
      id: string;
      ownerEmail: string;
      title: string;
      characterCount: number;
      chunkCount: number;
      metadata: Record<string, any>;
      createdAt: string;
    }>;
  };
}

export function AdminAiRagSection({
  currentUser,
  aiData,
  ragData,
  onSaveAiConfig,
  onIngestGlobalRag,
  onDeleteRagDoc,
  onRequestReason
}: {
  currentUser: UserProfile;
  aiData: AiUsageDataUI | null;
  ragData: RagAdminDataUI | null;
  onSaveAiConfig: (cfg: { ai_daily_user_limit: number; default_ai_model: string; reason: string }) => Promise<void>;
  onIngestGlobalRag: (doc: { title: string; content: string; category: string }) => Promise<void>;
  onDeleteRagDoc: (docId: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [dailyLimit, setDailyLimit] = useState(aiData?.config.ai_daily_user_limit ?? 100);
  const [defaultModel, setDefaultModel] = useState(aiData?.config.default_ai_model ?? "gemini-3.5-flash-lite");
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("Global Engineering Guide");
  const [docContent, setDocContent] = useState("");

  useEffect(() => {
    if (aiData?.config) {
      setDailyLimit(aiData.config.ai_daily_user_limit);
      setDefaultModel(aiData.config.default_ai_model);
    }
  }, [aiData]);

  const canReadAi = hasAdminPermission(currentUser, "ai:read");
  const canCfgAi = hasAdminPermission(currentUser, "ai:configure");
  const canReadRag = hasAdminPermission(currentUser, "rag:read");
  const canManageRag = hasAdminPermission(currentUser, "rag:manage");

  return (
    <div className="space-y-6">
      {canReadAi && aiData && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>AI Operations &amp; Usage Telemetry ({aiData.summary.windowDays}d)</span>
            </h3>
            <span className="text-xs font-mono text-[var(--text-muted)]">
              Gemini Key: {aiData.geminiConfigured ? "Configured" : "Not Set"} · Calls: {aiData.summary.totalCalls} · Est. Tokens: {aiData.summary.totalTokens}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
              <h4 className="text-xs font-mono text-[var(--text-muted)]">Calls by Action</h4>
              {aiData.summary.byAction.map((item) => (
                <div key={item.action} className="flex justify-between text-xs font-mono">
                  <span className="text-[var(--text-primary)]">{item.action}</span>
                  <span className="text-[var(--accent-ink)] tabular-nums">
                    {item.calls} ({item.tokens} tok)
                  </span>
                </div>
              ))}
              {aiData.summary.byAction.length === 0 && (
                <p className="text-xs text-[var(--text-muted)] font-mono">No AI calls recorded in window.</p>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
              <h4 className="text-xs font-mono text-[var(--text-muted)]">Quota &amp; Model Configuration</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label htmlFor="ai-daily-limit" className="text-[11px] font-mono text-[var(--text-muted)]">
                    Daily User Limit
                  </label>
                  <input
                    id="ai-daily-limit"
                    type="number"
                    min={0}
                    max={10000}
                    disabled={!canCfgAi}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value))}
                    className="w-full h-9 px-2.5 mt-1 rounded bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="ai-default-model" className="text-[11px] font-mono text-[var(--text-muted)]">
                    Default Tier Model
                  </label>
                  <select
                    id="ai-default-model"
                    disabled={!canCfgAi}
                    value={defaultModel}
                    onChange={(e) => setDefaultModel(e.target.value)}
                    className="w-full h-9 px-2.5 mt-1 rounded bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  >
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                    <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                    <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                  </select>
                </div>
              </div>
              {canCfgAi && (
                <button
                  type="button"
                  onClick={() =>
                    onRequestReason({
                      title: "Update AI Configuration",
                      description: `Set daily user limit=${dailyLimit} and model=${defaultModel}.`,
                      confirmLabel: "Save AI Config",
                      onSubmit: (reason) =>
                        onSaveAiConfig({
                          ai_daily_user_limit: dailyLimit,
                          default_ai_model: defaultModel,
                          reason
                        })
                    })
                  }
                  className="h-8 px-3 rounded-lg btn-primary text-xs font-medium mt-2 cursor-pointer"
                >
                  Save AI Configuration
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {canReadRag && ragData && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--accent-ink)]" />
              <span>RAG Corpus Administration ({ragData.corpus.totalDocuments} docs · {ragData.corpus.totalChunks} chunks)</span>
            </h3>
            <span className="text-xs font-mono text-[var(--text-muted)]">
              Python FAISS: {ragData.pythonService.ready ? "Online" : "Offline (SQLite Fallback)"}
            </span>
          </div>

          {canManageRag && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onIngestGlobalRag({
                  title: docTitle.trim(),
                  content: docContent.trim(),
                  category: docCategory.trim()
                });
                setDocTitle("");
                setDocContent("");
              }}
              className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-3"
            >
              <div className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                <UploadCloud className="h-4 w-4 text-[var(--accent-ink)]" />
                <span>Ingest Global Knowledge Document</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document title (e.g. System Design Rubric)"
                  className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  placeholder="Category tag"
                  className="h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
                />
              </div>
              <textarea
                rows={3}
                required
                minLength={10}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste authoritative technical interview guidance to index..."
                className="w-full p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
              />
              <button type="submit" className="h-8 px-3.5 rounded-lg btn-primary text-xs font-medium cursor-pointer">
                Index Global Document
              </button>
            </form>
          )}

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {ragData.corpus.documents.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)] truncate">{d.title}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--accent-ink)]">
                      {d.metadata?.scope || "private"}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">
                    Owner: {d.ownerEmail} · {d.chunkCount} chunks · {d.characterCount} chars · {formatDisplayDateTime(d.createdAt)}
                  </p>
                </div>
                {canManageRag && (
                  <button
                    type="button"
                    aria-label={`Delete RAG doc ${d.title}`}
                    onClick={() => onDeleteRagDoc(d.id)}
                    className="p-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {ragData.corpus.documents.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No custom RAG documents indexed.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
