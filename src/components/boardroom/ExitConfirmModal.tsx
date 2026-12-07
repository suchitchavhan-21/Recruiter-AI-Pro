import React from "react";
import { AlertTriangle, LogOut, X, Award, ArrowRight } from "lucide-react";
import { useEscapeClose } from "../../hooks/useEscapeClose";

interface ExitConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmExit: () => void;
  onFinishEarly?: () => void;
  questionsAnswered: number;
  totalQuestions: number;
}

export function ExitConfirmModal({
  isOpen,
  onClose,
  onConfirmExit,
  onFinishEarly,
  questionsAnswered,
  totalQuestions
}: ExitConfirmModalProps) {
  useEscapeClose(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div 
      id="modal-boardroom-exit-confirm"
      className="fixed inset-0 z-50 bg-[#02050c]/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-confirm-modal-title"
        className="w-full max-w-md liquid-glass-strong rounded-2xl p-6 space-y-5 text-left relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--bg-app)] border border-[var(--negative)]/40 flex items-center justify-center text-[var(--negative)]">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <h3
                id="exit-confirm-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Leave Live Boardroom?
              </h3>
              <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                Progress: {questionsAnswered} of {totalQuestions} questions completed
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-raised)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          You are currently in an active interview simulation. Choose whether you would like to conclude now and generate an evaluation report for the questions answered so far, or discard the session and return to the dashboard.
        </p>

        <div className="space-y-2.5 pt-2">
          {onFinishEarly && questionsAnswered > 0 && (
            <button
              type="button"
              id="btn-exit-finish-early"
              onClick={onFinishEarly}
              className="w-full h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer group"
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4" strokeWidth={1.5} />
                <span>Finish Early & View Evaluation</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.5} />
            </button>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              id="btn-exit-cancel"
              onClick={onClose}
              className="h-9 px-4 btn-secondary rounded-lg text-xs font-medium cursor-pointer"
            >
              Stay in Session
            </button>
            <button
              type="button"
              id="btn-exit-confirm-leave"
              onClick={onConfirmExit}
              className="h-9 px-4 bg-[var(--negative)] hover:opacity-90 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-opacity"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Discard & Exit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

