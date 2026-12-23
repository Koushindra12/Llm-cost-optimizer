"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Database, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModelPricingSelector } from "@/components/pricing/model-pricing-selector";
import { PlainEnglishAnalyzer } from "@/components/workload/plain-english-analyzer";
import { useWorkloads } from "@/context/workload-context";
import { cn } from "@/lib/utils";

export default function AnalyzePage() {
  const { workloads } = useWorkloads();
  const [activeTab, setActiveTab] = React.useState<"analyzer" | "catalog">(
    "analyzer"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Understand Your AI Workload"
        description="Describe your AI usage in plain English for structured Gemini extraction (with human approval), enter workloads manually, or inspect verified model pricing."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Workloads" },
        ]}
        badge={<Badge variant="default">{workloads.length} active workloads</Badge>}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">
              Cost Analysis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <div
        role="tablist"
        aria-label="Workload configuration views"
        className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "analyzer"}
          onClick={() => setActiveTab("analyzer")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
            activeTab === "analyzer"
              ? "bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E7EB]"
              : "text-[#64748B] hover:text-[#111827]"
          )}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" />
          AI & Manual Workload Intake
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "catalog"}
          onClick={() => setActiveTab("catalog")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
            activeTab === "catalog"
              ? "bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E7EB]"
              : "text-[#64748B] hover:text-[#111827]"
          )}
        >
          <Database className="h-3.5 w-3.5 text-[#0F766E]" />
          Catalog Pricing Inspector
        </button>
      </div>

      {activeTab === "analyzer" ? (
        <PlainEnglishAnalyzer />
      ) : (
        <ModelPricingSelector />
      )}
    </div>
  );
}
