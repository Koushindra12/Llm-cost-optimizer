"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useWorkloads } from "@/context/workload-context";

export default function OptimizationsStubPage() {
  const { analysis } = useWorkloads();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Optimization Details"
        description="Detailed breakdown of model downgrades, prompt caching, batch processing, and smart routing."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Cost Analysis", href: "/dashboard" },
          { label: "Optimizations" },
        ]}
        badge={<Badge variant="accent">{analysis.recommendations.length} opportunities</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Optimization Deep-Dive Shell</CardTitle>
          <CardDescription>
            {analysis.recommendations.length} illustrative optimization levers have
            been calculated by the engine. Expandable detail cards arrive in Stage 6.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" asChild>
            <Link href="/dashboard">
              Back to Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
