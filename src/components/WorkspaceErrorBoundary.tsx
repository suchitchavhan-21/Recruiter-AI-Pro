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
        className="max-w-lg mx-auto my-12 p-6 glass-panel rounded-2xl border border-rose-500/30 space-y-4 text-center"
      >
        <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white">Workspace Module Interrupted</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            A component encountered an unexpected state. Your saved SQLite records remain intact.
          </p>
          {this.state.errorMessage && (
            <p className="text-[10px] font-mono text-rose-300 break-words pt-1">{this.state.errorMessage}</p>
          )}
        </div>
        <button
          type="button"
          onClick={this.handleRecover}
          className="px-4 py-2 bg-[#6D5EF8] hover:bg-[#5b4be0] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Recover Workspace</span>
        </button>
      </div>
    );
  }
}
