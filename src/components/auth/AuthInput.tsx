import React, { forwardRef } from "react";
import { LucideIcon } from "lucide-react";

export interface AuthInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label?: string;
  labelRight?: React.ReactNode;
  icon?: LucideIcon;
  rightAction?: React.ReactNode;
  error?: string;
  helperText?: string;
}

export const AuthInput = forwardRef<HTMLInputElement, AuthInputProps>(
  ({ id, label, labelRight, icon: Icon, rightAction, error, helperText, className = "", ...props }, ref) => {
    return (
      <div className="w-full space-y-1.5 text-left">
        {(label || labelRight) && (
          <div className="flex items-center justify-between">
            {label && (
              <label 
                htmlFor={id} 
                className="block text-xs font-medium text-[#a1a1a6]"
              >
                {label}
              </label>
            )}
            {labelRight}
          </div>
        )}

        <div className="relative">
          {Icon && (
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#85858b] pointer-events-none flex items-center justify-center">
              <Icon className="h-4 w-4" strokeWidth={1.5} />
            </div>
          )}

          <input
            ref={ref}
            id={id}
            className={`
              w-full h-[44px] bg-[#141415] border rounded-[8px] text-sm text-[#ededed] placeholder-[#85858b]
              transition-colors duration-150 focus:outline-none focus:border-[#3b82f6]
              ${Icon ? "pl-10" : "pl-3.5"}
              ${rightAction ? "pr-11" : "pr-3.5"}
              ${error ? "border-[#e5484d] focus:border-[#e5484d]" : "border-white/12"}
              ${className}
            `}
            {...props}
          />

          {rightAction && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
              {rightAction}
            </div>
          )}
        </div>

        {error ? (
          <p className="text-xs text-[#e5484d] font-medium flex items-center gap-1" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-xs text-[#85858b]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

AuthInput.displayName = "AuthInput";
