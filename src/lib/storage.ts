import { DEMO_WORKLOADS } from "@/data/demo-workloads";
import type { LeadCaptureEntry, WorkloadItem } from "@/types/workload";

const WORKLOADS_KEY = "llm_cost_optimizer_workloads_v1";
const LEADS_KEY = "llm_cost_optimizer_leads_v1";
const SIDEBAR_KEY = "llm_cost_optimizer_sidebar_collapsed_v1";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function loadWorkloads(): WorkloadItem[] {
  if (!isBrowser()) return DEMO_WORKLOADS;
  try {
    const raw = window.localStorage.getItem(WORKLOADS_KEY);
    if (!raw) return DEMO_WORKLOADS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as WorkloadItem[];
    }
    return DEMO_WORKLOADS;
  } catch {
    return DEMO_WORKLOADS;
  }
}

export function saveWorkloads(workloads: WorkloadItem[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(WORKLOADS_KEY, JSON.stringify(workloads));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export function resetWorkloadsToDemo(): WorkloadItem[] {
  if (isBrowser()) {
    try {
      window.localStorage.setItem(WORKLOADS_KEY, JSON.stringify(DEMO_WORKLOADS));
    } catch {
      // Ignore
    }
  }
  return DEMO_WORKLOADS;
}

export function saveLeadCaptureLocal(entry: LeadCaptureEntry): void {
  if (!isBrowser()) return;
  try {
    const raw = window.localStorage.getItem(LEADS_KEY);
    const existing: LeadCaptureEntry[] = raw ? JSON.parse(raw) : [];
    existing.unshift(entry);
    window.localStorage.setItem(LEADS_KEY, JSON.stringify(existing.slice(0, 10)));
  } catch {
    // Ignore
  }
}

export function loadSidebarCollapsed(): boolean {
  if (!isBrowser()) return false;
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(SIDEBAR_KEY, String(collapsed));
  } catch {
    // Ignore
  }
}
