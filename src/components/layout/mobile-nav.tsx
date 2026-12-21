"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Home, RotateCcw, Sparkles, X } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { APP_NAV_ITEMS } from "./sidebar";
import { cn } from "@/lib/utils";
import { useWorkloads } from "@/context/workload-context";
import { useToast } from "@/components/ui/toast";

export function MobileNav({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { workloads, resetDemoData, setLeadModalOpen } = useWorkloads();
  const { toast } = useToast();

  React.useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#111827]/40 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Mobile navigation"
            className="fixed inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col border-r border-[#E5E7EB] bg-white shadow-xl"
          >
            <div className="flex h-15 items-center justify-between border-b border-[#E5E7EB] px-4">
              <BrandLogo href="/" />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="rounded-md p-2 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {APP_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  pathname?.startsWith(`${item.href}/`) ||
                  (item.href.startsWith("/report") && pathname?.startsWith("/report"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm transition-colors",
                      active
                        ? "bg-[#F0FDFA] font-medium text-[#0F766E] ring-1 ring-[#CCFBF1]"
                        : "text-[#111827] hover:bg-[#F8FAFC]"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.href === "/analyze" && (
                      <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#64748B]">
                        {workloads.length}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="pt-3 mt-3 border-t border-[#E5E7EB]">
                <Link
                  href="/"
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
                >
                  <Home className="h-4 w-4" />
                  Landing Page
                </Link>
              </div>
            </nav>

            <div className="space-y-2 border-t border-[#E5E7EB] p-4">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setLeadModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D625B]"
              >
                <Sparkles className="h-4 w-4" />
                Save Cost Analysis
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  onClose();
                  toast({
                    title: "Demo data restored",
                    description: "Reset workloads to the 4 default samples.",
                    variant: "success",
                  });
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
