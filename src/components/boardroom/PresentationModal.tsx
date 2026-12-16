import React, { useState } from "react";
import {
  X,
  Monitor,
  Plus,
  Trash2,
  GitBranch,
  Code2,
  CheckCircle2,
  ArrowRight,
  Link2
} from "lucide-react";
import { useEscapeClose } from "../../hooks/useEscapeClose";
import type { InterviewQuestionType } from "../../types";

interface DiagramNode {
  id: string;
  label: string;
  kind: "client" | "gateway" | "service" | "cache" | "database" | "queue";
  x: number;
  y: number;
}

interface DiagramEdge {
  id: string;
  from: string;
  to: string;
}

interface PresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  roleName: string;
  companyName: string;
  questionText?: string;
  questionType?: InterviewQuestionType;
  expectedFocus?: string;
  onAttachToAnswer?: (artifactText: string) => void;
}

const NODE_KIND_STYLES: Record<DiagramNode["kind"], { badge: string; border: string }> = {
  client: { badge: "Client", border: "border-[var(--border-strong)] text-[var(--text-primary)]" },
  gateway: { badge: "Gateway", border: "border-[var(--accent)]/50 text-[var(--accent-ink)]" },
  service: { badge: "Service", border: "border-[var(--positive)]/50 text-[var(--positive)]" },
  cache: { badge: "Cache", border: "border-[var(--warning)]/50 text-[var(--warning)]" },
  database: { badge: "Database", border: "border-[var(--accent)]/40 text-[var(--text-primary)]" },
  queue: { badge: "Queue", border: "border-[var(--positive)]/40 text-[var(--positive)]" }
};

export function PresentationModal({
  isOpen,
  onClose,
  roleName,
  companyName,
  questionText,
  questionType = "technical",
  expectedFocus,
  onAttachToAnswer
}: PresentationModalProps) {
  const [activeTab, setActiveTab] = useState<"rubric" | "whiteboard" | "code">("rubric");

  // Interactive Whiteboard state
  const [nodes, setNodes] = useState<DiagramNode[]>([
    { id: "n1", label: "Client App", kind: "client", x: 10, y: 45 },
    { id: "n2", label: "API Service", kind: "service", x: 45, y: 45 },
    { id: "n3", label: "Primary Store", kind: "database", x: 80, y: 45 }
  ]);
  const [edges, setEdges] = useState<DiagramEdge[]>([
    { id: "e1", from: "n1", to: "n2" },
    { id: "e2", from: "n2", to: "n3" }
  ]);
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [newNodeKind, setNewNodeKind] = useState<DiagramNode["kind"]>("cache");
  const [connectFrom, setConnectFrom] = useState("n2");
  const [connectTo, setConnectTo] = useState("n3");
  const [attachedMessage, setAttachedMessage] = useState<string | null>(null);

  // Interactive Code & Complexity Pad state
  const [codeLanguage, setCodeLanguage] = useState("typescript");
  const [codeDraft, setCodeDraft] = useState("// Draft your algorithm, API schema, or query here\n");
  const [timeComplexity, setTimeComplexity] = useState("O(n)");
  const [spaceComplexity, setSpaceComplexity] = useState("O(1)");

  useEscapeClose(isOpen, onClose);
  if (!isOpen) return null;

  const notifyAttached = (msg: string) => {
    setAttachedMessage(msg);
    setTimeout(() => setAttachedMessage(null), 2500);
  };

  const handleAddNode = () => {
    const label = newNodeLabel.trim();
    if (!label) return;
    const id = `n-${Date.now().toString(36)}`;
    const col = nodes.length % 3;
    const row = Math.floor(nodes.length / 3);
    const nextNode: DiagramNode = {
      id,
      label,
      kind: newNodeKind,
      x: 10 + col * 30,
      y: Math.min(82, 22 + row * 30)
    };
    setNodes((prev) => [...prev, nextNode]);
    setNewNodeLabel("");
    if (nodes.length > 0) {
      setConnectFrom(nodes[nodes.length - 1].id);
      setConnectTo(id);
    }
  };

  const handleRemoveNode = (id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id));
  };

  const handleAddEdge = () => {
    if (!connectFrom || !connectTo || connectFrom === connectTo) return;
    const exists = edges.some((e) => e.from === connectFrom && e.to === connectTo);
    if (exists) return;
    setEdges((prev) => [...prev, { id: `e-${Date.now().toString(36)}`, from: connectFrom, to: connectTo }]);
  };

  const handleAttachDiagram = () => {
    const nodeSummary = nodes.map((n) => `${n.label} [${n.kind}]`).join(", ");
    const nameMap = new Map<string, string>(nodes.map((n) => [n.id, n.label]));
    const flowSummary = edges
      .map((e) => `${nameMap.get(e.from) || e.from} -> ${nameMap.get(e.to) || e.to}`)
      .join("; ");
    const summary = `[Architecture Whiteboard]: Components(${nodeSummary || "none"}) | Flows(${flowSummary || "none"})`;
    onAttachToAnswer?.(summary);
    notifyAttached("Architecture diagram attached to your active answer.");
  };

  const handleAttachCode = () => {
    const cleaned = codeDraft.trim();
    if (!cleaned) return;
    const summary = `[Code Scratchpad (${codeLanguage}, Time: ${timeComplexity}, Space: ${spaceComplexity})]:\n${cleaned}`;
    onAttachToAnswer?.(summary);
    notifyAttached("Code & complexity notes attached to your active answer.");
  };

  const rubricItems =
    questionType === "behavioral"
      ? [
          {
            title: "1. Situation & Task Ownership (30%)",
            desc: "Frame exact scope, constraints, and what you personally owned—avoid vague 'we did' generalities."
          },
          {
            title: "2. Decision Trade-offs & Execution (40%)",
            desc: "Explain why you chose your path over competing alternatives and how stakeholders aligned."
          },
          {
            title: "3. Quantified Outcome & Reflection (30%)",
            desc: "Cite concrete metrics (latency, revenue, incidents, velocity) and what you would change today."
          }
        ]
      : [
          {
            title: "1. Requirements & Constraints Clarification (25%)",
            desc: `Scope ${roleName || "target system"} scale, SLA targets, consistency bounds, and edge cases explicitly.`
          },
          {
            title: "2. Core Design & Trade-Off Rigor (45%)",
            desc: "Justify data structures, APIs, storage/caching tiers, and bottleneck mitigation under failure."
          },
          {
            title: "3. Verification, Latency & Observability (30%)",
            desc: "Cover testing strategy, metrics/alerting, complexity bounds, and operational rollouts."
          }
        ];

  const nodeById = new Map<string, DiagramNode>(nodes.map((n) => [n.id, n]));

  return (
    <div
      id="modal-boardroom-presentation"
      className="fixed inset-0 z-50 bg-[#02050c]/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="presentation-modal-title"
        className="w-full max-w-4xl liquid-glass-strong rounded-2xl overflow-hidden flex flex-col max-h-[90vh] relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--accent-ink)]">
              <Monitor className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="text-left">
              <h3
                id="presentation-modal-title"
                className="text-sm font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Executive Boardroom Screen Share
              </h3>
              <p className="text-xs text-[var(--text-muted)] font-mono">
                {companyName ? `${companyName} · ` : ""}
                {roleName || "Technical Whiteboard & Code Pad"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-[var(--bg-app)] p-1 rounded-lg border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setActiveTab("rubric")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                  activeTab === "rubric"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Prompt & Rubric
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("whiteboard")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer flex items-center gap-1 ${
                  activeTab === "whiteboard"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <GitBranch className="w-3 h-3" strokeWidth={1.5} />
                <span>Whiteboard</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer flex items-center gap-1 ${
                  activeTab === "code"
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Code2 className="w-3 h-3" strokeWidth={1.5} />
                <span>Code Pad</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="Close presentation overlay"
              onClick={onClose}
              className="p-2 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg border border-[var(--border-hairline)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-left flex-1">
          {attachedMessage && (
            <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-app)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs font-mono flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>{attachedMessage}</span>
            </div>
          )}

          {activeTab === "rubric" && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)] font-mono">
                    Active Question Brief
                  </span>
                  <span className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-card)] px-2 py-0.5 rounded border border-[var(--border-hairline)]">
                    {questionType === "behavioral" ? "Behavioral STAR" : "Technical / Architecture"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                  {questionText || `Role-calibrated simulation for ${roleName || "Candidate"}${companyName ? ` at ${companyName}` : ""}.`}
                </p>
                {expectedFocus && (
                  <p className="text-xs text-[var(--text-secondary)] font-mono">
                    Expected signal: {expectedFocus}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                {rubricItems.map((item) => (
                  <div
                    key={item.title}
                    className="p-3.5 bg-[var(--bg-app)] rounded-xl border border-[var(--border-hairline)] space-y-1"
                  >
                    <span className="text-xs font-mono font-medium text-[var(--accent-ink)]">{item.title}</span>
                    <p className="text-xs text-[var(--text-secondary)]">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "whiteboard" && (
            <div className="space-y-4 animate-fade-in">
              {/* Node & Edge Builder Toolbar */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 bg-[var(--bg-app)] rounded-xl border border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Node component type"
                    value={newNodeKind}
                    onChange={(e) => setNewNodeKind(e.target.value as DiagramNode["kind"])}
                    className="surface-input rounded-lg px-2 h-8 text-xs font-mono"
                  >
                    <option value="client">Client</option>
                    <option value="gateway">Gateway</option>
                    <option value="service">Service</option>
                    <option value="cache">Cache</option>
                    <option value="database">Database</option>
                    <option value="queue">Queue</option>
                  </select>
                  <input
                    type="text"
                    aria-label="Component label"
                    value={newNodeLabel}
                    onChange={(e) => setNewNodeLabel(e.target.value)}
                    placeholder="e.g. Redis Cache, Worker..."
                    className="surface-input rounded-lg px-2.5 h-8 text-xs flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleAddNode}
                    className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Add Node</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Source node"
                    value={connectFrom}
                    onChange={(e) => setConnectFrom(e.target.value)}
                    className="surface-input rounded-lg px-2 h-8 text-xs font-mono flex-1 min-w-0"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <select
                    aria-label="Target node"
                    value={connectTo}
                    onChange={(e) => setConnectTo(e.target.value)}
                    className="surface-input rounded-lg px-2 h-8 text-xs font-mono flex-1 min-w-0"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddEdge}
                    className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Connect</span>
                  </button>
                </div>
              </div>

              {/* Interactive SVG + Node Topology Canvas */}
              <div className="relative h-64 bg-[var(--bg-app)] rounded-xl border border-[var(--border-hairline)] overflow-hidden p-3">
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {edges.map((edge) => {
                    const src = nodeById.get(edge.from);
                    const dst = nodeById.get(edge.to);
                    if (!src || !dst) return null;
                    return (
                      <line
                        key={edge.id}
                        x1={src.x + 8}
                        y1={src.y + 6}
                        x2={dst.x + 8}
                        y2={dst.y + 6}
                        stroke="currentColor"
                        strokeWidth="0.6"
                        className="text-[var(--accent-ink)] opacity-60"
                      />
                    );
                  })}
                </svg>

                {nodes.map((node) => (
                  <div
                    key={node.id}
                    style={{ left: `${node.x}%`, top: `${node.y}%` }}
                    className={`absolute -translate-y-1/2 px-3 py-2 bg-[var(--bg-card)] rounded-lg border text-xs font-mono flex items-center gap-2 shadow-sm ${NODE_KIND_STYLES[node.kind].border}`}
                  >
                    <div>
                      <span className="text-[10px] opacity-75 block uppercase">{NODE_KIND_STYLES[node.kind].badge}</span>
                      <span className="font-medium text-[var(--text-primary)]">{node.label}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove node ${node.label}`}
                      onClick={() => handleRemoveNode(node.id)}
                      className="text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer p-0.5"
                    >
                      <Trash2 className="w-3 h-3" strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono text-[var(--text-muted)]">
                  {nodes.length} components · {edges.length} connections
                </span>
                {onAttachToAnswer && (
                  <button
                    type="button"
                    onClick={handleAttachDiagram}
                    className="h-8 px-4 btn-primary rounded-lg text-xs font-medium cursor-pointer"
                  >
                    Attach Diagram to Answer
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === "code" && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-[var(--text-muted)]">Language:</span>
                  <select
                    aria-label="Code language"
                    value={codeLanguage}
                    onChange={(e) => setCodeLanguage(e.target.value)}
                    className="surface-input rounded-lg px-2.5 h-8 text-xs font-mono"
                  >
                    <option value="typescript">TypeScript</option>
                    <option value="python">Python</option>
                    <option value="go">Go</option>
                    <option value="sql">SQL</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 text-xs font-mono">
                  <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span>Time:</span>
                    <input
                      type="text"
                      value={timeComplexity}
                      onChange={(e) => setTimeComplexity(e.target.value)}
                      className="surface-input rounded-md px-2 h-7 w-20 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span>Space:</span>
                    <input
                      type="text"
                      value={spaceComplexity}
                      onChange={(e) => setSpaceComplexity(e.target.value)}
                      className="surface-input rounded-md px-2 h-7 w-20 text-xs"
                    />
                  </label>
                </div>
              </div>

              <textarea
                aria-label="Interview code scratchpad"
                rows={10}
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab") {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const updated = `${codeDraft.slice(0, start)}  ${codeDraft.slice(end)}`;
                    setCodeDraft(updated);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
                className="w-full surface-input rounded-xl p-3.5 text-xs font-mono leading-relaxed resize-y"
              />

              <div className="flex items-center justify-end">
                {onAttachToAnswer && (
                  <button
                    type="button"
                    onClick={handleAttachCode}
                    className="h-8 px-4 btn-primary rounded-lg text-xs font-medium cursor-pointer"
                  >
                    Attach Code to Answer
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[var(--bg-app)] border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--text-muted)] font-mono">
          <span>Interactive Workspace — attached artifacts are included in interview grading.</span>
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)] cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
