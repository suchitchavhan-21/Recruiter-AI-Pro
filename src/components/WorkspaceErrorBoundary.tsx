import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface WorkspaceErrorBoundaryProps {
  children: React.ReactNode;
  onResetWorkspace?: () => void;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Prevents uncaught UI render or lazy-chunk errors from blanking the entire workspace.
 */
export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected interface rendering error."
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[UI ERROR BOUNDARY]", error, info.componentStack);
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: "" });
    this.props.onResetWorkspace?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="max-w-lg mx-auto my-12 p-7 neural-surface rounded-2xl border border-[var(--negative)]/35 space-y-4 text-center"
      >
        <div className="w-11 h-11 rounded-xl bg-[rgba(248,113,113,0.1)] border border-[var(--negative)]/35 text-[var(--negative)] flex items-center justify-center mx-auto">
          <AlertTriangle className="h-5 w-5" strokeWidth={1.6} />
        </div>
        <div className="space-y-1.5">
          <h3
            className="text-base font-semibold text-[var(--text-primary)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Workspace Module Interrupted
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            A component encountered an unexpected state. Your saved SQLite records remain intact.
          </p>
          {this.state.errorMessage && (
            <p className="text-xs font-mono text-[var(--negative)] break-words pt-1">{this.state.errorMessage}</p>
          )}
        </div>
        <button
          type="button"
          onClick={this.handleRecover}
          className="h-10 px-5 btn-primary rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} />
          <span>Recover Workspace</span>
        </button>
      </div>
    );
  }
}
