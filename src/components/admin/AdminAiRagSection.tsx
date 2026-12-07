import React, { useState, useEffect } from "react";
import { Sparkles, Database, Trash2, UploadCloud, Cpu, Activity } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, TableColumn } from "./AdminShared";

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

export function AdminAiSection({
  currentUser,
  aiData,
  onSaveAiConfig,
  onRequestReason
}: {
  currentUser: UserProfile;
  aiData: AiUsageDataUI | null;
  onSaveAiConfig: (cfg: { ai_daily_user_limit: number; default_ai_model: string; reason: string }) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [dailyLimit, setDailyLimit] = useState(aiData?.config.ai_daily_user_limit ?? 100);
  const [defaultModel, setDefaultModel] = useState(aiData?.config.default_ai_model ?? "gemini-3.5-flash-lite");

  useEffect(() => {
    if (aiData?.config) {
      setDailyLimit(aiData.config.ai_daily_user_limit);
      setDefaultModel(aiData.config.default_ai_model);
    }
  }, [aiData]);

  const canCfgAi = hasAdminPermission(currentUser, "ai:configure");

  if (!aiData) {
    return (
      <div className="neural-glass-card rounded-2xl p-6 text-xs font-mono text-[#A2AEC1]">
        Loading AI model telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-6 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <NeuralStatCard
          label="AI Calls (7d)"
          value={aiData.summary.totalCalls}
          sub={`Daily cap: ${aiData.config.ai_daily_user_limit}/user`}
          icon={Sparkles}
          tone="blue"
        />
        <NeuralStatCard
          label="Estimated Tokens (7d)"
          value={aiData.summary.totalTokens.toLocaleString()}
          sub={`Active tier: ${aiData.config.default_ai_model}`}
          icon={Cpu}
          tone="gold"
        />
        <NeuralStatCard
          label="Gemini Integration"
          value={aiData.geminiConfigured ? "Configured" : "Not Set"}
          sub="Live backend key status"
          icon={Activity}
          tone={aiData.geminiConfigured ? "emerald" : "rose"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 neural-data-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-medium text-[#F4F7FC]">Breakdown by Operation &amp; Model</h3>
          <div className="space-y-2">
            {aiData.summary.byAction.map((item) => (
              <div
                key={item.action}
                className="flex items-center justify-between p-3 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(148,179,232,0.10)] text-xs font-mono"
              >
                <span className="text-[#F4F7FC]">{item.action}</span>
                <span className="text-[#60A5FA] tabular-nums">
                  {item.calls} calls · {item.tokens.toLocaleString()} tokens
                </span>
              </div>
            ))}
            {aiData.summary.byAction.length === 0 && (
              <p className="text-xs text-[#6E7F9B] font-mono">No AI usage recorded in window.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 neural-glass-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-medium text-[#F4F7FC]">Quota &amp; Model Tier Controls</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="ai-daily-limit" className="text-[11px] font-mono text-[#A2AEC1] block">
                Daily User Call Limit
              </label>
              <input
                id="ai-daily-limit"
                type="number"
                min={0}
                max={10000}
                disabled={!canCfgAi}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl neural-input text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ai-default-model" className="text-[11px] font-mono text-[#A2AEC1] block">
                Default Gemini Model Tier
              </label>
              <select
                id="ai-default-model"
                disabled={!canCfgAi}
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="w-full h-10 px-3 rounded-xl neural-input text-xs"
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
              className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer"
            >
              Save AI Configuration
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminRagSection({
  currentUser,
  ragData,
  onIngestGlobalRag,
  onDeleteRagDoc
}: {
  currentUser: UserProfile;
  ragData: RagAdminDataUI | null;
  onIngestGlobalRag: (doc: { title: string; content: string; category: string }) => Promise<void>;
  onDeleteRagDoc: (docId: string) => Promise<void>;
}) {
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("Global Engineering Guide");
  const [docContent, setDocContent] = useState("");
  const [ragSearch, setRagSearch] = useState("");

  const canManageRag = hasAdminPermission(currentUser, "rag:manage");

  if (!ragData) {
    return (
      <div className="neural-glass-card rounded-2xl p-6 text-xs font-mono text-[#A2AEC1]">
        Loading RAG corpus index...
      </div>
    );
  }

  const filteredDocs = ragData.corpus.documents.filter((d) => {
    if (!ragSearch.trim()) return true;
    const q = ragSearch.toLowerCase();
    return d.title.toLowerCase().includes(q) || d.ownerEmail.toLowerCase().includes(q);
  });

  const ragColumns: TableColumn<(typeof filteredDocs)[number]>[] = [
    {
      key: "title",
      label: "Document",
      sortable: true,
      sortValue: (d) => d.title,
      render: (d) => (
        <div>
          <span className="font-medium text-[#F4F7FC]">{d.title}</span>
          <p className="text-[11px] font-mono text-[#A2AEC1]">Owner: {d.ownerEmail}</p>
        </div>
      )
    },
    {
      key: "scope",
      label: "Scope",
      render: (d) => (
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${d.metadata?.scope === "global" ? "neural-gold-pill" : "neural-blue-pill"}`}>
          {d.metadata?.scope || "private"}
        </span>
      )
    },
    {
      key: "chunkCount",
      label: "Chunks",
      sortable: true,
      sortValue: (d) => d.chunkCount,
      render: (d) => <span className="font-mono text-xs tabular-nums">{d.chunkCount}</span>
    },
    {
      key: "characterCount",
      label: "Size",
      sortable: true,
      sortValue: (d) => d.characterCount,
      render: (d) => <span className="font-mono text-xs text-[#A2AEC1] tabular-nums">{d.characterCount} chars</span>
    },
    {
      key: "createdAt",
      label: "Indexed",
      sortable: true,
      sortValue: (d) => d.createdAt,
      render: (d) => (
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
          {formatDisplayDateTime(d.createdAt)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (d) =>
        canManageRag ? (
          <button
            type="button"
            aria-label={`Delete RAG doc ${d.title}`}
            onClick={() => onDeleteRagDoc(d.id)}
            className="p-1.5 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="text-[11px] font-mono text-[#6E7F9B]">Read-only</span>
        )
    }
  ];

  return (
    <div className="space-y-6 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <NeuralStatCard
          label="Indexed Documents"
          value={ragData.corpus.totalDocuments}
          sub={`${ragData.corpus.totalChunks} total chunks`}
          icon={Database}
          tone="blue"
        />
        <NeuralStatCard
          label="Total Knowledge Chunks"
          value={ragData.corpus.totalChunks}
          sub="Vector & lexical retrieval ready"
          icon={Sparkles}
          tone="gold"
        />
        <NeuralStatCard
          label="Python FAISS Engine"
          value={ragData.pythonService.ready ? "Online" : "SQLite Fallback"}
          sub={ragData.pythonService.ready ? "Primary vector index active" : "Running lexical fallback"}
          icon={Activity}
          tone={ragData.pythonService.ready ? "emerald" : "gold"}
        />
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
          className="neural-glass-card rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[#F4F7FC]">
            <UploadCloud className="h-4 w-4 text-[#60A5FA]" />
            <span>Ingest Global Knowledge Document</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title (e.g. System Design Rubric)"
              className="h-10 px-3 rounded-xl neural-input text-xs"
            />
            <input
              type="text"
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              placeholder="Category tag"
              className="h-10 px-3 rounded-xl neural-input text-xs"
            />
          </div>
          <textarea
            rows={3}
            required
            minLength={10}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            placeholder="Paste authoritative technical interview guidance to index..."
            className="w-full p-3 rounded-xl neural-input text-xs"
          />
          <button type="submit" className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer">
            Index Global Document
          </button>
        </form>
      )}

      <NeuralDataTable
        title="Knowledge Corpus"
        icon={Database}
        rows={filteredDocs}
        columns={ragColumns}
        rowKey={(d) => d.id}
        searchValue={ragSearch}
        onSearchChange={setRagSearch}
        searchPlaceholder="Filter documents..."
        emptyMessage="No custom RAG documents indexed."
      />
    </div>
  );
}
