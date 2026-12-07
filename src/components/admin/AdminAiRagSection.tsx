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
      <div className="neural-glass-card rounded-2xl p-7 text-[13px] text-[#A6B4CB]">
        Loading AI model telemetry…
      </div>
    );
  }

  return (
    <div className="space-y-8 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 neural-data-surface rounded-2xl p-6 sm:p-7 space-y-5">
          <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Breakdown by Operation &amp; Model</h3>
          <div className="divide-y divide-[rgba(186,206,240,0.08)]">
            {aiData.summary.byAction.map((item) => (
              <div
                key={item.action}
                className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0 text-xs font-mono gap-3"
              >
                <span className="text-[#F5F7FB] truncate">{item.action}</span>
                <span className="text-[#7BB0FF] tabular-nums shrink-0">
                  {item.calls} calls · {item.tokens.toLocaleString()} tokens
                </span>
              </div>
            ))}
            {aiData.summary.byAction.length === 0 && (
              <p className="text-[13px] text-[#8494B0] py-2">No AI usage recorded in window.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 neural-glass-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Quota &amp; Model Tier Controls</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="ai-daily-limit" className="text-xs font-medium text-[#A6B4CB] block">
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
                  className="w-full h-11 px-3.5 rounded-xl neural-input text-[13.5px] font-mono"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="ai-default-model" className="text-xs font-medium text-[#A6B4CB] block">
                  Default Gemini Model Tier
                </label>
                <select
                  id="ai-default-model"
                  disabled={!canCfgAi}
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl neural-input text-[13.5px]"
                >
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                </select>
              </div>
            </div>
          </div>

          {canCfgAi && (
            <div>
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
                className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer"
              >
                Save AI Configuration
              </button>
            </div>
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
      <div className="neural-glass-card rounded-2xl p-7 text-[13px] text-[#A6B4CB]">
        Loading RAG corpus index…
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
        <div className="space-y-0.5">
          <span className="font-medium text-[#F5F7FB] text-[13.5px]">{d.title}</span>
          <p className="text-xs text-[#A6B4CB]">Owner: {d.ownerEmail}</p>
        </div>
      )
    },
    {
      key: "scope",
      label: "Scope",
      render: (d) => (
        <span className={`text-xs font-mono ${d.metadata?.scope === "global" ? "text-[#DFB95B]" : "text-[#7BB0FF]"}`}>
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
      render: (d) => <span className="font-mono text-xs text-[#A6B4CB] tabular-nums">{d.characterCount} chars</span>
    },
    {
      key: "createdAt",
      label: "Indexed",
      sortable: true,
      sortValue: (d) => d.createdAt,
      render: (d) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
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
            className="h-8 w-8 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.32)] text-[#F87171] inline-flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="text-xs text-[#8494B0]">Read-only</span>
        )
    }
  ];

  return (
    <div className="space-y-8 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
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
          className="neural-glass-card rounded-2xl p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <UploadCloud className="h-5 w-5 text-[#7BB0FF]" />
            <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Ingest Global Knowledge Document</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              minLength={2}
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title (e.g. System Design Rubric)"
              className="h-11 px-3.5 rounded-xl neural-input text-[13.5px]"
            />
            <input
              type="text"
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              placeholder="Category tag"
              className="h-11 px-3.5 rounded-xl neural-input text-[13.5px]"
            />
          </div>
          <textarea
            rows={4}
            required
            minLength={10}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            placeholder="Paste authoritative technical interview guidance to index..."
            className="w-full p-3.5 rounded-xl neural-input text-[13.5px] leading-relaxed"
          />
          <button type="submit" className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer">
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
