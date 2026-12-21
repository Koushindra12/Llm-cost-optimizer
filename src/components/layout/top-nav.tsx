"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookmarkCheck,
  ChevronDown,
  Menu,
  RotateCcw,
  Share2,
  User,
  BookOpen,
} from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useWorkloads } from "@/context/workload-context";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/format";

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/dashboard", title: "Results Dashboard" },
  { prefix: "/analyze", title: "Workload Configuration" },
  { prefix: "/optimizations", title: "Optimization Breakdown" },
  { prefix: "/report", title: "Public Report Preview" },
  { prefix: "/docs", title: "Methodology & Mock Pricing" },
];

export function TopNav({ onOpenMobile }: { onOpenMobile: () => void }) {
  const pathname = usePathname();
  const { analysis, workloads, resetDemoData, setLeadModalOpen } = useWorkloads();
  const { toast } = useToast();
  const [resetOpen, setResetOpen] = React.useState(false);

  const currentSection =
    ROUTE_TITLES.find((r) => pathname?.startsWith(r.prefix))?.title ??
    "Workspace";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
            className="lg:hidden shrink-0"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="lg:hidden">
            <BrandLogo compact href="/" />
          </div>
          <div className="hidden min-w-0 sm:flex sm:items-center sm:gap-2.5">
            <span className="truncate text-sm font-medium text-[#111827]">
              {currentSection}
            </span>
            <Badge variant="default" className="hidden md:inline-flex">
              Demo Mode · Illustrative Figures
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs">
            <span className="text-[#64748B]">Est. Savings:</span>
            <span className="font-semibold tabular-nums text-[#0F766E]">
              {formatCurrency(analysis.totalMonthlySavings)}/mo
            </span>
            <span className="text-[#94A3B8]">({workloads.length} workloads)</span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            asChild
            className="hidden sm:inline-flex"
          >
            <Link href="/report/demo-123">
              <Share2 className="h-3.5 w-3.5" />
              Share
            </Link>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setLeadModalOpen(true)}
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Save Analysis</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Workspace settings and profile menu"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#CCFBF1] text-[#0F766E]">
                  <User className="h-3.5 w-3.5" />
                </span>
                <span className="hidden md:inline">Demo Team</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2.5 py-2">
                <p className="text-xs font-semibold text-[#111827]">
                  Demo Workspace
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Saved locally in browser storage
                </p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/docs" className="flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-[#64748B]" />
                  Methodology & Mock Pricing
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/report/demo-123" className="flex items-center gap-2">
                  <Share2 className="h-3.5 w-3.5 text-[#64748B]" />
                  View Public Report
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setResetOpen(true)}
                className="text-[#D97706] focus:text-[#D97706]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset to default demo workloads?"
        description="This replaces your custom localStorage workloads with the 4 sample workloads so you can start fresh."
        confirmLabel="Reset Demo Data"
        onConfirm={() => {
          resetDemoData();
          toast({
            title: "Demo data restored",
            description: "Loaded the 4 illustrative sample workloads.",
            variant: "success",
          });
        }}
      />
    </>
  );
}
