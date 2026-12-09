"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/**
 * Responsive FinTech modal: renders as a native-feeling bottom sheet on mobile
 * (rounded-t-3xl, drag handle, safe-area padding) and a crisp centered dialog on desktop.
 */
export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "sm:max-w-lg",
  children,
  footer,
  className,
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          "animate-sheet-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-900/10 bg-white shadow-[0_-10px_40px_-8px_rgba(15,23,42,0.2)] sm:max-h-[88vh] sm:rounded-2xl sm:shadow-2xl",
          maxWidthClass,
          className
        )}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300/90" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5 sm:py-4">
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              {title}
            </div>
            {subtitle && (
              <div className="mt-0.5 text-xs text-slate-500">{subtitle}</div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ql-tap -mr-1.5 -mt-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>

        {/* Sticky footer */}
        {footer && (
          <div className="safe-area-bottom shrink-0 border-t border-slate-100 bg-white/95 px-5 py-3.5 backdrop-blur-sm">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
