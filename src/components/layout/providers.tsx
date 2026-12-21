"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ToastProvider } from "@/components/ui/toast";
import { WorkloadProvider } from "@/context/workload-context";
import { LeadCaptureModal } from "@/components/modals/lead-capture-modal";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={180}>
        <ToastProvider>
          <WorkloadProvider>
            {children}
            <LeadCaptureModal />
          </WorkloadProvider>
        </ToastProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}
