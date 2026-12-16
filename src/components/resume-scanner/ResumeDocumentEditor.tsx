import React, { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Download,
  Eye,
  History,
  Italic,
  List,
  ListOrdered,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Underline as UnderlineIcon,
  Undo2,
  X
} from "lucide-react";
import {
  locateSuggestionInHtml,
  type SuggestionStateEntry,
  type UnifiedSuggestionItem
} from "./editorUtils";

export interface ResumeRevisionSummary {
  id: string;
  revisionNumber: number;
  label: string;
  atsScore?: number;
  matchScore?: number;
  createdAt: string;
}

interface ResumeDocumentEditorProps {
  resumeId: string | null;
  fileName?: string;
  originalFormat: string;
  defaultExportFormat: string;
  convertedFromFormat?: string;
  hasOriginalFile: boolean;
  ocrUsed?: boolean;
  editorHtml: string;
  onEditorHtmlChange: (nextHtml: string) => void;
  saveStatus: "idle" | "dirty" | "saving" | "saved" | "error";
  lastSavedAt: string | null;
  onManualSave: () => void;
  revisions: ResumeRevisionSummary[];
  onRestoreRevision: (revisionId: string) => void;
  isRestoringRevision: boolean;
  onReanalyzeDocument: () => void;
  isRescanning: boolean;
  onExportDocument: (variant: "edited" | "original", format: "same" | "pdf" | "docx" | "rtf" | "txt" | "md") => void;
  isExporting: boolean;
  suggestions: UnifiedSuggestionItem[];
  suggestionStates: Record<string, SuggestionStateEntry>;
  onAcceptSuggestion: (item: UnifiedSuggestionItem, customText?: string) => void;
  onRejectSuggestion: (item: UnifiedSuggestionItem) => void;
  onRevertSuggestion: (item: UnifiedSuggestionItem) => void;
  onUpdateCustomSuggestion: (id: string, customText: string) => void;
  onApplyAllPending: () => void;
}

export default function ResumeDocumentEditor({
  resumeId,
  fileName,
  originalFormat,
  defaultExportFormat,
  convertedFromFormat,
  hasOriginalFile,
  ocrUsed,
  editorHtml,
  onEditorHtmlChange,
  saveStatus,
  lastSavedAt,
  onManualSave,
  revisions,
  onRestoreRevision,
  isRestoringRevision,
  onReanalyzeDocument,
  isRescanning,
  onExportDocument,
  isExporting,
  suggestions,
  suggestionStates,
  onAcceptSuggestion,
  onRejectSuggestion,
  onRevertSuggestion,
  onUpdateCustomSuggestion,
  onApplyAllPending
}: ResumeDocumentEditorProps) {
  const [pagePreview, setPagePreview] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] }
      }),
      TextStyle,
      FontSize,
      TextAlign.configure({
        types: ["heading", "paragraph"]
      })
    ],
    content: editorHtml || "<p></p>",
    editorProps: {
      attributes: {
        class: "tiptap-resume-surface focus:outline-none min-h-[520px] px-8 py-7 text-[14px] leading-relaxed",
        "data-testid": "resume-document-editor-surface"
      }
    },
    onUpdate: ({ editor: ed }) => {
      onEditorHtmlChange(ed.getHTML());
    }
  });

  // Sync external state updates (loading saved resume, accepting suggestion, restoring revision)
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (editorHtml && current !== editorHtml) {
      editor.commands.setContent(editorHtml, { emitUpdate: false });
    }
  }, [editor, editorHtml]);

  const currentHeadingValue = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
    ? "h2"
    : editor?.isActive("heading", { level: 3 })
    ? "h3"
    : "p";

  const currentFontSize =
    (editor?.getAttributes("textStyle")?.fontSize as string | undefined) || "11pt";

  const handleHeadingSelect = (val: string) => {
    if (!editor) return;
    if (val === "p") {
      editor.chain().focus().setParagraph().run();
    } else if (val === "h1") {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    } else if (val === "h2") {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (val === "h3") {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    }
  };

  const handleFontSizeSelect = (size: string) => {
    if (!editor) return;
    editor.chain().focus().setFontSize(size).run();
  };

  const pendingCount = suggestions.filter(
    (s) => (suggestionStates[s.id]?.status || "pending") === "pending"
  ).length;
  const acceptedCount = suggestions.filter(
    (s) => suggestionStates[s.id]?.status === "accepted"
  ).length;
  const rejectedCount = suggestions.filter(
    (s) => suggestionStates[s.id]?.status === "rejected"
  ).length;

  const filteredSuggestions = suggestions.filter((s) => {
    const st = suggestionStates[s.id]?.status || "pending";
    return statusFilter === "all" ? true : st === statusFilter;
  });

  const exportExtLabel = defaultExportFormat.toUpperCase();

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header & Document Persistence Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
              Word-Like Resume Editor
            </h3>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--accent-ink)]">
              Original: {originalFormat.toUpperCase()}
            </span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
              {saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "dirty"
                ? "Unsaved edits"
                : saveStatus === "error"
                ? "Save failed"
                : lastSavedAt
                ? `Saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                : "Draft ready"}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {fileName || "Uploaded Resume"} — Edit your document directly, apply or reject suggestions, save revisions, and re-run ATS analysis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRevisions((v) => !v)}
            className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1.5 cursor-pointer"
          >
            <History className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Revisions ({revisions.length})</span>
          </button>
          <button
            type="button"
            onClick={onManualSave}
            disabled={!resumeId || saveStatus === "saving"}
            className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={onReanalyzeDocument}
            disabled={!resumeId || isRescanning}
            className="h-8 px-3 btn-primary rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRescanning ? "animate-spin" : ""}`} strokeWidth={1.5} />
            <span>{isRescanning ? "Re-analyzing..." : "Re-analyze Saved Document"}</span>
          </button>
          <button
            type="button"
            onClick={() => onExportDocument("edited", "same")}
            disabled={!resumeId || isExporting}
            className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>
              {isExporting ? "Exporting..." : `Download ${exportExtLabel}`}
            </span>
          </button>
        </div>
      </div>

      {/* Honest Format-Fidelity Notice */}
      {convertedFromFormat === "doc" && (
        <div className="p-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 text-xs text-[var(--text-primary)]">
          <strong>Legacy .DOC Notice:</strong> Your original <code>.doc</code> file is preserved safely on the server and can be downloaded unchanged anytime. Because legacy binary <code>.doc</code> cannot be modified safely in-place, edited exports download as clean OOXML <strong>.DOCX</strong>.
        </div>
      )}
      {originalFormat === "pdf" && (
        <div className="p-3 rounded-lg border border-[var(--accent)]/35 bg-[var(--bg-card)] text-xs text-[var(--text-secondary)]">
          <strong>PDF Format Handling:</strong> Your original uploaded PDF is preserved separately untouched.{" "}
          {ocrUsed ? "Text was extracted via Gemini multimodal OCR from a scanned/image PDF. " : ""}
          Because PDF files position text with fixed coordinates, your edited version exports as a cleanly reflowed multi-page ATS PDF without overlapping lines or clipping.
        </div>
      )}
      {originalFormat === "rtf" && (
        <div className="p-3 rounded-lg border border-[var(--accent)]/35 bg-[var(--bg-card)] text-xs text-[var(--text-secondary)]">
          <strong>RTF Preservation Active:</strong> Your original <code>.rtf</code> file is stored separately. Edited changes export directly as a clean <code>.rtf</code> rich text document preserving headings, bullets, bold emphasis, and structure.
        </div>
      )}
      {originalFormat === "docx" && (
        <div className="p-3 rounded-lg border border-[var(--positive)]/35 bg-[var(--bg-card)] text-xs text-[var(--text-secondary)]">
          <strong>DOCX Preservation Active:</strong> Your original <code>.docx</code> is stored separately. Matching paragraphs patch OOXML text runs directly so existing fonts, styles, margins, headers/footers, and tables stay intact when exporting <code>.docx</code>.
        </div>
      )}

      {/* Optional Revision History Drawer */}
      {showRevisions && (
        <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-mono font-medium text-[var(--text-primary)]">
              Saved Document Revisions
            </h4>
            {hasOriginalFile && (
              <button
                type="button"
                onClick={() => onExportDocument("original", "same")}
                className="text-xs font-mono text-[var(--accent-ink)] hover:underline cursor-pointer"
              >
                Download Original Unchanged File
              </button>
            )}
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] font-mono">No saved revisions yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto">
              {revisions.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="min-w-0">
                    <div className="text-[var(--text-primary)] font-medium truncate">
                      Rev #{rev.revisionNumber}: {rev.label}
                    </div>
                    <div className="text-[var(--text-muted)] text-[11px] tabular-nums">
                      {new Date(rev.createdAt).toLocaleString()}
                      {typeof rev.atsScore === "number" ? ` · ${rev.atsScore}% ATS` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreRevision(rev.id)}
                    disabled={isRestoringRevision}
                    className="px-2.5 py-1 rounded btn-secondary text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Word-Like Editor (7 cols) + AI Suggestion Queue (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl overflow-hidden flex flex-col">
          {/* Formatting Toolbar */}
          <div className="px-3 py-2 bg-[var(--bg-card)] border-b border-[var(--border-hairline)] flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Paragraph style"
              value={currentHeadingValue}
              onChange={(e) => handleHeadingSelect(e.target.value)}
              className="surface-input h-7 px-2 rounded text-xs font-mono cursor-pointer"
            >
              <option value="p">Paragraph</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
            </select>

            <select
              aria-label="Font size"
              value={currentFontSize}
              onChange={(e) => handleFontSizeSelect(e.target.value)}
              className="surface-input h-7 px-2 rounded text-xs font-mono cursor-pointer"
            >
              <option value="10pt">10pt</option>
              <option value="11pt">11pt</option>
              <option value="12pt">12pt</option>
              <option value="14pt">14pt</option>
              <option value="18pt">18pt</option>
            </select>

            <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />

            <button
              type="button"
              aria-label="Bold"
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={`p-1.5 rounded text-xs cursor-pointer ${
                editor?.isActive("bold")
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <Bold className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Italic"
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={`p-1.5 rounded text-xs cursor-pointer ${
                editor?.isActive("italic")
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <Italic className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Underline"
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              className={`p-1.5 rounded text-xs cursor-pointer ${
                editor?.isActive("underline")
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <UnderlineIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />

            <button
              type="button"
              aria-label="Align left"
              onClick={() => editor?.chain().focus().setTextAlign("left").run()}
              className={`p-1.5 rounded cursor-pointer ${
                editor?.isActive({ textAlign: "left" })
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Align center"
              onClick={() => editor?.chain().focus().setTextAlign("center").run()}
              className={`p-1.5 rounded cursor-pointer ${
                editor?.isActive({ textAlign: "center" })
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <AlignCenter className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Align right"
              onClick={() => editor?.chain().focus().setTextAlign("right").run()}
              className={`p-1.5 rounded cursor-pointer ${
                editor?.isActive({ textAlign: "right" })
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <AlignRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />

            <button
              type="button"
              aria-label="Bullet list"
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              className={`p-1.5 rounded cursor-pointer ${
                editor?.isActive("bulletList")
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <List className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Numbered list"
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              className={`p-1.5 rounded cursor-pointer ${
                editor?.isActive("orderedList")
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />

            <button
              type="button"
              aria-label="Undo edit"
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor?.can().undo()}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              aria-label="Redo edit"
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor?.can().redo()}
              className="p-1.5 rounded text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setPagePreview((v) => !v)}
              className={`ml-auto h-7 px-2.5 rounded text-xs font-mono flex items-center gap-1 cursor-pointer ${
                pagePreview
                  ? "bg-[var(--accent)] text-white"
                  : "btn-secondary"
              }`}
            >
              <Eye className="h-3 w-3" strokeWidth={1.5} />
              <span>{pagePreview ? "Page Preview On" : "Page Preview"}</span>
            </button>
          </div>

          {/* Document Surface */}
          <div
            className={`overflow-y-auto max-h-[680px] ${
              pagePreview
                ? "bg-[#111318] p-6 flex justify-center"
                : "bg-[var(--bg-app)]"
            }`}
          >
            <div
              className={
                pagePreview
                  ? "w-full max-w-[740px] min-h-[880px] bg-white text-slate-900 shadow-xl rounded-sm border border-slate-300 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-2 [&_h2]:text-sm [&_h2]:font-bold [&_h2]:uppercase [&_h2]:tracking-wide [&_h2]:border-b [&_h2]:border-slate-300 [&_h2]:pb-1 [&_h2]:mt-4 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1.5 [&_table]:w-full [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5"
                  : "w-full text-[var(--text-primary)] [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:mb-2 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:uppercase [&_h2]:tracking-wide [&_h2]:text-[var(--accent-ink)] [&_h2]:border-b [&_h2]:border-[var(--border-hairline)] [&_h2]:pb-1 [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-medium [&_h3]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--border-hairline)] [&_td]:p-1.5 [&_th]:border [&_th]:border-[var(--border-hairline)] [&_th]:p-1.5 [&_a]:text-[var(--accent-ink)] [&_a]:underline"
              }
            >
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        {/* AI Suggestions Panel with Revalidation, Custom Edit, Accept & Reject */}
        <div className="lg:col-span-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-4 space-y-4 max-h-[740px] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <h4 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                <span>AI Suggestions ({suggestions.length})</span>
              </h4>
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
                {pendingCount} pending · {acceptedCount} accepted · {rejectedCount} rejected
              </p>
            </div>
            <button
              type="button"
              onClick={onApplyAllPending}
              disabled={pendingCount === 0}
              className="h-7 px-2.5 btn-primary rounded text-xs font-mono disabled:opacity-40 cursor-pointer"
            >
              Apply All Pending
            </button>
          </div>

          <div className="flex gap-1.5 text-xs font-mono">
            {(["all", "pending", "accepted", "rejected"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1 rounded border capitalize cursor-pointer ${
                  statusFilter === tab
                    ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                    : "bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="space-y-3 overflow-y-auto flex-1 pr-1">
            {filteredSuggestions.length === 0 ? (
              <p className="text-xs font-mono text-[var(--text-muted)] py-4 text-center">
                No suggestions in this view.
              </p>
            ) : (
              filteredSuggestions.map((item) => {
                const state = suggestionStates[item.id];
                const status = state?.status || "pending";
                const proposedText = state?.customSuggested ?? item.suggested;
                const location = locateSuggestionInHtml(editorHtml, item.current);

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-lg border space-y-2.5 text-xs ${
                      status === "accepted"
                        ? "border-[var(--positive)]/45 bg-[var(--bg-raised)]"
                        : status === "rejected"
                        ? "border-[var(--border-hairline)] bg-[var(--bg-card)]/50 opacity-75"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-[var(--text-primary)]">{item.title}</div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          {item.source === "grammar" ? "Grammar & Clarity" : item.priority || "ATS Rewrite"}
                          {item.atsGain ? ` · ${item.atsGain}` : ""}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] border uppercase ${
                          status === "accepted"
                            ? "border-[var(--positive)]/40 text-[var(--positive)]"
                            : status === "rejected"
                            ? "border-[var(--negative)]/40 text-[var(--negative)]"
                            : "border-[var(--warning)]/40 text-[var(--warning)]"
                        }`}
                      >
                        {status}
                      </span>
                    </div>

                    {item.explanation && (
                      <p className="text-[var(--text-secondary)] leading-relaxed">{item.explanation}</p>
                    )}

                    <div className="p-2 rounded bg-[var(--bg-app)] border border-[var(--negative)]/25 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-[var(--negative)]">Original content</span>
                        <span className={location.found ? "text-[var(--positive)]" : "text-[var(--warning)]"}>
                          {status === "accepted"
                            ? "Replaced"
                            : location.found
                            ? "Located in document"
                            : "Not found verbatim"}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                        {item.current || "(No verbatim line specified)"}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-mono text-[var(--positive)] block">
                        Proposed replacement (editable)
                      </label>
                      <textarea
                        rows={2}
                        value={proposedText}
                        onChange={(e) => onUpdateCustomSuggestion(item.id, e.target.value)}
                        disabled={status === "accepted" || status === "rejected"}
                        className="w-full surface-input rounded p-2 text-[11px] font-mono leading-relaxed disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {status !== "accepted" && (
                        <button
                          type="button"
                          onClick={() => onAcceptSuggestion(item, proposedText)}
                          className="h-7 px-2.5 rounded bg-[var(--positive)] text-[#141415] font-mono text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="h-3 w-3" strokeWidth={2} />
                          <span>Accept</span>
                        </button>
                      )}
                      {status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() => onRejectSuggestion(item)}
                          className="h-7 px-2.5 rounded border border-[var(--negative)]/40 text-[var(--negative)] font-mono text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--negative)]/10"
                        >
                          <X className="h-3 w-3" strokeWidth={2} />
                          <span>Reject</span>
                        </button>
                      )}
                      {(status === "accepted" || status === "rejected") && (
                        <button
                          type="button"
                          onClick={() => onRevertSuggestion(item)}
                          className="h-7 px-2.5 btn-secondary rounded font-mono text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                          <span>Undo</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
