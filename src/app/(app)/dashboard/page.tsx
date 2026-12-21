"use client";

import Link from "next/link";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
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
import { formatCurrency } from "@/lib/format";
import { AnimatedNumber } from "@/components/ui/motion";

export default function DashboardStubPage() {
  const { analysis, workloads } = useWorkloads();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your AI Cost Analysis"
        description="Illustrative cost breakdown across your configured LLM workloads (Stage 1 shell preview; full Recharts visualizations & comparison tables arrive in Stage 5)."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Cost Analysis" },
        ]}
        badge={<Badge variant="accent">Demo Data</Badge>}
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
            <CardDescription>Current Monthly Spend</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              <AnimatedNumber
                value={analysis.totalCurrentMonthlySpend}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Optimized Monthly Spend</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#0F766E]">
              <AnimatedNumber
                value={analysis.totalOptimizedMonthlySpend}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Monthly Savings</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={analysis.totalMonthlySavings}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Annual Savings</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#16A34A]">
              <AnimatedNumber
                value={analysis.totalAnnualSavings}
                formatter={(v) => formatCurrency(v)}
              />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stage 1 Shell Active</CardTitle>
          <CardDescription>
            The global layout, sidebar, navigation, modal, toast system, and live
            client-side optimization engine are running. Next stages will build out
            the marketing landing page, multi-step workload editor, and full
            Recharts analytics dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" asChild>
            <Link href="/docs">
              Inspect Mock Pricing Catalog
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
