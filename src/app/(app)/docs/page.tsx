import Link from "next/link";
import { ExternalLink, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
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
import {
  MODEL_CATEGORY_LABELS,
  UNVERIFIED_MODEL_CATALOG,
  VERIFIED_MODEL_CATALOG,
  VERIFIED_PROVIDERS,
  formatTokenPricePer1M,
} from "@/data/pricing/catalog";

export default function DocsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified AI Model Pricing Catalog"
        description="Centralized per-1M-token pricing checked against official provider pricing pages. Unverified and Enterprise-only entries are kept strictly separated."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Pricing Catalog" },
        ]}
        badge={<Badge variant="success">Verified 2026-12-21</Badge>}
        actions={
          <Button size="sm" asChild>
            <Link href="/analyze">
              Open Model Selector
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Verified Model Pricing (USD per 1M Tokens)</CardTitle>
              <CardDescription>
                Prompt caching and batch discounts vary by provider and model. Estimated
                capability tiers are illustrative groupings only — not verified benchmarks.
              </CardDescription>
            </div>
            <Badge variant="accent">
              {VERIFIED_MODEL_CATALOG.length} verified models
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Model</th>
                  <th className="py-2.5 pr-4 font-medium">Provider</th>
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Input / 1M</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Output / 1M</th>
                  <th className="py-2.5 pr-4 font-medium">Prompt Caching</th>
                  <th className="py-2.5 pr-4 font-medium">Batch API</th>
                  <th className="py-2.5 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {VERIFIED_MODEL_CATALOG.map((model) => (
                  <tr
                    key={`${model.providerId}-${model.modelId}`}
                    className="hover:bg-[#F8FAFC]"
                  >
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {model.displayName}
                      </div>
                      <code className="font-mono text-[11px] text-[#64748B]">
                        {model.modelId}
                      </code>
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      {VERIFIED_PROVIDERS[model.providerId].name}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="default">
                        {MODEL_CATEGORY_LABELS[model.category]}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-right font-medium tabular-nums text-[#111827]">
                      {formatTokenPricePer1M(model.inputPricePer1M)}
                    </td>
                    <td className="py-3 pr-4 text-right font-medium tabular-nums text-[#111827]">
                      {formatTokenPricePer1M(model.outputPricePer1M)}
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      {model.promptCaching.supported ? (
                        model.promptCaching.verified &&
                        model.promptCaching.cachedInputPricePer1M !== null ? (
                          <span className="inline-flex items-center gap-1 text-[#16A34A] font-medium tabular-nums">
                            <CheckCircle2 className="h-3 w-3" />
                            {formatTokenPricePer1M(
                              model.promptCaching.cachedInputPricePer1M
                            )}
                          </span>
                        ) : (
                          <span className="text-[#D97706]">Supported (Unverified)</span>
                        )
                      ) : (
                        "Not supported"
                      )}
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      {model.batchPricing.supported ? (
                        model.batchPricing.verified &&
                        model.batchPricing.discountPercentage !== null ? (
                          <span className="font-medium text-[#0F766E]">
                            {model.batchPricing.discountPercentage}% off
                          </span>
                        ) : (
                          <span className="text-[#D97706]">Supported (Unverified)</span>
                        )
                      ) : (
                        "No Batch API"
                      )}
                    </td>
                    <td className="py-3">
                      <a
                        href={model.officialPricingSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0F766E] hover:underline"
                      >
                        Docs
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#FDE68A]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
              <CardTitle>Unverified / Enterprise / Unavailable Models</CardTitle>
            </div>
            <Badge variant="warning">
              {UNVERIFIED_MODEL_CATALOG.length} excluded from calculations
            </Badge>
          </div>
          <CardDescription>
            Models without verifiable public per-token rates remain strictly separated
            and carry null prices so they are never silently estimated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Model</th>
                  <th className="py-2.5 pr-4 font-medium">Provider</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {UNVERIFIED_MODEL_CATALOG.map((model) => (
                  <tr key={`${model.providerId}-${model.modelId}`}>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {model.displayName}
                      </div>
                      <code className="font-mono text-[11px] text-[#64748B]">
                        {model.modelId}
                      </code>
                    </td>
                    <td className="py-3 pr-4 text-[#64748B]">
                      {VERIFIED_PROVIDERS[model.providerId].name}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          model.pricingStatus === "unavailable"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {model.pricingStatus}
                      </Badge>
                    </td>
                    <td className="py-3 text-[#64748B]">
                      {model.availabilityNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
