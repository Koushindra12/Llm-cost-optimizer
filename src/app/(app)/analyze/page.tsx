"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModelPricingSelector } from "@/components/pricing/model-pricing-selector";
import { useWorkloads } from "@/context/workload-context";

export default function AnalyzePage() {
  const { workloads } = useWorkloads();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Understand Your AI Workload"
        description="Select a provider and model from our verified pricing catalog to inspect standard rates, prompt caching rules, and batch API availability."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Workloads" },
        ]}
        badge={<Badge variant="default">{workloads.length} active workloads</Badge>}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/docs">
              Full Pricing Catalog
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <ModelPricingSelector />
    </div>
  );
}
