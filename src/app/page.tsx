"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Layers, SlidersHorizontal, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useWorkloads } from "@/context/workload-context";
import { formatCurrency } from "@/lib/format";
import { formatCost } from "@/lib/cost-engine";

export default function StageOneHomePage() {
  const { analysis, baseCostSummary, workloads, setLeadModalOpen } = useWorkloads();

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/docs">Mock Pricing</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/analyze">Configure Workloads</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/dashboard">
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-6 border-b border-[#E5E7EB] pb-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Stage 1 · Design System & Global Layout Ready</Badge>
            <Badge variant="default">Frontend Demo · LocalStorage Persistence</Badge>
          </div>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-[#111827] sm:text-4xl">
            Stop Overpaying for AI.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#64748B]">
            Design tokens, responsive AppShell (collapsible sidebar, top bar, mobile drawer),
            reusable UI primitives, and the client-side FinOps calculation engine are live.
            Step inside the workspace to inspect the layout and live mock calculations.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" asChild>
              <Link href="/dashboard">
                Enter Cost Analysis Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => setLeadModalOpen(true)}
            >
              <Sparkles className="h-4 w-4 text-[#0F766E]" />
              Test Save Analysis Modal
            </Button>
          </div>
        </div>

        <section className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardDescription>Loaded Demo Workloads</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {workloads.length} active
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#64748B]">
                Persisted in browser localStorage with one-click reset.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Current Monthly Spend (Base Engine)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {formatCost(baseCostSummary.combinedMonthlyCost)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#64748B]">
                Deterministic calculation using verified catalog rates.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Optimized Monthly Spend</CardDescription>
              <CardTitle className="text-2xl tabular-nums text-[#0F766E]">
                {formatCurrency(analysis.totalOptimizedMonthlySpend)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#64748B]">
                Includes model right-sizing, caching, batch & routing.
              </p>
            </CardContent>
          </Card>

          <Card className="border-[#99F6E4] bg-[#F0FDFA]/50">
            <CardHeader>
              <CardDescription>Estimated Annual Savings</CardDescription>
              <CardTitle className="text-2xl tabular-nums text-[#0F766E]">
                {formatCurrency(analysis.totalAnnualSavings)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#0F766E]">
                {analysis.overallSavingsPct.toFixed(1)}% illustrative reduction
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <CardTitle>Color & Typography Tokens</CardTitle>
              <CardDescription>
                #FFFFFF primary, #F8FAFC surface, #0F766E teal accent, #E5E7EB borders,
                and tabular numerals.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
                <Layers className="h-4 w-4" />
              </div>
              <CardTitle>Responsive Global Shell</CardTitle>
              <CardDescription>
                Collapsible desktop sidebar, sticky top bar with reset/share actions,
                and mobile slide-over drawer.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <CardTitle>Modular Engine & Primitives</CardTitle>
              <CardDescription>
                Radix dialogs, dropdowns, tooltips, toasts, Zod schemas, and isolated
                mock pricing & optimizer modules.
              </CardDescription>
            </CardHeader>
          </Card>
        </section>
      </main>
    </div>
  );
}
