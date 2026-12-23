"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Database,
  ExternalLink,
  GitBranch,
  Info,
  Layers,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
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
import { useToast } from "@/components/ui/toast";
import { formatCompactNumber, formatPercent } from "@/lib/format";
import { formatCost } from "@/lib/cost-engine";
import { VERIFIED_PROVIDERS } from "@/data/pricing/catalog";
import { AnimatedNumber } from "@/components/ui/motion";

export default function DashboardPage() {
  const {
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
    cloudStatus,
    savedReports,
    saveReportToCloud,
    workloads,
  } = useWorkloads();
  const { toast } = useToast();
  const [savingReport, setSavingReport] = React.useState(false);

  const handleSaveCloudReport = async () => {
    setSavingReport(true);
    const res = await saveReportToCloud({
      title: `AI Cost Analysis (${workloads.length} workloads)`,
      isPublic: true,
    });
    setSavingReport(false);

    if (!res.ok) {
      toast({
        title: "Could not save report to Supabase",
        description: res.error ?? "Configure Supabase environment variables to persist reports.",
        variant: "warning",
      });
      return;
    }

    toast({
      title: "Report saved to Supabase",
      description: `Server computed & stored report (${res.data?.report.share_slug}) with pricing catalog metadata.`,
      variant: "success",
    });
  };
  const annualizedDowngradeSavings = downgradeSummary.totalMonthlySavings * 12;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your AI Cost Analysis"
        description="Base monthly spend, model downgrade recommendations, and provider-specific prompt caching optimization computed deterministically from verified catalog pricing."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Cost Analysis" },
        ]}
        badge={
          <Badge variant={baseCostSummary.hasErrors ? "warning" : "accent"}>
            {baseCostSummary.hasErrors
              ? "Demo Data · Contains Unverified Entries"
              : "Demo Workloads · Verified Catalog Rates"}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveCloudReport}
              disabled={savingReport}
            >
              {savingReport ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
              Save Report
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/analyze">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Edit Workloads ({workloads.length})
              </Link>
            </Button>
          </div>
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
            <CardDescription>After Model Downgrades</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#0F766E]">
              <AnimatedNumber
                value={downgradeSummary.totalRecommendedMonthlyCost}
                formatter={(v) => formatCost(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              {downgradeSummary.recommendedWorkloadCount} workload(s) with cheaper
              verified alternatives
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Monthly Downgrade Savings</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={downgradeSummary.totalMonthlySavings}
                formatter={(v) => formatCost(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              {formatPercent(downgradeSummary.totalSavingsPercentage)} base
              reduction · {formatCost(annualizedDowngradeSavings)}/yr
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Prompt Caching Savings (Current Models)</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={cachingSummary.totalMonthlyCachingSavings}
                formatter={(v) => formatCost(v)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-[#64748B]">
              {formatPercent(cachingSummary.inputSavingsPercentage)} input · Batch:{" "}
              {formatCost(batchSummary.totalMonthlyBatchSavings)} · Routing:{" "}
              {formatCost(routingSummary.totalMonthlyRoutingSavings)} · Committed:{" "}
              {formatCost(committedCapacitySummary.totalMonthlySavingsUsd)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA]/70 px-4 py-3 text-xs text-[#111827]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
        <p className="leading-relaxed text-[#64748B]">
          <span className="font-semibold text-[#111827]">
            No double counting:
          </span>{" "}
          Model Downgrade ({formatCost(downgradeSummary.totalMonthlySavings)}/mo),
          Prompt Caching ({formatCost(cachingSummary.totalMonthlyCachingSavings)}/mo),
          Batch Processing ({formatCost(batchSummary.totalMonthlyBatchSavings)}/mo),
          Smart Model Routing (
          {formatCost(routingSummary.totalMonthlyRoutingSavings)}/mo), and
          Committed Capacity (
          {formatCost(committedCapacitySummary.totalMonthlySavingsUsd)}/mo,
          excluding batch traffic) are each evaluated cleanly against verified
          baseline rules and should not be summed directly.
        </p>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0F766E]" />
              <div>
                <CardTitle>Prompt Caching Optimization (Input Tokens)</CardTitle>
                <CardDescription>
                  Provider-specific cache write, cache read, TTL, and minimum
                  token floor modeling evaluated independently on each workload&apos;s
                  current model (no double counting with model downgrades).
                </CardDescription>
              </div>
            </div>
            <Badge variant="accent">
              Total Caching Savings:{" "}
              {formatCost(cachingSummary.totalMonthlyCachingSavings)}/mo
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Workload</th>
                  <th className="py-2.5 pr-4 font-medium">Repeated Prefix</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Normal Input</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Write Cost</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Read Cost</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Optimized Input</th>
                  <th className="py-2.5 font-medium text-right">Est. Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {cachingSummary.results.map((row) => (
                  <tr key={row.workloadId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {row.workloadName}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {VERIFIED_PROVIDERS[row.providerId].shortName} ·{" "}
                        {row.displayName} ({row.ttlLabel})
                      </div>
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-[#64748B]">
                      <div>{row.repeatedPrefixPct}%</div>
                      <div className="text-[11px]">
                        {formatCompactNumber(row.prefixTokensPerRequest)} tok/req
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          row.status === "beneficial"
                            ? "success"
                            : row.status === "below-min-tokens" ||
                                row.status === "not-beneficial"
                              ? "warning"
                              : "default"
                        }
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.normalInputCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCost(row.cacheWriteCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCost(row.cacheReadCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.optimizedInputCost)}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-[#16A34A]">
                      <div>{formatCost(row.estimatedMonthlySavings)}</div>
                      <div className="text-[11px] font-normal">
                        {formatPercent(row.inputSavingsPercentage)} input
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            {cachingSummary.results.map((row) => (
              <div
                key={`${row.workloadId}-assumptions`}
                className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
              >
                <p className="font-medium text-[#111827]">
                  {row.workloadName}:{" "}
                  <span className="font-normal text-[#64748B]">{row.reason}</span>
                </p>
                {row.assumptions.length > 0 && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Assumptions: {row.assumptions.join(" ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#0F766E]" />
              <div>
                <CardTitle>Batch Processing Optimization (Async API)</CardTitle>
                <CardDescription>
                  Verified asynchronous batch rates evaluated independently on each
                  workload&apos;s current model (no generic 50% shortcut, no double
                  counting with caching or downgrades).
                </CardDescription>
              </div>
            </div>
            <Badge variant="accent">
              Total Batch Savings:{" "}
              {formatCost(batchSummary.totalMonthlyBatchSavings)}/mo (
              {formatPercent(batchSummary.overallSavingsPercentage)})
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Workload</th>
                  <th className="py-2.5 pr-4 font-medium">Batch Share</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Normal Cost</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Sync Portion</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Batch Portion</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Optimized Total</th>
                  <th className="py-2.5 font-medium text-right">Est. Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {batchSummary.results.map((row) => (
                  <tr key={row.workloadId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {row.workloadName}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {VERIFIED_PROVIDERS[row.providerId].shortName} ·{" "}
                        {row.displayName}
                        {row.turnaroundWindow ? ` (${row.turnaroundWindow})` : ""}
                      </div>
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-[#64748B]">
                      <div>{row.batchEligiblePct}%</div>
                      <div className="text-[11px]">
                        {formatCompactNumber(row.eligibleBatchRequests)} req/mo
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          row.status === "beneficial"
                            ? "success"
                            : row.status === "unverified-batch-pricing"
                              ? "warning"
                              : "default"
                        }
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.normalTotalMonthlyCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCost(row.syncPortionCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCost(row.batchPortionCost)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      {formatCost(row.optimizedTotalMonthlyCost)}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-[#16A34A]">
                      <div>{formatCost(row.estimatedMonthlySavings)}</div>
                      <div className="text-[11px] font-normal">
                        {formatPercent(row.savingsPercentage)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            {batchSummary.results.map((row) => (
              <div
                key={`${row.workloadId}-batch-notes`}
                className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
              >
                <p className="font-medium text-[#111827]">
                  {row.workloadName}:{" "}
                  <span className="font-normal text-[#64748B]">{row.reason}</span>
                </p>
                {row.constraints.length > 0 && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Constraints: {row.constraints.join(" ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[#0F766E]" />
              <div>
                <CardTitle>Smart Model Routing Recommendations</CardTitle>
                <CardDescription>
                  Deterministic task-type and complexity routing evaluated
                  independently against base spend (no AI router calls, no
                  unverified benchmark claims, safe fallback retained).
                </CardDescription>
              </div>
            </div>
            <Badge variant="accent">
              Total Routing Savings:{" "}
              {formatCost(routingSummary.totalMonthlyRoutingSavings)}/mo (
              {formatPercent(routingSummary.overallSavingsPercentage)})
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {routingSummary.results.map((row) => (
            <div
              key={row.workloadId}
              className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      {row.workloadName}
                    </h3>
                    <Badge variant="default">
                      Category: {row.classification.routingCategory}
                    </Badge>
                    <Badge variant="default">
                      Strategy:{" "}
                      {row.classification.routingMode === "direct-route"
                        ? "100% Direct Route"
                        : `${row.classification.routedSharePct}% / ${row.classification.primaryFallbackSharePct}% Split`}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{row.message}</p>
                </div>

                <div className="shrink-0">
                  {row.status === "recommended" ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Save {formatCost(row.estimatedMonthlySavings)}/mo (
                      {formatPercent(row.savingsPercentage)})
                    </Badge>
                  ) : row.status === "no-suitable-candidate" ? (
                    <Badge variant="default">Safe Fallback Active</Badge>
                  ) : (
                    <Badge variant="warning">Excluded · Unverified/Invalid</Badge>
                  )}
                </div>
              </div>

              {row.recommendedCandidate && (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[11px] text-[#64748B]">
                      Primary Target
                    </span>
                    <p className="font-medium text-[#111827]">
                      {VERIFIED_PROVIDERS[row.recommendedCandidate.providerId].shortName}{" "}
                      · {row.recommendedCandidate.displayName}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#64748B]">
                      Current → Routed Monthly Cost
                    </span>
                    <p className="font-medium tabular-nums text-[#111827]">
                      {formatCost(row.currentMonthlyCost)} →{" "}
                      <span className="text-[#0F766E]">
                        {formatCost(row.routedMonthlyCost)}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#64748B]">
                      Fallback Plan
                    </span>
                    <p className="text-[#111827]">{row.fallbackPlan}</p>
                  </div>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-[#64748B]">
                <span className="font-medium text-[#111827]">
                  Classification & Trade-offs:
                </span>{" "}
                {row.classification.classificationRationale}{" "}
                {row.recommendedCandidate?.qualityAndPerformanceTradeOffs ??
                  row.fallbackPlan}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <div>
                <CardTitle>
                  Committed Capacity & Provisioned Throughput Optimization
                </CardTitle>
                <CardDescription>
                  Provider-specific reserved capacity & GSU/PTU eligibility. Batch
                  traffic ({formatCost(committedCapacitySummary.totalExcludedBatchSpendUsd)}/mo) is
                  excluded to prevent double counting.
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  committedCapacitySummary.hypotheticalScenarioCount > 0
                    ? "warning"
                    : "default"
                }
              >
                {committedCapacitySummary.hypotheticalScenarioCount > 0
                  ? `Hypothetical ${committedDiscountPct}% Contract Scenario · ${formatCost(committedCapacitySummary.totalMonthlySavingsUsd)}/mo`
                  : `Verified Public Contracts Only · ${formatCost(committedCapacitySummary.verifiedContractMonthlySavingsUsd)}/mo`}
              </Badge>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[#111827]">
              <input
                type="checkbox"
                checked={committedAllowHypothetical}
                onChange={(e) => setCommittedAllowHypothetical(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#0F766E]"
              />
              Enable {committedDiscountPct}% Enterprise Scenario
            </label>

            <label className="flex items-center gap-1.5 text-[#64748B]">
              <span>Scenario Discount:</span>
              <select
                aria-label="Committed capacity scenario discount percentage"
                value={committedDiscountPct}
                onChange={(e) => setCommittedDiscountPct(Number(e.target.value))}
                disabled={!committedAllowHypothetical}
                className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-xs text-[#111827] disabled:opacity-50"
              >
                <option value={10}>10%</option>
                <option value={15}>15%</option>
                <option value={20}>20% (Standard)</option>
                <option value={25}>25%</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[#64748B]">
              <span>Expected Utilization:</span>
              <select
                aria-label="Expected reserved capacity utilization percentage"
                value={committedUtilizationPct}
                onChange={(e) => setCommittedUtilizationPct(Number(e.target.value))}
                className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-xs text-[#111827]"
              >
                <option value={75}>75% (High Idle Risk)</option>
                <option value={80}>80% (Break-Even at 20%)</option>
                <option value={85}>85%</option>
                <option value={90}>90% (Default)</option>
                <option value={95}>95%</option>
                <option value={100}>100% (Flat Load)</option>
              </select>
            </label>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            <div className="space-y-1">
              <p className="font-medium text-[#111827]">
                Contract Verification & Unused-Capacity Risk Notice
              </p>
              <p className="leading-relaxed">
                {committedCapacitySummary.pricingDisclaimer} Total locked
                commitment if enacted:{" "}
                <span className="font-semibold tabular-nums">
                  {formatCost(committedCapacitySummary.totalLockedTermCommitmentUsd)}
                </span>{" "}
                · Estimated idle waste at {committedUtilizationPct}% utilization:{" "}
                <span className="font-semibold tabular-nums">
                  {formatCost(committedCapacitySummary.totalUnusedCapacityWasteUsd)}/mo
                </span>
                .
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Workload</th>
                  <th className="py-2.5 pr-4 font-medium">Program & Min Term</th>
                  <th className="py-2.5 pr-4 font-medium">Pricing Basis & Status</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Eligible Sync</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Committed Cost</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Unused Risk</th>
                  <th className="py-2.5 font-medium text-right">Net Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {committedCapacitySummary.results.map((row) => (
                  <tr key={row.workloadId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {row.workloadName}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {VERIFIED_PROVIDERS[row.providerId].shortName} ·{" "}
                        {row.displayName}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      <div className="text-[#111827]">
                        {row.programName ?? "Not supported"}
                      </div>
                      <div className="text-[11px]">
                        {row.commitmentTermMonths
                          ? `Min ${row.commitmentTermMonths}m term · Min ${formatCost(row.minMonthlyBaselineSpendUsd ?? 0)}/mo`
                          : "Direct PAYG only"}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            row.status === "eligible-beneficial"
                              ? row.pricingBasis === "verified-contract"
                                ? "success"
                                : "warning"
                              : row.status === "utilization-risk-unprofitable"
                                ? "danger"
                                : "default"
                          }
                        >
                          {row.status}
                        </Badge>
                      </div>
                      <div className="mt-1 text-[11px] text-[#64748B]">
                        {row.pricingLabel}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      <div>{formatCost(row.eligibleBaselineSpendUsd)}</div>
                      {row.excludedBatchSpendUsd > 0 && (
                        <div className="text-[11px] text-[#64748B]">
                          -{formatCost(row.excludedBatchSpendUsd)} batch
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#111827]">
                      <div>{formatCost(row.committedMonthlyCostUsd)}</div>
                      {row.totalTermCommitmentUsd > 0 && (
                        <div className="text-[11px] text-[#64748B]">
                          Lock: {formatCost(row.totalTermCommitmentUsd)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-[#D97706]">
                      <div>{formatCost(row.unusedCapacityWasteUsd)}</div>
                      {row.breakEvenUtilizationPct !== null && (
                        <div className="text-[11px] text-[#64748B]">
                          Break-even: {row.breakEvenUtilizationPct}%
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-[#16A34A]">
                      <div>{formatCost(row.estimatedMonthlySavingsUsd)}</div>
                      <div className="text-[11px] font-normal">
                        {formatPercent(row.savingsPercentage)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            {committedCapacitySummary.results.map((row) => (
              <div
                key={`${row.workloadId}-cc-notes`}
                className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs space-y-1"
              >
                <p className="font-medium text-[#111827]">
                  {row.workloadName}:{" "}
                  <span className="font-normal text-[#64748B]">{row.reason}</span>
                </p>
                {row.channelRequirement && (
                  <p className="text-[11px] text-[#64748B]">
                    Requirement: {row.channelRequirement}{" "}
                    {row.unusedCapacityRisk ? `· Risk: ${row.unusedCapacityRisk}` : ""}
                  </p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Model Downgrade Recommendations</CardTitle>
              <CardDescription>
                Top 3 cheaper verified alternatives per workload respecting each
                workload&apos;s required quality tier (model downgrade only).
              </CardDescription>
            </div>
            <Badge variant="accent">
              {downgradeSummary.recommendedWorkloadCount} recommended ·{" "}
              {downgradeSummary.noAlternativeCount} optimal
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {downgradeSummary.recommendations.map((rec) => (
            <div
              key={rec.workloadId}
              className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#111827]">
                      {rec.workloadName}
                    </h3>
                    <Badge variant="default">
                      Quality Req: {rec.qualityRequirement}
                    </Badge>
                    {rec.currentEstimatedQualityTier && (
                      <Badge variant="default">
                        Current Tier: {rec.currentEstimatedQualityTier}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{rec.message}</p>
                </div>

                <div className="shrink-0">
                  {rec.status === "recommended" ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Save {formatCost(rec.estimatedMonthlySavings)}/mo (
                      {formatPercent(rec.savingsPercentage)})
                    </Badge>
                  ) : rec.status === "no-suitable-alternative" ? (
                    <Badge variant="default">No Suitable Alternative</Badge>
                  ) : (
                    <Badge variant="warning">Excluded · Unverified/Invalid</Badge>
                  )}
                </div>
              </div>

              {rec.topAlternatives.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                        <th className="py-2 pr-3 font-medium">Rank</th>
                        <th className="py-2 pr-3 font-medium">Alternative Model</th>
                        <th className="py-2 pr-3 font-medium">Quality Tier</th>
                        <th className="py-2 pr-3 font-medium text-right">Est. Monthly</th>
                        <th className="py-2 pr-3 font-medium text-right">Savings</th>
                        <th className="py-2 font-medium">Trade-offs & Rationale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {rec.topAlternatives.map((alt, idx) => (
                        <tr
                          key={`${alt.providerId}-${alt.modelId}`}
                          className={idx === 0 ? "bg-[#F0FDFA]/50" : undefined}
                        >
                          <td className="py-2.5 pr-3 font-medium text-[#111827]">
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[#111827]">
                              {alt.displayName}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {VERIFIED_PROVIDERS[alt.providerId].shortName} ·{" "}
                              <code className="font-mono">{alt.modelId}</code>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="text-[#111827]">
                              {alt.estimatedQualityTier}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {alt.qualityDifference}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-[#111827]">
                            {formatCost(alt.alternativeMonthlyCost)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-[#16A34A]">
                            <div>{formatCost(alt.monthlySavings)}</div>
                            <div className="text-[11px]">
                              {formatPercent(alt.savingsPercentage)}
                            </div>
                          </td>
                          <td className="py-2.5 text-[#64748B] leading-relaxed">
                            <p className="text-[#111827]">{alt.reason}</p>
                            <p className="mt-0.5 text-[11px]">
                              {alt.qualityTradeOffs}
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button size="sm" asChild>
              <Link href="/docs">
                Inspect Verified Pricing Catalog
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Badge variant={cloudStatus === "connected" ? "success" : "default"}>
              {cloudStatus === "connected"
                ? `Supabase Connected · ${savedReports.length} saved report(s)`
                : "Local Demo Storage (Supabase optional)"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {savedReports.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Analysis Reports (Supabase)</CardTitle>
            <CardDescription>
              Reports computed on the server using verified catalog pricing and stored
              with pricing version provenance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {savedReports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-[#111827]">{rep.title}</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    Base: {formatCost(Number(rep.total_current_monthly_cost))}/mo ·{" "}
                    {rep.workload_count} workload(s) · Slug: {rep.share_slug}
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/report/${rep.share_slug}`}>
                    Open Report
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
