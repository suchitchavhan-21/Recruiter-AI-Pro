import React from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";

export interface EmailVerificationProps {
  email: string;
  verificationLink?: string;
  isLoading: boolean;
  onVerifyAndLogin: () => void;
  onDismiss?: () => void;
}

export function EmailVerification({
  email,
  verificationLink,
  isLoading,
  onVerifyAndLogin,
  onDismiss
}: EmailVerificationProps) {
  return (
    <div className="p-4 bg-[#141415] border border-[#4cc38a]/35 rounded-xl text-left space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[#4cc38a] font-medium text-xs sm:text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>Account Verification Required</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs text-[#85858b] hover:text-[#ededed] cursor-pointer transition-colors"
          >
            Dismiss
          </button>
        )}
      </div>

      <p className="text-xs text-[#a1a1a6] leading-relaxed">
        A verification link was generated for <strong className="text-[#ededed] font-medium">{email}</strong>.
      </p>

      {verificationLink && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onVerifyAndLogin}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4cc38a] hover:bg-[#5cd098] text-[#141415] text-xs font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#141415]" strokeWidth={1.75} />
                <span>Verifying & Signing In...</span>
              </>
            ) : (
              <>
                <Mail className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Verify Email & Sign In</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
