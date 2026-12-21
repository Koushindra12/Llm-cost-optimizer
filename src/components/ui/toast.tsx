"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
}

interface ToastContextValue {
  toast: (msg: Omit<ToastMessage, "id">) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = React.useCallback(
    (msg: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...msg, id }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const variant = t.variant ?? "info";
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className={cn(
                  "pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg",
                  variant === "success" && "border-[#BBF7D0]",
                  variant === "warning" && "border-[#FDE68A]",
                  variant === "error" && "border-[#FECACA]",
                  variant === "info" && "border-[#E5E7EB]"
                )}
              >
                <div className="mt-0.5 shrink-0">
                  {variant === "success" && (
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  )}
                  {variant === "warning" && (
                    <AlertCircle className="h-4 w-4 text-[#D97706]" />
                  )}
                  {variant === "error" && (
                    <AlertCircle className="h-4 w-4 text-[#DC2626]" />
                  )}
                  {variant === "info" && (
                    <Info className="h-4 w-4 text-[#0F766E]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#111827]">
                    {t.title}
                  </p>
                  {t.description && (
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {t.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#111827]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
