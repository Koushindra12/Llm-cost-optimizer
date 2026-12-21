"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useWorkloads } from "@/context/workload-context";
import { formatCompactNumber, formatCurrency } from "@/lib/format";
import { formatCost } from "@/lib/cost-engine";
import { VERIFIED_PROVIDERS } from "@/data/pricing/catalog";
import { AnimatedNumber } from "@/components/ui/motion";

export default function DashboardPage() {
  const { analysis, baseCostSummary, workloads } = useWorkloads();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your AI Cost Analysis"
        description="Current monthly spend is computed by the deterministic base cost engine using verified catalog rates. Optimization projections remain Stage 1 placeholders."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Cost Analysis" },
        ]}
        badge={
          <Badge variant={baseCostSummary.hasErrors ? "warning" : "accent"}>
            {baseCostSummary.hasErrors
              ? "Demo Data · Contains Unverified Entries"
              : "Demo Workloads · Verified Base Cost"}
          </Badge>
        }
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/analyze">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Edit Workloads ({workloads.length})
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Current Monthly Spend (Base Engine)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              <AnimatedNumber
                value={baseCostSummary.combinedMonthlyCost}
                formatter={(v) => formatCost(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              {baseCostSummary.totalWorkloadCount} verified workloads ·{" "}
              {formatCompactNumber(
                baseCostSummary.totalInputTokens + baseCostSummary.totalOutputTokens
              )}{" "}
              tokens/mo
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Optimized Monthly Spend (Placeholder)</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#0F766E]">
              <AnimatedNumber
                value={analysis.totalOptimizedMonthlySpend}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              Illustrative Stage 1 placeholder only
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Monthly Savings (Placeholder)</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={analysis.totalMonthlySavings}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              Optimization engine not yet implemented
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Annual Savings (Placeholder)</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={analysis.totalAnnualSavings}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              Optimization engine not yet implemented
            </p>
          </CardContent>
        </Card>
      </div>

      {baseCostSummary.hasErrors && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-[#111827]">
              {baseCostSummary.invalidWorkloads.length} workload(s) excluded from
              verified base totals
            </p>
            {baseCostSummary.invalidWorkloads.map((inv) => (
              <p key={inv.workloadId} className="text-[#64748B]">
                <span className="font-medium text-[#111827]">
                  {inv.workloadName}
                </span>
                : {inv.errors.map((e) => e.message).join(" ")}
              </p>
            ))}
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Deterministic Base Monthly Cost Breakdown</CardTitle>
              <CardDescription>
                Pure calculation using verified catalog input/output rates (no
                caching, batch, or routing discounts applied).
              </CardDescription>
            </div>
            <Badge variant="success">Currency: {baseCostSummary.currency}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Workload</th>
                  <th className="py-2.5 pr-4 font-medium">Provider / Model</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Requests</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Input Tokens</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Output Tokens</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Input Cost</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Output Cost</th>
                  <th className="py-2.5 font-medium text-right">Monthly Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {baseCostSummary.workloadResults.map((row) => (
                  <tr key={row.workloadId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4 font-medium text-[#111827]">
                      {row.workloadName}
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      {VERIFIED_PROVIDERS[row.provider].shortName} ·{" "}
                      <span className="text-[#111827]">{row.modelName}</span>
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCompactNumber(row.monthlyRequests)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCompactNumber(row.totalInputTokens)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCompactNumber(row.totalOutputTokens)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.inputMonthlyCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.outputMonthlyCost)}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-[#111827]">
                      {formatCost(row.totalMonthlyCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#E5E7EB] bg-[#F8FAFC] font-semibold text-[#111827]">
                  <td className="py-3 pr-4" colSpan={3}>
                    Combined Total ({baseCostSummary.totalWorkloadCount} workloads)
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatCompactNumber(baseCostSummary.totalInputTokens)}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatCompactNumber(baseCostSummary.totalOutputTokens)}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatCost(baseCostSummary.totalInputCost)}
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">
                    {formatCost(baseCostSummary.totalOutputCost)}
                  </td>
                  <td className="py-3 text-right tabular-nums text-[#0F766E]">
                    {formatCost(baseCostSummary.combinedMonthlyCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" asChild>
              <Link href="/docs">
                Inspect Verified Pricing Catalog
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
