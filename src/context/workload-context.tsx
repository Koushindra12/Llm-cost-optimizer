"use client";

import * as React from "react";
import { DEMO_WORKLOADS } from "@/data/demo-workloads";
import { analyzeWorkloads } from "@/lib/optimizer";
import {
  calculateTotalMonthlyCost,
  type TotalMonthlyCostResult,
} from "@/lib/cost-engine";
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
  baseCostSummary: TotalMonthlyCostResult;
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

const listeners = new Set<() => void>();
let cachedWorkloads: WorkloadItem[] | null = null;
let cachedSidebarCollapsed: boolean | null = null;

function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitStoreChange() {
  for (const listener of listeners) {
    listener();
  }
}

function getWorkloadsSnapshot(): WorkloadItem[] {
  if (cachedWorkloads === null) {
    cachedWorkloads = loadWorkloads();
  }
  return cachedWorkloads;
}

function getWorkloadsServerSnapshot(): WorkloadItem[] {
  return DEMO_WORKLOADS;
}

function getSidebarSnapshot(): boolean {
  if (cachedSidebarCollapsed === null) {
    cachedSidebarCollapsed = loadSidebarCollapsed();
  }
  return cachedSidebarCollapsed;
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function getHydratedSnapshot(): boolean {
  return true;
}

function getHydratedServerSnapshot(): boolean {
  return false;
}

export function WorkloadProvider({ children }: { children: React.ReactNode }) {
  const workloads = React.useSyncExternalStore(
    subscribeStore,
    getWorkloadsSnapshot,
    getWorkloadsServerSnapshot
  );
  const sidebarCollapsed = React.useSyncExternalStore(
    subscribeStore,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const isHydrated = React.useSyncExternalStore(
    subscribeStore,
    getHydratedSnapshot,
    getHydratedServerSnapshot
  );
  const [leadModalOpen, setLeadModalOpen] = React.useState(false);

  const persist = React.useCallback((next: WorkloadItem[]) => {
    cachedWorkloads = next;
    saveWorkloads(next);
    emitStoreChange();
  }, []);

  const setSidebarCollapsed = React.useCallback((collapsed: boolean) => {
    cachedSidebarCollapsed = collapsed;
    saveSidebarCollapsed(collapsed);
    emitStoreChange();
  }, []);

  const addWorkload = React.useCallback(
    (item: Omit<WorkloadItem, "id">) => {
      const created: WorkloadItem = {
        ...item,
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      persist([created, ...getWorkloadsSnapshot()]);
      return created;
    },
    [persist]
  );

  const addMultipleWorkloads = React.useCallback(
    (items: Omit<WorkloadItem, "id">[]) => {
      const created = items.map((item, idx) => ({
        ...item,
        id: `wl-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      }));
      persist([...created, ...getWorkloadsSnapshot()]);
      return created;
    },
    [persist]
  );

  const updateWorkload = React.useCallback(
    (id: string, patch: Partial<WorkloadItem>) => {
      persist(
        getWorkloadsSnapshot().map((w) => (w.id === id ? { ...w, ...patch } : w))
      );
    },
    [persist]
  );

  const duplicateWorkload = React.useCallback(
    (id: string) => {
      const current = getWorkloadsSnapshot();
      const existing = current.find((w) => w.id === id);
      if (!existing) return null;
      const copy: WorkloadItem = {
        ...existing,
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${existing.name} (Copy)`,
      };
      const index = current.findIndex((w) => w.id === id);
      const next = [...current];
      next.splice(index + 1, 0, copy);
      persist(next);
      return copy;
    },
    [persist]
  );

  const deleteWorkload = React.useCallback(
    (id: string) => {
      persist(getWorkloadsSnapshot().filter((w) => w.id !== id));
    },
    [persist]
  );

  const resetDemoData = React.useCallback(() => {
    const defaults = resetWorkloadsToDemo();
    cachedWorkloads = defaults;
    emitStoreChange();
  }, []);

  const baseCostSummary = React.useMemo(
    () => calculateTotalMonthlyCost(workloads),
    [workloads]
  );
  const analysis = React.useMemo(() => analyzeWorkloads(workloads), [workloads]);

  const value = React.useMemo(
    () => ({
      workloads,
      isHydrated,
      baseCostSummary,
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
      baseCostSummary,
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
