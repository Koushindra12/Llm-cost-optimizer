import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingState } from "@/components/ui/loading-state";
import {
  ShareReportView,
  type PublicReportViewModel,
} from "@/components/report/share-report-view";
import { DEMO_WORKLOADS } from "@/data/demo-workloads";
import { VERIFIED_PROVIDERS } from "@/data/pricing/catalog";
import { calculateTotalMonthlyCost, formatCost } from "@/lib/cost-engine";
import { generateDowngradeRecommendations } from "@/lib/downgrade-engine";
import { calculateTotalPromptCachingOptimization } from "@/lib/caching-engine";
import { calculateTotalBatchOptimization } from "@/lib/batch-engine";
import { generateRoutingRecommendations } from "@/lib/routing-engine";
import {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  WORKSPACE_COOKIE_NAME,
  createSupabaseServiceClient,
  getReportByIdOrSlug,
  verifyWorkspaceToken,
  type ActorSession,
} from "@/lib/supabase";

function buildDemoReportViewModel(): PublicReportViewModel {
  const base = calculateTotalMonthlyCost(DEMO_WORKLOADS);
  const downgrade = generateDowngradeRecommendations(DEMO_WORKLOADS);
  const caching = calculateTotalPromptCachingOptimization(DEMO_WORKLOADS);
  const batch = calculateTotalBatchOptimization(DEMO_WORKLOADS);
  const routing = generateRoutingRecommendations(DEMO_WORKLOADS);

  const levers = [
    {
      method: "model-downgrade",
      label: "Model Downgrade",
      monthlySavings: downgrade.totalMonthlySavings,
    },
    {
      method: "prompt-caching",
      label: "Prompt Caching",
      monthlySavings: caching.totalMonthlyCachingSavings,
    },
    {
      method: "batch-processing",
      label: "Batch Processing",
      monthlySavings: batch.totalMonthlyBatchSavings,
    },
    {
      method: "smart-routing",
      label: "Smart Model Routing",
      monthlySavings: routing.totalMonthlyRoutingSavings,
    },
  ];

  const best = [...levers].sort((a, b) => b.monthlySavings - a.monthlySavings)[0];
  const optimizedMonthlyCost = Math.max(
    base.combinedMonthlyCost - best.monthlySavings,
    0
  );
  const savingsPercentage =
    base.combinedMonthlyCost > 0
      ? (best.monthlySavings / base.combinedMonthlyCost) * 100
      : 0;

  return {
    reportId: "demo-123",
    shareSlug: "demo-123",
    title: "AI Cost Optimization Report (Demo Snapshot)",
    isDemo: true,
    isOwner: false,
    isPublic: true,
    expiresAt: null,
    revokedAt: null,
    pricingCatalogVersion: PRICING_CATALOG_VERSION,
    pricingVerifiedDate: PRICING_VERIFIED_DATE,
    workloadCount: base.totalWorkloadCount,
    currentMonthlyCost: base.combinedMonthlyCost,
    optimizedMonthlyCost,
    bestSingleLeverLabel: best.label,
    monthlySavings: best.monthlySavings,
    annualSavings: best.monthlySavings * 12,
    savingsPercentage,
    levers,
    workloads: base.workloadResults.map((w, idx) => ({
      name: w.workloadName,
      providerLabel: VERIFIED_PROVIDERS[w.provider].shortName,
      modelName: w.modelName,
      monthlyRequests: w.monthlyRequests,
      avgInputTokens: DEMO_WORKLOADS[idx]?.avgInputTokens ?? 0,
      avgOutputTokens: DEMO_WORKLOADS[idx]?.avgOutputTokens ?? 0,
      monthlyCost: w.totalMonthlyCost,
    })),
    recommendations: downgrade.recommendations.map((r) => ({
      id: r.workloadId,
      workloadName: r.workloadName,
      method: "model-downgrade",
      rationale: r.message,
      estimatedMonthlySavings: r.estimatedMonthlySavings,
    })),
    shareUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/report/demo-123`,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  if (id === "demo-123") {
    const demo = buildDemoReportViewModel();
    const description = `Estimated monthly savings of ${formatCost(demo.monthlySavings)}/mo (${formatCost(demo.annualSavings)}/yr) across ${demo.workloadCount} LLM workloads.`;
    return {
      title: `${demo.title} — LLM Cost Optimizer`,
      description,
      openGraph: {
        title: demo.title,
        description,
        type: "article",
      },
      twitter: {
        card: "summary_large_image",
        title: demo.title,
        description,
      },
    };
  }

  const client = createSupabaseServiceClient();
  if (client) {
    const res = await getReportByIdOrSlug(client, id, null);
    if (res.ok && res.data.report.is_public) {
      const r = res.data.report;
      const bestSavings = Math.max(
        Number(r.downgrade_monthly_savings),
        Number(r.caching_monthly_savings),
        Number(r.batch_monthly_savings),
        Number(r.routing_monthly_savings)
      );
      const description = `PII-free LLM cost analysis: ${formatCost(Number(r.total_current_monthly_cost))}/mo base spend with up to ${formatCost(bestSavings)}/mo estimated savings.`;
      return {
        title: `${r.title} — LLM Cost Optimizer`,
        description,
        openGraph: {
          title: r.title,
          description,
          type: "article",
        },
        twitter: {
          card: "summary_large_image",
          title: r.title,
          description,
        },
      };
    }
  }

  return {
    title: "Shared Report — LLM Cost Optimizer",
    description: "PII-free LLM cost and optimization analysis summary.",
  };
}

async function resolveServerActor(): Promise<ActorSession | null> {
  const cookieStore = await cookies();
  const wsCookie = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value;
  if (wsCookie) {
    const verified = verifyWorkspaceToken(wsCookie);
    if (verified) {
      return {
        ownerId: `ws:${verified}`,
        userId: null,
        authMode: "workspace-cookie",
      };
    }
  }
  return null;
}

async function SavedReportBody({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (id === "demo-123") {
    return <ShareReportView initialReport={buildDemoReportViewModel()} />;
  }

  const client = createSupabaseServiceClient();
  if (!client) {
    return (
      <Card>
        <CardHeader>
          <div className="mb-1 flex items-center gap-2">
            <Badge variant="warning">Supabase Not Configured</Badge>
            <Badge variant="default">ID: {id}</Badge>
          </div>
          <CardTitle>Saved Report Unavailable</CardTitle>
          <CardDescription>
            Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server to
            retrieve persisted analysis reports.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const actor = await resolveServerActor();
  const res = await getReportByIdOrSlug(client, id, actor);
  if (!res.ok) {
    return (
      <Card className="border-[#FECACA]">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
            <Badge variant="danger">{res.code}</Badge>
          </div>
          <CardTitle>Report Not Accessible</CardTitle>
          <CardDescription>{res.error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { report, recommendations, metadata } = res.data;
  const isOwner = Boolean(actor && report.owner_id === actor.ownerId);

  const levers = [
    {
      method: "model-downgrade",
      label: "Model Downgrade",
      monthlySavings: Number(report.downgrade_monthly_savings),
    },
    {
      method: "prompt-caching",
      label: "Prompt Caching",
      monthlySavings: Number(report.caching_monthly_savings),
    },
    {
      method: "batch-processing",
      label: "Batch Processing",
      monthlySavings: Number(report.batch_monthly_savings),
    },
    {
      method: "smart-routing",
      label: "Smart Model Routing",
      monthlySavings: Number(report.routing_monthly_savings),
    },
  ];
  const best = [...levers].sort((a, b) => b.monthlySavings - a.monthlySavings)[0];
  const current = Number(report.total_current_monthly_cost);
  const optimizedMonthlyCost = Math.max(current - best.monthlySavings, 0);
  const savingsPercentage =
    current > 0 ? (best.monthlySavings / current) * 100 : 0;

  const snapshotBase = (
    report.report_snapshot as {
      baseSummary?: {
        workloadResults?: Array<{
          workloadName: string;
          provider: keyof typeof VERIFIED_PROVIDERS;
          modelName: string;
          monthlyRequests: number;
          totalInputTokens: number;
          totalOutputTokens: number;
          totalMonthlyCost: number;
        }>;
      };
    }
  )?.baseSummary?.workloadResults;

  const viewModel: PublicReportViewModel = {
    reportId: report.id,
    shareSlug: report.share_slug,
    title: report.title,
    isDemo: false,
    isOwner,
    isPublic: report.is_public,
    expiresAt: report.expires_at,
    revokedAt: report.revoked_at,
    pricingCatalogVersion:
      metadata?.pricing_catalog_version ?? PRICING_CATALOG_VERSION,
    pricingVerifiedDate:
      metadata?.pricing_verified_date ?? PRICING_VERIFIED_DATE,
    workloadCount: report.workload_count,
    currentMonthlyCost: current,
    optimizedMonthlyCost,
    bestSingleLeverLabel: best.label,
    monthlySavings: best.monthlySavings,
    annualSavings: best.monthlySavings * 12,
    savingsPercentage,
    levers,
    workloads: (snapshotBase ?? []).map((w) => ({
      name: w.workloadName,
      providerLabel: VERIFIED_PROVIDERS[w.provider]?.shortName ?? w.provider,
      modelName: w.modelName,
      monthlyRequests: w.monthlyRequests,
      avgInputTokens:
        w.monthlyRequests > 0
          ? Math.round(w.totalInputTokens / w.monthlyRequests)
          : 0,
      avgOutputTokens:
        w.monthlyRequests > 0
          ? Math.round(w.totalOutputTokens / w.monthlyRequests)
          : 0,
      monthlyCost: w.totalMonthlyCost,
    })),
    recommendations: recommendations.map((r) => ({
      id: r.id,
      workloadName: r.workload_name,
      method: r.method,
      rationale: r.rationale,
      estimatedMonthlySavings: Number(r.estimated_monthly_savings),
    })),
    shareUrl: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/report/${report.share_slug}`,
  };

  return <ShareReportView initialReport={viewModel} />;
}

export default function ShareReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-15 max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Workspace
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Suspense fallback={<LoadingState rows={4} />}>
          <SavedReportBody params={params} />
        </Suspense>
      </main>
    </div>
  );
}
