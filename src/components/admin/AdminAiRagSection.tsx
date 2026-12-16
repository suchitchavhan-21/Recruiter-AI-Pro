import React, { useState, useEffect } from "react";
import { Sparkles, Database, Trash2, UploadCloud, Cpu, Activity, RefreshCw, Search, AlertTriangle } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, SectionFetchState, SectionStateGate, TableColumn } from "./AdminShared";

export interface AllowedAiModelUI {
  id: string;
  label: string;
  tier: string;
  status: "active" | "deprecated" | "legacy";
  notes: string;
}

export interface AiUsageDataUI {
  geminiConfigured: boolean;
  allowedModels?: AllowedAiModelUI[];
  config: {
    ai_daily_user_limit: number;
    default_ai_model: string;
  };
  summary: {
    windowDays: number;
    totalCalls: number;
    failedCalls?: number;
    errorRate?: number;
    avgLatencyMs?: number;
    totalTokens: number;
    inputTokens?: number;
    outputTokens?: number;
    byAction: Array<{ action: string; calls: number; failedCalls?: number; tokens: number; avgLatencyMs?: number }>;
    byModel: Array<{ model: string; calls: number; failedCalls?: number; tokens: number; avgLatencyMs?: number }>;
    dailySeries?: Array<{ day: string; calls: number; failedCalls?: number; tokens: number }>;
    topUsers: Array<{ userId: string; email: string; calls: number; failedCalls?: number; tokens: number }>;
  };
}

export interface RagRetrievalTestResultUI {
  engine: string;
  semanticVectorUsed: boolean;
  fallbackReason?: string;
  query: string;
  latencyMs: number;
  results: Array<{
    chunk_id: string;
    document_id: string;
    document_title: string;
    chunk_index: number;
    text: string;
    score: number;
  }>;
}

export interface RagAdminDataUI {
  pythonService: { ready: boolean; stats?: any };
  retrievalMode?: string;
  duplicateTitles?: string[];
  corpus: {
    totalDocuments: number;
    totalChunks: number;
    documents: Array<{
      id: string;
      ownerEmail: string;
      title: string;
      characterCount: number;
      chunkCount: number;
      storageEngine?: string;
      indexingStatus?: string;
      metadata: Record<string, any>;
      createdAt: string;
    }>;
  };
}

export function AdminAiSection({
  currentUser,
  aiData,
  aiDays,
  fetchState,
  onRetry,
  onDaysChange,
  onSaveAiConfig,
  onRequestReason
}: {
  currentUser: UserProfile;
  aiData: AiUsageDataUI | null;
  aiDays: number;
  fetchState?: SectionFetchState;
  onRetry?: () => void;
  onDaysChange: (days: number) => void;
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
  const canViewUsers = hasAdminPermission(currentUser, "users:read");
  const modelsList: AllowedAiModelUI[] = aiData?.allowedModels?.length
    ? aiData.allowedModels
    : [
        { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", tier: "flash-lite", status: "active", notes: "Default tier" },
        { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", tier: "flash", status: "active", notes: "Balanced tier" },
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", tier: "frontier", status: "active", notes: "Frontier reasoning" },
        { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Deprecated)", tier: "flash", status: "deprecated", notes: "Auto-routed upstream" }
      ];
  const selectedModelMeta = modelsList.find((m) => m.id === defaultModel);

  return (
    <SectionStateGate
      state={fetchState}
      hasData={Boolean(aiData)}
      loadingLabel="Loading AI usage metrics and model allowlist…"
      onRetry={onRetry}
    >
      {aiData && (
        <div className="space-y-8 neural-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-[#A6B4CB]">
              Real recorded invocations, latency, failures, and token telemetry (no invented pricing)
            </span>
            <select
              aria-label="AI telemetry window"
              value={aiDays}
              onChange={(e) => onDaysChange(Number(e.target.value))}
              className="h-9 px-3 rounded-xl neural-input text-xs font-mono"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <NeuralStatCard
              label={`AI Calls (${aiData.summary.windowDays}d)`}
              value={aiData.summary.totalCalls}
              sub={`${aiData.summary.failedCalls ?? 0} failed · ${aiData.summary.errorRate ?? 0}% error rate`}
              icon={Sparkles}
              tone="blue"
            />
            <NeuralStatCard
              label={`Tokens (${aiData.summary.windowDays}d)`}
              value={aiData.summary.totalTokens.toLocaleString()}
              sub={`In ${(aiData.summary.inputTokens ?? 0).toLocaleString()} · Out ${(aiData.summary.outputTokens ?? 0).toLocaleString()}`}
              icon={Cpu}
              tone="gold"
            />
            <NeuralStatCard
              label="Avg Response Time"
              value={aiData.summary.avgLatencyMs ? `${aiData.summary.avgLatencyMs} ms` : "—"}
              sub={`Daily cap: ${aiData.config.ai_daily_user_limit}/user`}
              icon={Activity}
              tone="blue"
            />
            <NeuralStatCard
              label="Gemini Integration"
              value={aiData.geminiConfigured ? "Configured" : "Not Set"}
              sub={`Active tier: ${aiData.config.default_ai_model}`}
              icon={Activity}
              tone={aiData.geminiConfigured ? "emerald" : "rose"}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 neural-data-surface rounded-2xl p-6 sm:p-7 space-y-5">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Breakdown by Operation &amp; Model</h3>
              <div className="space-y-4">
                <div>
                  <span className="text-xs font-medium text-[#8494B0] block mb-2">By Feature / Action</span>
                  <div className="divide-y divide-[rgba(186,206,240,0.08)]">
                    {aiData.summary.byAction.map((item) => (
                      <div
                        key={item.action}
                        className="flex items-center justify-between py-2.5 text-xs font-mono gap-3"
                      >
                        <span className="text-[#F5F7FB] truncate">{item.action}</span>
                        <span className="text-[#7BB0FF] tabular-nums shrink-0">
                          {item.calls} calls{item.failedCalls ? ` (${item.failedCalls} err)` : ""} · {item.tokens.toLocaleString()} tok
                          {item.avgLatencyMs ? ` · ${item.avgLatencyMs}ms` : ""}
                        </span>
                      </div>
                    ))}
                    {aiData.summary.byAction.length === 0 && (
                      <p className="text-[13px] text-[#8494B0] py-2">No AI usage recorded in window.</p>
                    )}
                  </div>
                </div>

                {aiData.summary.byModel.length > 0 && (
                  <div className="pt-3 border-t border-[rgba(186,206,240,0.09)]">
                    <span className="text-xs font-medium text-[#8494B0] block mb-2">By Model</span>
                    <div className="divide-y divide-[rgba(186,206,240,0.08)]">
                      {aiData.summary.byModel.map((m) => (
                        <div key={m.model} className="flex items-center justify-between py-2 text-xs font-mono gap-3">
                          <span className="text-[#DFB95B] truncate">{m.model}</span>
                          <span className="text-[#A6B4CB] tabular-nums shrink-0">
                            {m.calls} calls · {m.tokens.toLocaleString()} tok
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 neural-glass-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="space-y-1">
                  <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Quota &amp; Model Tier Controls</h3>
                  <p className="text-xs text-[#8494B0]">
                    Server-validated Gemini model allowlist; updates require step-up auth &amp; audit reason.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="ai-daily-limit" className="text-xs font-medium text-[#A6B4CB] block">
                      Daily User Call Limit (0 = unlimited)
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
                      {modelsList.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} ({m.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {selectedModelMeta && (
                  <div className="p-3.5 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#F5F7FB]">{selectedModelMeta.label}</span>
                      <span className={`font-mono ${selectedModelMeta.status === "active" ? "text-[#34D399]" : "text-[#DFB95B]"}`}>
                        {selectedModelMeta.status}
                      </span>
                    </div>
                    <p className="text-[#A6B4CB]">{selectedModelMeta.notes}</p>
                  </div>
                )}
              </div>

              {canCfgAi && (
                <div className="flex flex-wrap items-center gap-3">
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
                  {(dailyLimit !== aiData.config.ai_daily_user_limit || defaultModel !== aiData.config.default_ai_model) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDailyLimit(aiData.config.ai_daily_user_limit);
                        setDefaultModel(aiData.config.default_ai_model);
                      }}
                      className="h-10 px-4 rounded-xl neural-btn-secondary text-[13px] cursor-pointer"
                    >
                      Revert Draft
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {canViewUsers && aiData.summary.topUsers.length > 0 && (
            <div className="neural-data-surface rounded-2xl p-6 sm:p-7 space-y-4">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Top Users by AI Consumption</h3>
              <div className="divide-y divide-[rgba(186,206,240,0.08)]">
                {aiData.summary.topUsers.map((u) => (
                  <div key={u.userId} className="py-3 flex items-center justify-between gap-3 text-xs font-mono">
                    <span className="text-[#F5F7FB] truncate">{u.email}</span>
                    <span className="text-[#A6B4CB] tabular-nums shrink-0">
                      {u.calls} calls{u.failedCalls ? ` (${u.failedCalls} err)` : ""} · {u.tokens.toLocaleString()} tok
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </SectionStateGate>
  );
}

export function AdminRagSection({
  currentUser,
  ragData,
  page,
  pageSize,
  fetchState,
  retrievalResult,
  retrievalLoading,
  onPageChange,
  onRetry,
  onIngestGlobalRag,
  onDeleteRagDoc,
  onReindexRag,
  onTestRetrieval,
  onRequestReason
}: {
  currentUser: UserProfile;
  ragData: RagAdminDataUI | null;
  page: number;
  pageSize: number;
  fetchState?: SectionFetchState;
  retrievalResult: RagRetrievalTestResultUI | null;
  retrievalLoading: boolean;
  onPageChange: (nextPage: number) => void;
  onRetry?: () => void;
  onIngestGlobalRag: (doc: { title: string; content: string; category: string }) => Promise<void>;
  onDeleteRagDoc: (docId: string, reason?: string) => Promise<void>;
  onReindexRag: () => Promise<void>;
  onTestRetrieval: (query: string, topK: number) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("Global Engineering Guide");
  const [docContent, setDocContent] = useState("");
  const [ragSearch, setRagSearch] = useState("");
  const [testQuery, setTestQuery] = useState("");
  const [testTopK, setTestTopK] = useState(5);

  const canManageRag = hasAdminPermission(currentUser, "rag:manage");

  const filteredDocs = (ragData?.corpus.documents || []).filter((d) => {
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
      label: "Scope / Engine",
      render: (d) => (
        <div className="space-y-0.5">
          <span className={`text-xs font-mono block ${d.metadata?.scope === "global" ? "text-[#DFB95B]" : "text-[#7BB0FF]"}`}>
            {d.metadata?.scope || "private"}
          </span>
          <span className="text-[11px] font-mono text-[#8494B0] block">
            {d.storageEngine || "sqlite-lexical-fallback"}
          </span>
        </div>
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
            onClick={() =>
              onRequestReason({
                title: "Delete RAG Document",
                description: `Remove "${d.title}" from SQLite and Python FAISS indexes.`,
                confirmLabel: "Delete Document",
                minLength: 3,
                destructive: true,
                onSubmit: (reason) => onDeleteRagDoc(d.id, reason)
              })
            }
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
    <SectionStateGate
      state={fetchState}
      hasData={Boolean(ragData)}
      loadingLabel="Loading RAG corpus and vector engine status…"
      onRetry={onRetry}
    >
      {ragData && (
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
              label="Active Retrieval Mode"
              value={ragData.pythonService.ready ? "FAISS Vector" : "SQLite Lexical"}
              sub={
                ragData.pythonService.ready
                  ? "Semantic vector + lexical re-ranking"
                  : "Keyword matching fallback (not semantic embeddings)"
              }
              icon={Sparkles}
              tone={ragData.pythonService.ready ? "emerald" : "gold"}
            />
            <NeuralStatCard
              label="Duplicate Titles"
              value={ragData.duplicateTitles?.length ?? 0}
              sub={ragData.duplicateTitles?.length ? ragData.duplicateTitles.slice(0, 2).join(", ") : "No duplicate titles detected"}
              icon={ragData.duplicateTitles?.length ? AlertTriangle : Activity}
              tone={ragData.duplicateTitles?.length ? "gold" : "emerald"}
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <UploadCloud className="h-5 w-5 text-[#7BB0FF]" />
                  <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Ingest Global Knowledge Document</h3>
                </div>
                {ragData.pythonService.ready && (
                  <button
                    type="button"
                    onClick={() => void onReindexRag()}
                    className="h-9 px-3.5 rounded-xl neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#DFB95B]" />
                    <span>Rebuild Vector Index</span>
                  </button>
                )}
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

          {/* Retrieval Quality Diagnostics */}
          <div className="neural-data-surface rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
                <Search className="h-4.5 w-4.5 text-[#7BB0FF]" />
                <span>Retrieval Quality Diagnostics</span>
              </h3>
              <p className="text-xs text-[#A6B4CB]">
                Run a live query against the active retrieval engine and inspect real chunks &amp; scores without fabricated numbers.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (testQuery.trim().length < 2) return;
                await onTestRetrieval(testQuery.trim(), testTopK);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                required
                minLength={2}
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Enter test query (e.g. idempotent payment ledger retries)"
                className="flex-1 h-10 px-3.5 rounded-xl neural-input text-[13px]"
              />
              <select
                aria-label="Top K chunks"
                value={testTopK}
                onChange={(e) => setTestTopK(Number(e.target.value))}
                className="h-10 px-3 rounded-xl neural-input text-xs font-mono"
              >
                <option value={3}>Top 3</option>
                <option value={5}>Top 5</option>
                <option value={10}>Top 10</option>
              </select>
              <button
                type="submit"
                disabled={retrievalLoading}
                className="h-10 px-5 rounded-xl neural-btn-secondary text-[13px] font-medium cursor-pointer whitespace-nowrap"
              >
                {retrievalLoading ? "Testing…" : "Test Retrieval"}
              </button>
            </form>

            {retrievalResult && (
              <div className="space-y-3 pt-2 border-t border-[rgba(186,206,240,0.09)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className={retrievalResult.semanticVectorUsed ? "text-[#34D399]" : "text-[#DFB95B]"}>
                    Engine: {retrievalResult.engine}
                    {!retrievalResult.semanticVectorUsed ? " (lexical keyword match)" : ""}
                  </span>
                  <span className="text-[#A6B4CB]">
                    {retrievalResult.results.length} chunks · {retrievalResult.latencyMs}ms
                  </span>
                </div>
                {retrievalResult.fallbackReason && (
                  <p className="text-xs text-[#DFB95B]">{retrievalResult.fallbackReason}</p>
                )}
                {retrievalResult.results.length === 0 ? (
                  <p className="text-xs text-[#8494B0]">No matching chunks found for this query.</p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {retrievalResult.results.map((r) => (
                      <div
                        key={r.chunk_id}
                        className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.10)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#F5F7FB]">
                            {r.document_title} <span className="font-mono text-[#8494B0]">#{r.chunk_index}</span>
                          </span>
                          <span className="font-mono text-[#7BB0FF] tabular-nums">score: {r.score}</span>
                        </div>
                        <p className="text-xs text-[#A6B4CB] leading-relaxed line-clamp-3">{r.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <NeuralDataTable
            title="Knowledge Corpus"
            icon={Database}
            rows={filteredDocs}
            columns={ragColumns}
            rowKey={(d) => d.id}
            pageSize={pageSize}
            totalOverride={ragData.corpus.totalDocuments}
            pageOverride={page}
            onPageChange={onPageChange}
            loading={fetchState?.loading}
            error={fetchState?.error}
            onRetry={onRetry}
            searchValue={ragSearch}
            onSearchChange={setRagSearch}
            searchPlaceholder="Filter documents..."
            emptyMessage="No custom RAG documents indexed."
          />
        </div>
      )}
    </SectionStateGate>
  );
}
