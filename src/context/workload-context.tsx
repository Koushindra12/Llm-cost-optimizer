"use client";

import * as React from "react";
import { DEMO_WORKLOADS } from "@/data/demo-workloads";
import { analyzeWorkloads } from "@/lib/optimizer";
import {
  loadSidebarCollapsed,
  loadWorkloads,
  resetWorkloadsToDemo,
  saveSidebarCollapsed,
  saveWorkloads,
} from "@/lib/storage";
import type { CostAnalysisSummary } from "@/types/analysis";
import type { WorkloadItem } from "@/types/workload";

interface WorkloadContextValue {
  workloads: WorkloadItem[];
  isHydrated: boolean;
  analysis: CostAnalysisSummary;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  leadModalOpen: boolean;
  setLeadModalOpen: (open: boolean) => void;
  addWorkload: (item: Omit<WorkloadItem, "id">) => WorkloadItem;
  addMultipleWorkloads: (items: Omit<WorkloadItem, "id">[]) => WorkloadItem[];
  updateWorkload: (id: string, patch: Partial<WorkloadItem>) => void;
  duplicateWorkload: (id: string) => WorkloadItem | null;
  deleteWorkload: (id: string) => void;
  resetDemoData: () => void;
}

const WorkloadContext = React.createContext<WorkloadContextValue | null>(null);

export function WorkloadProvider({ children }: { children: React.ReactNode }) {
  const [workloads, setWorkloads] = React.useState<WorkloadItem[]>(DEMO_WORKLOADS);
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsedState] = React.useState(false);
  const [leadModalOpen, setLeadModalOpen] = React.useState(false);

  React.useEffect(() => {
    setWorkloads(loadWorkloads());
    setSidebarCollapsedState(loadSidebarCollapsed());
    setIsHydrated(true);
  }, []);

  const persist = React.useCallback((next: WorkloadItem[]) => {
    setWorkloads(next);
    saveWorkloads(next);
  }, []);

  const setSidebarCollapsed = React.useCallback((collapsed: boolean) => {
    setSidebarCollapsedState(collapsed);
    saveSidebarCollapsed(collapsed);
  }, []);

  const addWorkload = React.useCallback(
    (item: Omit<WorkloadItem, "id">) => {
      const created: WorkloadItem = {
        ...item,
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      persist([created, ...workloads]);
      return created;
    },
    [persist, workloads]
  );

  const addMultipleWorkloads = React.useCallback(
    (items: Omit<WorkloadItem, "id">[]) => {
      const created = items.map((item, idx) => ({
        ...item,
        id: `wl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      }));
      persist([...created, ...workloads]);
      return created;
    },
    [persist, workloads]
  );

  const updateWorkload = React.useCallback(
    (id: string, patch: Partial<WorkloadItem>) => {
      persist(
        workloads.map((w) => (w.id === id ? { ...w, ...patch } : w))
      );
    },
    [persist, workloads]
  );

  const duplicateWorkload = React.useCallback(
    (id: string) => {
      const existing = workloads.find((w) => w.id === id);
      if (!existing) return null;
      const copy: WorkloadItem = {
        ...existing,
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${existing.name} (Copy)`,
      };
      const index = workloads.findIndex((w) => w.id === id);
      const next = [...workloads];
      next.splice(index + 1, 0, copy);
      persist(next);
      return copy;
    },
    [persist, workloads]
  );

  const deleteWorkload = React.useCallback(
    (id: string) => {
      persist(workloads.filter((w) => w.id !== id));
    },
    [persist, workloads]
  );

  const resetDemoData = React.useCallback(() => {
    const defaults = resetWorkloadsToDemo();
    setWorkloads(defaults);
  }, []);

  const analysis = React.useMemo(() => analyzeWorkloads(workloads), [workloads]);

  const value = React.useMemo(
    () => ({
      workloads,
      isHydrated,
      analysis,
      sidebarCollapsed,
      setSidebarCollapsed,
      leadModalOpen,
      setLeadModalOpen,
      addWorkload,
      addMultipleWorkloads,
      updateWorkload,
      duplicateWorkload,
      deleteWorkload,
      resetDemoData,
    }),
    [
      workloads,
      isHydrated,
      analysis,
      sidebarCollapsed,
      setSidebarCollapsed,
      leadModalOpen,
      addWorkload,
      addMultipleWorkloads,
      updateWorkload,
      duplicateWorkload,
      deleteWorkload,
      resetDemoData,
    ]
  );

  return (
    <WorkloadContext.Provider value={value}>
      {children}
    </WorkloadContext.Provider>
  );
}

export function useWorkloads() {
  const ctx = React.useContext(WorkloadContext);
  if (!ctx) {
    throw new Error("useWorkloads must be used within a WorkloadProvider");
  }
  return ctx;
}
