"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ChevronsLeft,
  ChevronsRight,
  Layers,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Home,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { useWorkloads } from "@/context/workload-context";
import { Badge } from "@/components/ui/badge";

export const APP_NAV_ITEMS = [
  {
    label: "Cost Analysis",
    href: "/dashboard",
    icon: BarChart3,
    description: "KPIs, charts & model mix",
  },
  {
    label: "Workloads",
    href: "/analyze",
    icon: SlidersHorizontal,
    description: "Manual & AI intake",
  },
  {
    label: "Optimizations",
    href: "/optimizations",
    icon: Layers,
    description: "Levers & trade-offs",
  },
  {
    label: "Share Report",
    href: "/report/demo-123",
    icon: Share2,
    description: "Public PII-free link",
  },
  {
    label: "Methodology",
    href: "/docs",
    icon: BookOpen,
    description: "Mock pricing & model logic",
  },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, setSidebarCollapsed, workloads, setLeadModalOpen } =
    useWorkloads();

  return (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen lg:shrink-0 border-r border-[#E5E7EB] bg-[#F8FAFC] transition-[width] duration-200",
        sidebarCollapsed ? "lg:w-[72px]" : "lg:w-[252px]"
      )}
    >
      <div
        className={cn(
          "flex h-15 items-center border-b border-[#E5E7EB] px-4",
          sidebarCollapsed ? "justify-center" : "justify-between"
        )}
      >
        <BrandLogo compact={sidebarCollapsed} href="/" />
        {!sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="Collapse sidebar"
            className="rounded-md p-1.5 text-[#64748B] transition-colors hover:bg-[#E5E7EB]/60 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {sidebarCollapsed && (
        <div className="flex justify-center border-b border-[#E5E7EB] py-2">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            className="rounded-md p-1.5 text-[#64748B] transition-colors hover:bg-[#E5E7EB]/60 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!sidebarCollapsed && (
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
            Workspace
          </p>
        )}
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
              title={sidebarCollapsed ? item.label : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]",
                active
                  ? "bg-white font-medium text-[#111827] shadow-xs ring-1 ring-[#E5E7EB]"
                  : "text-[#64748B] hover:bg-white/70 hover:text-[#111827]",
                sidebarCollapsed && "justify-center px-2"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  active
                    ? "text-[#0F766E]"
                    : "text-[#64748B] group-hover:text-[#111827]"
                )}
              />
              {!sidebarCollapsed && (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <span className="truncate">{item.label}</span>
                  {item.href === "/analyze" && (
                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#64748B]">
                      {workloads.length}
                    </span>
                  )}
                </div>
              )}
            </Link>
          );
        })}

        <div className="pt-4">
          {!sidebarCollapsed && (
            <p className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
              Public Site
            </p>
          )}
          <Link
            href="/"
            title={sidebarCollapsed ? "Marketing Home" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-[#64748B] transition-colors hover:bg-white/70 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]",
              sidebarCollapsed && "justify-center px-2"
            )}
          >
            <Home className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Landing Page</span>}
          </Link>
        </div>
      </nav>

      <div className="border-t border-[#E5E7EB] p-3">
        {!sidebarCollapsed ? (
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="accent">Frontend Demo</Badge>
              <span className="text-[10px] font-medium text-[#64748B]">
                Mock Pricing
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              All figures stay in local browser storage for safe experimentation.
            </p>
            <button
              type="button"
              onClick={() => setLeadModalOpen(true)}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0D625B] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Save Cost Analysis
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLeadModalOpen(true)}
            title="Save Cost Analysis"
            aria-label="Save Cost Analysis"
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white transition-colors hover:bg-[#0D625B] cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        )}
      </div>
    </aside>
  );
}
