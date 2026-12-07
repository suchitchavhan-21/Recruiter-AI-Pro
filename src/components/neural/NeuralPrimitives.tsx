import React from "react";
import { motion } from "motion/react";

export const NEURAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function NeuralBrandMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="npMarkPath" x1="4" y1="18" x2="20" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#DFB95B" />
        </linearGradient>
      </defs>
      <path
        d="M5.5 17.5C9.5 15 11.2 12.2 13.4 9.8C15 8.1 16.8 7 18.8 6.4"
        stroke="url(#npMarkPath)"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M6.2 8.2C9.4 9.5 11.8 12.4 17.8 16.8"
        stroke="rgba(186, 206, 240, 0.35)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="5.5" cy="17.5" r="2.35" fill="#60A5FA" />
      <circle cx="18.8" cy="6.4" r="2.35" fill="#DFB95B" />
      <circle cx="6.2" cy="8.2" r="1.45" fill="#98A6BD" />
      <circle cx="17.8" cy="16.8" r="1.45" fill="#7BB0FF" />
    </svg>
  );
}

export function NeuralSectionTransition({
  children,
  transitionKey,
  className = ""
}: {
  children: React.ReactNode;
  transitionKey?: string;
  className?: string;
}) {
  return (
    <motion.div
      key={transitionKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: NEURAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface NeuralSegmentedTabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export function NeuralSegmentedTabs<T extends string>({
  options,
  activeId,
  onChange,
  layoutId,
  className = ""
}: {
  options: Array<NeuralSegmentedTabOption<T>>;
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-hairline)] ${className}`}
    >
      {options.map((option) => {
        const isActive = activeId === option.id;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.id)}
            className={`relative px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
              isActive
                ? "text-[var(--btn-primary-fg)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ duration: 0.2, ease: NEURAL_EASE }}
                className="absolute inset-0 rounded-lg bg-[var(--btn-primary-bg)] shadow-sm"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.65} />}
              <span>{option.label}</span>
              {typeof option.count === "number" && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? "text-[var(--btn-primary-fg)]/75" : "text-[var(--text-muted)]"
                  }`}
                >
                  {option.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
