import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MOCK_MODELS, PROVIDERS } from "@/data/models";

export default function DocsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Methodology & Mock Pricing Catalog"
        description="Reference rates and optimization heuristics used by this frontend-only simulator."
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Methodology" },
        ]}
        badge={<Badge variant="warning">Illustrative Mock Rates</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Mock Model Pricing (USD per 1M Tokens)</CardTitle>
          <CardDescription>
            All rates below are representative mock values for frontend demonstration.
            No external APIs or billing endpoints are queried.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Model</th>
                  <th className="py-2.5 pr-4 font-medium">Provider</th>
                  <th className="py-2.5 pr-4 font-medium">Tier</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Input / 1M</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Output / 1M</th>
                  <th className="py-2.5 pr-4 font-medium">Caching</th>
                  <th className="py-2.5 font-medium">Batch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {MOCK_MODELS.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pr-4 font-medium text-[#111827]">{m.name}</td>
                    <td className="py-2.5 pr-4 text-[#64748B]">
                      {PROVIDERS[m.provider].name}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="default">{m.qualityTier}</Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[#111827]">
                      ${m.inputPricePer1M.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[#111827]">
                      ${m.outputPricePer1M.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-4 text-[#64748B]">
                      {m.supportsCaching
                        ? `${Math.round(m.cacheDiscountRatio * 100)}% off`
                        : "—"}
                    </td>
                    <td className="py-2.5 text-[#64748B]">
                      {m.supportsBatch
                        ? `${Math.round(m.batchDiscountRatio * 100)}% off`
                        : "—"}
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
