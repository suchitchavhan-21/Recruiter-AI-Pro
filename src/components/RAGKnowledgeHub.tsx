import React, { useState, useEffect } from "react";
import { 
  Database, 
  Upload, 
  Search, 
  FileText, 
  Trash2, 
  Sparkles, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Cpu, 
  BookOpen, 
  ChevronRight, 
  ExternalLink,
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

  // Semantic Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchThreshold, setSearchThreshold] = useState(0.2);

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

  // Handle Document Delete
  const handleDeleteDocument = async (docId: string, docTitle: string) => {
    if (!confirm(`Are you sure you want to remove "${docTitle}" from the FAISS vector index?`)) return;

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
    <div className="w-full max-w-7xl mx-auto space-y-8 pb-16">
      {/* Toast Notification */}
      {notification && (
        <div className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-xl flex items-center gap-3 text-xs font-semibold animate-in fade-in slide-in-from-top-3 ${
          notification.type === "success" 
            ? "bg-emerald-950/80 border-emerald-500/40 text-emerald-200" 
            : "bg-rose-950/80 border-rose-500/40 text-rose-200"
        }`}>
          {notification.type === "success" ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertCircle className="h-4 w-4 text-rose-400" />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="glass-panel p-6 md:p-8 rounded-2xl border border-white/10 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-mono mb-3">
              <Database className="h-3.5 w-3.5" />
              <span>RAG Knowledge Base & FAISS Vector Engine</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white font-sans tracking-tight">
              Recruitment Grounding & Curriculum Hub
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl mt-1 leading-relaxed">
              Ingest engineering rubrics, company architectural guides, and interview standards. All interviews are retrieval-grounded against this vector store.
            </p>
          </div>

          {/* Quick Metrics Badge */}
          <div className="flex items-center gap-4 bg-black/40 border border-white/10 p-4 rounded-xl backdrop-blur-md">
            <div className="text-center px-2">
              <span className="block text-2xl font-bold text-white font-mono">{documents.length}</span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Documents</span>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="text-center px-2">
              <span className="block text-2xl font-bold text-[#818cf8] font-mono">
                {documents.reduce((acc, d) => acc + (d.chunk_count || 0), 0)}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Indexed Chunks</span>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="text-center px-2">
              <div className={`flex items-center justify-center gap-1.5 text-xs font-semibold ${
                serviceStatus?.status === "active" ? "text-emerald-400" : "text-amber-400"
              }`}>
                <div className={`w-2 h-2 rounded-full ${
                  serviceStatus?.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                }`} />
                <span>{serviceStatus?.status === "active" ? "FAISS 768-D" : "Service Offline"}</span>
              </div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                {serviceStatus?.status === "active" ? "Cosine IP" : "Start AI Service"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Ingestion & Upload (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* File Upload Ingestion Card */}
          <div className="glass-panel p-6 rounded-2xl border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="h-4.5 w-4.5 text-[#818cf8]" />
                <h3 className="text-base font-bold text-white">Upload Knowledge Document</h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">PDF, DOCX, TXT, MD</span>
            </div>

            <form onSubmit={handleFileUpload} className="space-y-4">
              <div className="border-2 border-dashed border-white/15 hover:border-indigo-400/50 transition-all rounded-xl p-6 text-center cursor-pointer bg-white/[0.02]">
                <input 
                  type="file" 
                  id="rag-file-input"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <label htmlFor="rag-file-input" className="cursor-pointer block space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 mx-auto flex items-center justify-center text-slate-300">
                    <FileText className="h-6 w-6 text-[#818cf8]" />
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {selectedFile ? selectedFile.name : "Click or drag file to upload into vector index"}
                  </div>
                  <p className="text-xs text-slate-400">
                    {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : "Supports company engineering standards, interview rubrics, and technical notes"}
                  </p>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Target Role</label>
                  <input 
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Backend Engineer"
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Technology Focus</label>
                  <input 
                    type="text"
                    value={technology}
                    onChange={(e) => setTechnology(e.target.value)}
                    placeholder="e.g. Redis, Kafka, React"
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className="w-full py-2.5 px-4 glass-btn-primary rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Extracting, Chunking & Embedding...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>Ingest File into Vector Store</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Direct Text Ingestion Card */}
          <div className="glass-panel p-6 rounded-2xl border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-4.5 w-4.5 text-[#818cf8]" />
                <h3 className="text-base font-bold text-white">Direct Text & Rubric Ingestion</h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">Sliding Overlap Chunker</span>
            </div>

            <form onSubmit={handleIngestText} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Document Title</label>
                <input 
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Google Cloud Spanner & Distributed Consensus Rubric"
                  className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Raw Content & Guidelines</label>
                <textarea 
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste technical requirements, interview focus areas, expected candidate answers, or company architecture standards here..."
                  className="w-full bg-black/40 border border-white/15 rounded-xl p-3 text-xs text-white leading-relaxed focus:outline-none focus:border-indigo-400"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={!title.trim() || !content.trim() || isIngesting}
                className="w-full py-2.5 px-4 bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                {isIngesting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Processing Ingestion...</span>
                  </>
                ) : (
                  <>
                    <Layers className="h-4 w-4 text-[#818cf8]" />
                    <span>Chunk & Index Text</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Semantic Search Playground (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-panel p-6 rounded-2xl border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="h-4.5 w-4.5 text-[#818cf8]" />
                <h3 className="text-base font-bold text-white">Semantic Retrieval Tester</h3>
              </div>
              <span className="text-xs text-emerald-400 font-mono">Live RAG</span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Test how the vector engine retrieves grounding passages based on cosine similarity scores.
            </p>

            <form onSubmit={handleSearch} className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input 
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g. Distributed cache invalidation or Next.js SSR"
                  className="w-full bg-black/40 border border-white/15 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>

              <button
                type="submit"
                disabled={!searchQuery.trim() || isSearching}
                className="w-full py-2 px-4 glass-btn-primary rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSearching ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>Execute Semantic Search</span>
              </button>
            </form>

            {/* Results Display */}
            <div className="space-y-3 mt-4 max-h-[460px] overflow-y-auto pr-1">
              {searchResults.length > 0 ? (
                searchResults.map((item, idx) => (
                  <div key={item.chunk_id || idx} className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-300 truncate max-w-[200px]">
                        {item.document_title}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                        Score: {(item.score * 100).toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-4 font-sans bg-white/[0.03] p-2.5 rounded-lg border border-white/5">
                      "{item.text}"
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>Chunk #{item.chunk_index}</span>
                      <span>ID: {item.chunk_id}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-500 text-xs">
                  {isSearching ? "Searching vector index..." : "No search queries executed yet. Type a query above."}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ingested Documents Registry Table */}
      <div className="glass-panel p-6 rounded-2xl border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#818cf8]" />
            <h2 className="text-lg font-bold text-white">Indexed Knowledge Documents</h2>
          </div>
          <button
            onClick={fetchStatusAndDocs}
            disabled={isLoadingDocs}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDocs ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {documents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400 uppercase tracking-wider font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4">Document Title</th>
                  <th className="py-3 px-4">Target Role / Tech</th>
                  <th className="py-3 px-4">Characters</th>
                  <th className="py-3 px-4">Chunks</th>
                  <th className="py-3 px-4">Indexed At</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {documents.map((doc) => (
                  <tr key={doc.document_id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-white flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#818cf8] shrink-0" />
                      <span className="truncate max-w-xs">{doc.title}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-slate-300">
                        {doc.metadata?.role || doc.metadata?.technology || "General"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-400">
                      {doc.character_count ? `${doc.character_count.toLocaleString()} chars` : "N/A"}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-indigo-300 font-bold">
                      {doc.chunk_count || 1} chunks
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                      {doc.created_at ? new Date(doc.created_at).toLocaleDateString() : "Default"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleDeleteDocument(doc.document_id, doc.title)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                        title="Delete from Vector Store"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-10 text-slate-500 text-xs">
            {isLoadingDocs ? "Loading indexed documents..." : "No documents indexed yet."}
          </div>
        )}
      </div>
    </div>
  );
}
