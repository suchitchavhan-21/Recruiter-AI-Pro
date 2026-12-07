import React, { useState, useEffect } from "react";
import {
  Database,
  Upload,
  Search,
  FileText,
  Trash2,
  Layers,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  Plus
} from "lucide-react";
import { apiFetch } from "../lib/api";

interface DocumentRecord {
  document_id: string;
  title: string;
  created_at: string;
  character_count: number;
  chunk_count: number;
  metadata?: Record<string, any>;
}

interface SearchResultItem {
  chunk_id: string;
  document_id: string;
  document_title: string;
  chunk_index: number;
  text: string;
  score: number;
  metadata?: Record<string, any>;
}

export default function RAGKnowledgeHub() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<any>(null);

  // Ingestion Form State
  const [title, setTitle] = useState("");
  const [role, setRole] = useState("Software Engineer");
  const [technology, setTechnology] = useState("System Design");
  const [content, setContent] = useState("");
  const [isIngesting, setIsIngesting] = useState(false);

  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Semantic Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Notifications
  const [notification, setNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const notify = (message: string, type: "success" | "error" = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const extractErrorText = (errData: any, fallback: string): string => {
    if (typeof errData?.error === "string") return errData.error;
    if (typeof errData?.error?.message === "string") return errData.error.message;
    if (typeof errData?.detail === "string") return errData.detail;
    if (typeof errData?.message === "string") return errData.message;
    return fallback;
  };

  // Fetch status and documents on mount
  const fetchStatusAndDocs = async () => {
    setIsLoadingDocs(true);
    try {
      // 1. Fetch RAG status
      const statusRes = await apiFetch("/api/rag/status");
      if (statusRes.ok) {
        const data = await statusRes.json();
        setServiceStatus(data);
      }

      // 2. Fetch documents
      const docsRes = await apiFetch("/api/rag/documents");
      if (docsRes.ok) {
        const data = await docsRes.json();
        if (data.documents && Array.isArray(data.documents)) {
          setDocuments(data.documents);
        }
      }
    } catch (err: any) {
      console.warn("Failed to load RAG status/docs:", err);
    } finally {
      setIsLoadingDocs(false);
    }
  };

  useEffect(() => {
    fetchStatusAndDocs();
  }, []);

  // Handle Text Ingest
  const handleIngestText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      notify("Please provide both a document title and text content.", "error");
      return;
    }

    setIsIngesting(true);
    try {
      const res = await apiFetch("/api/rag/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          metadata: {
            role: role.trim(),
            technology: technology.trim(),
            source_type: "manual_input"
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        notify(`Indexed "${title}" into ${data.chunks_created} vector chunks!`, "success");
        setTitle("");
        setContent("");
        fetchStatusAndDocs();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(extractErrorText(err, "Failed to ingest text."), "error");
      }
    } catch (err: any) {
      notify(err.message || "Failed to ingest text.", "error");
    } finally {
      setIsIngesting(false);
    }
  };

  // Handle File Upload Ingestion
  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      notify("Please select a file to upload (.pdf, .docx, .txt, .md).", "error");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("title", selectedFile.name.replace(/\.[^/.]+$/, ""));
      formData.append("role", role);
      formData.append("technology", technology);

      const res = await apiFetch("/api/rag/upload", {
        method: "POST",
        body: formData
      });

      if (res.ok) {
        const data = await res.json();
        notify(`Uploaded & indexed "${selectedFile.name}" into ${data.chunks_created} vector chunks!`, "success");
        setSelectedFile(null);
        fetchStatusAndDocs();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(extractErrorText(err, "File upload failed."), "error");
      }
    } catch (err: any) {
      notify(err.message || "File upload failed.", "error");
    } finally {
      setIsUploading(false);
    }
  };

  // Handle Semantic Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const res = await apiFetch("/api/rag/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: searchQuery.trim(),
          top_k: 4
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
      } else {
        const err = await res.json().catch(() => ({}));
        notify(extractErrorText(err, "Vector search failed."), "error");
      }
    } catch (err: any) {
      notify(err.message || "Vector search failed.", "error");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectUploadFile = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) {
      notify("Unsupported file type. Upload a PDF, DOCX, TXT, or MD file.", "error");
      setSelectedFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify("File exceeds the 10 MB upload limit.", "error");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  // Handle Document Delete (iframe-safe inline confirmation)
  const handleDeleteDocument = async (docId: string, docTitle: string) => {
    setPendingDeleteId(null);
    try {
      const res = await apiFetch(`/api/rag/documents/${encodeURIComponent(docId)}`, {
        method: "DELETE"
      });

      if (res.ok) {
        notify(`Deleted "${docTitle}" from vector index.`, "success");
        fetchStatusAndDocs();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(extractErrorText(err, "Failed to delete document."), "error");
      }
    } catch (err: any) {
      notify(err.message || "Failed to delete document.", "error");
    }
  };

  return (
    <div className="w-full space-y-6 pb-12 animate-fade-in">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl neural-surface border flex items-center gap-3 text-xs font-mono animate-slide-up ${
            notification.type === "success"
              ? "border-[var(--positive)]/40 text-[var(--positive)]"
              : "border-[var(--negative)]/40 text-[var(--negative)]"
          }`}
          style={{ boxShadow: "var(--shadow-float)" }}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bento-card relative overflow-hidden p-6">
        <div className="neural-pathway-accent-line" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--accent-ink)]">
              <Database className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <span>FAISS vector engine</span>
            </div>
            <h1
              className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Knowledge Base &amp; Retrieval Index
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              Ingest engineering rubrics, architectural guides, and interview standards. Documents uploaded here are scoped privately to your account workspace and used to ground interview questions.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex items-center gap-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] px-5 py-3.5 rounded-xl shrink-0">
            <div className="text-center">
              <span className="block text-2xl font-medium text-[var(--text-primary)] font-mono tabular-nums">
                {documents.length}
              </span>
              <span className="text-xs text-[var(--text-muted)]">Documents</span>
            </div>
            <div className="h-8 w-px bg-[var(--border-hairline)]" />
            <div className="text-center">
              <span className="block text-2xl font-medium text-[var(--accent-ink)] font-mono tabular-nums">
                {documents.reduce((acc, d) => acc + (d.chunk_count || 0), 0)}
              </span>
              <span className="text-xs text-[var(--text-muted)]">Indexed chunks</span>
            </div>
            <div className="h-8 w-px bg-[var(--border-hairline)]" />
            <div className="text-center">
              <div
                className={`text-xs font-mono font-medium ${
                  serviceStatus?.status === "active"
                    ? "text-[var(--positive)]"
                    : serviceStatus?.status === "fallback"
                    ? "text-[var(--accent-ink)]"
                    : "text-[var(--warning)]"
                }`}
              >
                {serviceStatus?.status === "active"
                  ? "FAISS 768-D"
                  : serviceStatus?.status === "fallback"
                  ? "SQLite Local"
                  : "Service offline"}
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                {serviceStatus?.status === "active"
                  ? "Cosine IP"
                  : serviceStatus?.status === "fallback"
                  ? "Lexical RAG"
                  : "Start AI service"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Ingestion & Upload (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bento-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <h3
                  className="text-base font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Upload Knowledge Document
                </h3>
              </div>
              <span className="text-xs text-[var(--text-muted)] font-mono">PDF, DOCX, TXT, MD</span>
            </div>

            <form onSubmit={handleFileUpload} className="space-y-4">
              <div className="border border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] transition-colors rounded-xl p-6 text-center cursor-pointer bg-[var(--bg-app)]">
                <input
                  type="file"
                  id="rag-file-input"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => handleSelectUploadFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <label htmlFor="rag-file-input" className="cursor-pointer block space-y-2">
                  <div className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] mx-auto flex items-center justify-center">
                    <FileText className="h-5 w-5 text-[var(--accent-ink)]" strokeWidth={1.5} />
                  </div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    {selectedFile ? selectedFile.name : "Choose file to index into vector store"}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selectedFile
                      ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                      : "Supports engineering standards, interview rubrics, and technical notes"}
                  </p>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Target role</label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Backend Engineer"
                    className="w-full surface-input rounded-lg px-3 h-9 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Technology focus</label>
                  <input
                    type="text"
                    value={technology}
                    onChange={(e) => setTechnology(e.target.value)}
                    placeholder="Redis, Kafka, React"
                    className="w-full surface-input rounded-lg px-3 h-9 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className="w-full h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    <span>Chunking and embedding</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" strokeWidth={1.5} />
                    <span>Ingest file into vector store</span>
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="bento-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <h3
                  className="text-base font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Direct Text &amp; Rubric Ingestion
                </h3>
              </div>
              <span className="text-xs text-[var(--text-muted)] font-mono">Sliding overlap chunker</span>
            </div>

            <form onSubmit={handleIngestText} className="space-y-4">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Document title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Distributed consensus rubric"
                  className="w-full surface-input rounded-lg px-3 h-9 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Raw content & guidelines</label>
                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste technical requirements, interview focus areas, or architecture standards"
                  className="w-full surface-input rounded-lg p-3 text-sm leading-relaxed"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={!title.trim() || !content.trim() || isIngesting}
                className="w-full h-9 px-4 btn-secondary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isIngesting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    <span>Processing ingestion</span>
                  </>
                ) : (
                  <>
                    <Layers className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                    <span>Chunk & index text</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Semantic Search Playground (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bento-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <h3
                  className="text-base font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Semantic Retrieval Tester
                </h3>
              </div>
              <span className="text-xs text-[var(--positive)] font-mono">Cosine similarity</span>
            </div>

            <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
              Verify which grounding passages the vector store returns for a prompt.
            </p>

            <form onSubmit={handleSearch} className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search passages"
                  className="w-full surface-input rounded-lg pl-9 pr-3 h-9 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={!searchQuery.trim() || isSearching}
                className="w-full h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSearching ? (
                  <RefreshCw className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <Search className="h-4 w-4" strokeWidth={1.5} />
                )}
                <span>Run semantic search</span>
              </button>
            </form>

            <div className="space-y-3 mt-4 max-h-[460px] overflow-y-auto pr-1">
              {searchResults.length > 0 ? (
                searchResults.map((item, idx) => (
                  <div
                    key={item.chunk_id || idx}
                    className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                        {item.document_title}
                      </span>
                      <span className="text-xs font-mono text-[var(--accent-ink)] tabular-nums shrink-0">
                        {(item.score * 100).toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-4 bg-[var(--bg-card)] p-2.5 rounded-md border border-[var(--border-hairline)]">
                      "{item.text}"
                    </p>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-mono tabular-nums">
                      <span>Chunk #{item.chunk_index}</span>
                      <span>ID: {item.chunk_id}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-[var(--text-muted)] text-xs">
                  {isSearching ? "Searching vector index" : "Run a query above to inspect retrieved chunks."}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ingested Documents Registry Table */}
      <div className="bento-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
            <h2
              className="text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Indexed Knowledge Documents
            </h2>
          </div>
          <button
            onClick={fetchStatusAndDocs}
            disabled={isLoadingDocs}
            className="h-8 px-3 rounded-lg btn-secondary text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDocs ? "animate-spin" : ""}`} strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>

        {documents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] text-[var(--text-muted)] font-mono text-xs">
                <tr>
                  <th className="py-3 px-4 font-normal">Document title</th>
                  <th className="py-3 px-4 font-normal">Role / tech</th>
                  <th className="py-3 px-4 font-normal">Characters</th>
                  <th className="py-3 px-4 font-normal">Chunks</th>
                  <th className="py-3 px-4 font-normal">Indexed at</th>
                  <th className="py-3 px-4 font-normal text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[var(--text-secondary)]">
                {documents.map((doc) => (
                  <tr key={doc.document_id} className="hover:bg-[var(--bg-raised)]/60 transition-colors">
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
                        <span className="truncate max-w-xs">{doc.title}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-secondary)]">
                        {doc.metadata?.role || doc.metadata?.technology || "General"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">
                      {doc.character_count ? `${doc.character_count.toLocaleString()} chars` : "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[var(--accent-ink)] tabular-nums">
                      {doc.chunk_count || 1} chunks
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums">
                      {doc.created_at ? new Date(doc.created_at).toLocaleDateString() : "Default"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {pendingDeleteId === doc.document_id ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(doc.document_id, doc.title)}
                            className="h-7 px-2.5 rounded-md bg-[var(--negative)] text-white text-xs font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="h-7 px-2 rounded-md btn-secondary text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${doc.title}`}
                          onClick={() => setPendingDeleteId(doc.document_id)}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--negative)] transition-colors cursor-pointer"
                          title="Delete from vector store"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-10 text-[var(--text-muted)] text-xs">
            {isLoadingDocs ? "Loading indexed documents" : "No documents indexed yet."}
          </div>
        )}
      </div>
    </div>
  );
}
