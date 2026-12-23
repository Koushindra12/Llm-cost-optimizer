"use client";

import * as React from "react";
import { DEMO_WORKLOADS } from "@/data/demo-workloads";
import { analyzeWorkloads } from "@/lib/optimizer";
import {
  calculateTotalMonthlyCost,
  type TotalMonthlyCostResult,
} from "@/lib/cost-engine";
import {
  generateDowngradeRecommendations,
  type DowngradeRecommendationSummary,
} from "@/lib/downgrade-engine";
import {
  calculateTotalPromptCachingOptimization,
  type CachingOptimizationSummary,
} from "@/lib/caching-engine";
import {
  calculateTotalBatchOptimization,
  type BatchOptimizationSummary,
} from "@/lib/batch-engine";
import {
  generateRoutingRecommendations,
  type RoutingOptimizationSummary,
} from "@/lib/routing-engine";
import {
  calculateTotalCommittedCapacityOptimization,
  DEFAULT_EXPECTED_UTILIZATION_PCT,
  DEFAULT_HYPOTHETICAL_DISCOUNT_PCT,
  type CommittedCapacityOptimizationSummary,
} from "@/lib/committed-capacity-engine";
import {
  loadSidebarCollapsed,
  loadWorkloads,
  resetWorkloadsToDemo,
  saveSidebarCollapsed,
  saveWorkloads,
} from "@/lib/storage";
import type { CostAnalysisSummary } from "@/types/analysis";
import type { WorkloadItem } from "@/types/workload";
import type {
  AnalysisReportRow,
  FullAnalysisReportBundle,
  WorkloadRow,
} from "@/lib/supabase/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mapRowToWorkload(row: WorkloadRow): WorkloadItem {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    modelId: row.model_id,
    monthlyRequests: Number(row.monthly_requests),
    avgInputTokens: Number(row.avg_input_tokens),
    avgOutputTokens: Number(row.avg_output_tokens),
    taskType: row.task_type,
    qualityRequirement: row.quality_requirement,
    repeatedPrefixPct: Number(row.repeated_prefix_pct),
    batchEligiblePct: Number(row.batch_eligible_pct),
    source: row.source,
    inferredFields: Array.isArray(row.inferred_fields) ? row.inferred_fields : [],
    notes: row.notes ?? undefined,
  };
}

export type CloudPersistenceStatus =
  | "checking"
  | "connected"
  | "local-only";

interface WorkloadContextValue {
  workloads: WorkloadItem[];
  isHydrated: boolean;
  cloudStatus: CloudPersistenceStatus;
  savedReports: AnalysisReportRow[];
  saveReportToCloud: (options?: {
    title?: string;
    isPublic?: boolean;
  }) => Promise<{
    ok: boolean;
    data?: FullAnalysisReportBundle;
    error?: string;
  }>;
  refreshSavedReports: () => Promise<void>;
  baseCostSummary: TotalMonthlyCostResult;
  downgradeSummary: DowngradeRecommendationSummary;
  cachingSummary: CachingOptimizationSummary;
  batchSummary: BatchOptimizationSummary;
  routingSummary: RoutingOptimizationSummary;
  committedCapacitySummary: CommittedCapacityOptimizationSummary;
  committedAllowHypothetical: boolean;
  setCommittedAllowHypothetical: (allowed: boolean) => void;
  committedDiscountPct: number;
  setCommittedDiscountPct: (pct: number) => void;
  committedUtilizationPct: number;
  setCommittedUtilizationPct: (pct: number) => void;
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
  const [cloudStatus, setCloudStatus] =
    React.useState<CloudPersistenceStatus>("checking");
  const [savedReports, setSavedReports] = React.useState<AnalysisReportRow[]>([]);
  const [committedAllowHypothetical, setCommittedAllowHypothetical] =
    React.useState<boolean>(true);
  const [committedDiscountPct, setCommittedDiscountPct] =
    React.useState<number>(DEFAULT_HYPOTHETICAL_DISCOUNT_PCT);
  const [committedUtilizationPct, setCommittedUtilizationPct] =
    React.useState<number>(DEFAULT_EXPECTED_UTILIZATION_PCT);

  const persist = React.useCallback((next: WorkloadItem[]) => {
    cachedWorkloads = next;
    saveWorkloads(next);
    emitStoreChange();
  }, []);

  const refreshSavedReports = React.useCallback(async () => {
    try {
      const res = await fetch("/api/reports");
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok: boolean;
        data?: AnalysisReportRow[];
      };
      if (json.ok && Array.isArray(json.data)) {
        setSavedReports(json.data);
      }
    } catch {
      // Non-fatal in local demo mode
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function initCloudSession() {
      try {
        const res = await fetch("/api/workspace-session", { method: "POST" });
        if (!res.ok) {
          if (active) setCloudStatus("local-only");
          return;
        }
        const json = (await res.json()) as {
          ok: boolean;
          configured?: boolean;
        };
        if (!active) return;
        if (!json.configured) {
          setCloudStatus("local-only");
          return;
        }
        setCloudStatus("connected");

        const [wlRes, repRes] = await Promise.all([
          fetch("/api/workloads"),
          fetch("/api/reports"),
        ]);

        if (!active) return;
        if (wlRes.ok) {
          const wlJson = (await wlRes.json()) as {
            ok: boolean;
            data?: WorkloadRow[];
          };
          if (wlJson.ok && Array.isArray(wlJson.data) && wlJson.data.length > 0) {
            persist(wlJson.data.map(mapRowToWorkload));
          }
        }
        if (repRes.ok) {
          const repJson = (await repRes.json()) as {
            ok: boolean;
            data?: AnalysisReportRow[];
          };
          if (repJson.ok && Array.isArray(repJson.data)) {
            setSavedReports(repJson.data);
          }
        }
      } catch {
        if (active) setCloudStatus("local-only");
      }
    }
    void initCloudSession();
    return () => {
      active = false;
    };
  }, [persist]);

  const setSidebarCollapsed = React.useCallback((collapsed: boolean) => {
    cachedSidebarCollapsed = collapsed;
    saveSidebarCollapsed(collapsed);
    emitStoreChange();
  }, []);

  const addWorkload = React.useCallback(
    (item: Omit<WorkloadItem, "id">) => {
      const tempId = `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: WorkloadItem = {
        ...item,
        id: tempId,
      };
      persist([created, ...getWorkloadsSnapshot()]);

      if (cloudStatus === "connected") {
        void fetch("/api/workloads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: item.name,
            provider: item.provider,
            modelId: item.modelId,
            monthlyRequests: item.monthlyRequests,
            avgInputTokens: item.avgInputTokens,
            avgOutputTokens: item.avgOutputTokens,
            taskType: item.taskType,
            qualityRequirement: item.qualityRequirement,
            repeatedPrefixPct: item.repeatedPrefixPct,
            batchEligiblePct: item.batchEligiblePct,
            source: item.source ?? "manual",
            inferredFields: item.inferredFields ?? [],
            notes: item.notes ?? null,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((json: { ok: boolean; data?: WorkloadRow } | null) => {
            if (json?.ok && json.data) {
              const saved = mapRowToWorkload(json.data);
              persist(
                getWorkloadsSnapshot().map((w) => (w.id === tempId ? saved : w))
              );
            }
          })
          .catch(() => {});
      }
      return created;
    },
    [cloudStatus, persist]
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

      if (cloudStatus === "connected" && UUID_PATTERN.test(id)) {
        void fetch(`/api/workloads/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }).catch(() => {});
      }
    },
    [cloudStatus, persist]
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
      if (cloudStatus === "connected" && UUID_PATTERN.test(id)) {
        void fetch(`/api/workloads/${encodeURIComponent(id)}`, {
          method: "DELETE",
        }).catch(() => {});
      }
    },
    [cloudStatus, persist]
  );

  const saveReportToCloud = React.useCallback(
    async (options?: { title?: string; isPublic?: boolean }) => {
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: options?.title ?? "LLM Cost & Optimization Analysis",
            isPublic: options?.isPublic ?? true,
            // Send only raw workload inputs; server computes ALL trusted totals
            workloads: getWorkloadsSnapshot().map((w) => ({
              name: w.name,
              provider: w.provider,
              modelId: w.modelId,
              monthlyRequests: w.monthlyRequests,
              avgInputTokens: w.avgInputTokens,
              avgOutputTokens: w.avgOutputTokens,
              taskType: w.taskType,
              qualityRequirement: w.qualityRequirement,
              repeatedPrefixPct: w.repeatedPrefixPct,
              batchEligiblePct: w.batchEligiblePct,
              source: w.source ?? "manual",
              inferredFields: w.inferredFields ?? [],
              notes: w.notes ?? null,
            })),
          }),
        });

        const json = (await res.json()) as {
          ok: boolean;
          data?: FullAnalysisReportBundle;
          error?: string;
        };

        if (!res.ok || !json.ok || !json.data) {
          return {
            ok: false,
            error: json.error ?? `Failed to save report (HTTP ${res.status}).`,
          };
        }

        setSavedReports((prev) => [json.data!.report, ...prev]);
        return { ok: true, data: json.data };
      } catch {
        return {
          ok: false,
          error: "Network error while saving report to Supabase.",
        };
      }
    },
    []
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
  const downgradeSummary = React.useMemo(
    () => generateDowngradeRecommendations(workloads),
    [workloads]
  );
  const cachingSummary = React.useMemo(
    () => calculateTotalPromptCachingOptimization(workloads),
    [workloads]
  );
  const batchSummary = React.useMemo(
    () => calculateTotalBatchOptimization(workloads),
    [workloads]
  );
  const routingSummary = React.useMemo(
    () => generateRoutingRecommendations(workloads),
    [workloads]
  );
  const committedCapacitySummary = React.useMemo(
    () =>
      calculateTotalCommittedCapacityOptimization(workloads, {
        allowHypotheticalScenario: committedAllowHypothetical,
        scenarioDiscountPct: committedDiscountPct,
        expectedUtilizationPct: committedUtilizationPct,
      }),
    [
      workloads,
      committedAllowHypothetical,
      committedDiscountPct,
      committedUtilizationPct,
    ]
  );
  const analysis = React.useMemo(() => analyzeWorkloads(workloads), [workloads]);

  const value = React.useMemo(
    () => ({
      workloads,
      isHydrated,
      cloudStatus,
      savedReports,
      saveReportToCloud,
      refreshSavedReports,
      baseCostSummary,
      downgradeSummary,
      cachingSummary,
      batchSummary,
      routingSummary,
      committedCapacitySummary,
      committedAllowHypothetical,
      setCommittedAllowHypothetical,
      committedDiscountPct,
      setCommittedDiscountPct,
      committedUtilizationPct,
      setCommittedUtilizationPct,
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
      cloudStatus,
      savedReports,
      saveReportToCloud,
      refreshSavedReports,
      baseCostSummary,
      downgradeSummary,
      cachingSummary,
      batchSummary,
      routingSummary,
      committedCapacitySummary,
      committedAllowHypothetical,
      committedDiscountPct,
      committedUtilizationPct,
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
