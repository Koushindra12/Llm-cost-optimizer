"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useWorkloads } from "@/context/workload-context";

export default function AnalyzeStubPage() {
  const { workloads } = useWorkloads();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Understand Your AI Workload"
        description="Configure manual workloads or describe usage in plain English (coming in Stage 3–4)."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Workloads" },
        ]}
        badge={<Badge variant="default">{workloads.length} active</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Workload Configuration Shell</CardTitle>
          <CardDescription>
            Currently holding {workloads.length} demo workloads in localStorage.
            Full multi-step workload builder and plain-English extraction simulator
            will be implemented in Stage 3 & 4.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" asChild>
            <Link href="/dashboard">
              Return to Cost Analysis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
