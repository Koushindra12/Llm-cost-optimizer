"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Layers,
  ShieldAlert,
} from "lucide-react";
import {
  VERIFIED_PROVIDER_LIST,
  VERIFIED_PROVIDERS,
  MODEL_CATEGORY_LABELS,
  formatTokenPricePer1M,
  getCatalogModelsByProvider,
} from "@/data/pricing/catalog";
import type { CatalogModelEntry } from "@/types/pricing";
import type { ProviderId } from "@/types/workload";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Select } from "@/components/ui/form-field";
import { formatNumber } from "@/lib/format";

interface ModelPricingSelectorProps {
  initialProvider?: ProviderId;
  initialModelId?: string;
  onSelectionChange?: (selection: {
    providerId: ProviderId;
    model: CatalogModelEntry | undefined;
  }) => void;
}

export function ModelPricingSelector({
  initialProvider = "openai",
  initialModelId,
  onSelectionChange,
}: ModelPricingSelectorProps) {
  const [providerId, setProviderId] = React.useState<ProviderId>(initialProvider);

  const providerModels = React.useMemo(
    () => getCatalogModelsByProvider(providerId),
    [providerId]
  );

  const [selectedModelId, setSelectedModelId] = React.useState<string>(() => {
    if (
      initialModelId &&
      providerModels.some((m) => m.modelId === initialModelId)
    ) {
      return initialModelId;
    }
    return providerModels[0]?.modelId ?? "";
  });

  const handleProviderChange = React.useCallback((nextProvider: ProviderId) => {
    setProviderId(nextProvider);
    const nextModels = getCatalogModelsByProvider(nextProvider);
    setSelectedModelId(nextModels[0]?.modelId ?? "");
  }, []);

  const selectedModel = React.useMemo(
    () =>
      providerModels.find((m) => m.modelId === selectedModelId) ??
      providerModels[0],
    [providerModels, selectedModelId]
  );

  const providerMeta = VERIFIED_PROVIDERS[providerId];

  React.useEffect(() => {
    onSelectionChange?.({ providerId, model: selectedModel });
  }, [providerId, selectedModel, onSelectionChange]);

  const isVerified = selectedModel?.pricingStatus === "verified";

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Provider & Model Selection</CardTitle>
              <CardDescription>
                Connected to the centralized verified pricing catalog across 6 providers.
              </CardDescription>
            </div>
            <Badge variant="accent">Catalog v1 · Checked 2026-12-21</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              id="catalog-provider-select"
              label="AI Provider"
              tooltip="Select one of the 6 supported providers to filter available models."
              description={providerMeta.notes}
            >
              <Select
                id="catalog-provider-select"
                value={providerId}
                onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
              >
                {VERIFIED_PROVIDER_LIST.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              id="catalog-model-select"
              label="Model"
              tooltip="Models are filtered by provider and labeled with their tier and pricing verification status."
              description={
                selectedModel
                  ? `Model ID: ${selectedModel.modelId}`
                  : "No models available for this provider."
              }
            >
              <Select
                id="catalog-model-select"
                value={selectedModel?.modelId ?? ""}
                onChange={(e) => setSelectedModelId(e.target.value)}
                disabled={providerModels.length === 0}
              >
                {providerModels.map((model) => {
                  const statusSuffix =
                    model.pricingStatus === "verified"
                      ? ""
                      : model.pricingStatus === "unverified"
                        ? " — Unverified Pricing"
                        : " — Unavailable";
                  return (
                    <option key={model.modelId} value={model.modelId}>
                      {model.displayName} ({MODEL_CATEGORY_LABELS[model.category]})
                      {statusSuffix}
                    </option>
                  );
                })}
              </Select>
            </FormField>
          </div>
        </CardContent>
      </Card>

      {selectedModel ? (
        <Card>
          <CardHeader className="border-b border-[#E5E7EB] pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">
                    {selectedModel.displayName}
                  </CardTitle>
                  <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] text-[#111827]">
                    {selectedModel.modelId}
                  </code>
                </div>
                <CardDescription>
                  {providerMeta.name} · {MODEL_CATEGORY_LABELS[selectedModel.category]} ·{" "}
                  Est. tier: {selectedModel.estimatedQualityTier} (illustrative grouping, not a benchmark)
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isVerified ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified Pricing ({selectedModel.priceVerificationDate})
                  </Badge>
                ) : selectedModel.pricingStatus === "unverified" ? (
                  <Badge variant="warning">
                    <AlertTriangle className="h-3 w-3" />
                    Unverified Pricing
                  </Badge>
                ) : (
                  <Badge variant="danger">
                    <ShieldAlert className="h-3 w-3" />
                    Pricing Unavailable
                  </Badge>
                )}

                <a
                  href={selectedModel.officialPricingSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                >
                  Official Source
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {!isVerified ? (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#111827]">
                    {selectedModel.pricingStatus === "unavailable"
                      ? "Model Pricing Unavailable"
                      : "Public Token Pricing Unverified"}
                  </p>
                  <p className="text-xs leading-relaxed text-[#64748B]">
                    {selectedModel.availabilityNote ??
                      "Official public token rates could not be verified for this model. Per catalog policy, placeholder prices are omitted and this entry will not be used in cost calculations."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Standard Input ({selectedModel.currency} / 1M tokens)
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[#111827]">
                    {formatTokenPricePer1M(selectedModel.inputPricePer1M)}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Standard Output ({selectedModel.currency} / 1M tokens)
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[#111827]">
                    {formatTokenPricePer1M(selectedModel.outputPricePer1M)}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Context Window
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[#111827]">
                    {selectedModel.contextWindowTokens
                      ? `${formatNumber(selectedModel.contextWindowTokens)} tok`
                      : "Not specified"}
                  </p>
                </div>
              </div>
            )}

            {(selectedModel.contextPricingNote || selectedModel.availabilityNote) && (
              <div className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs text-[#64748B]">
                {selectedModel.contextPricingNote ?? selectedModel.availabilityNote}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                    <Database className="h-3.5 w-3.5 text-[#0F766E]" />
                    Prompt Caching
                  </span>
                  {selectedModel.promptCaching.supported ? (
                    <Badge
                      variant={
                        selectedModel.promptCaching.verified ? "success" : "warning"
                      }
                    >
                      {selectedModel.promptCaching.verified
                        ? "Verified"
                        : "Rate Unverified"}
                    </Badge>
                  ) : (
                    <Badge variant="default">Not Supported</Badge>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#64748B]">
                  {selectedModel.promptCaching.summary}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                    <Layers className="h-3.5 w-3.5 text-[#0F766E]" />
                    Batch / Async Pricing
                  </span>
                  {selectedModel.batchPricing.supported ? (
                    <Badge
                      variant={
                        selectedModel.batchPricing.verified ? "success" : "warning"
                      }
                    >
                      {selectedModel.batchPricing.verified
                        ? `${selectedModel.batchPricing.discountPercentage ?? 0}% Off`
                        : "Rate Unverified"}
                    </Badge>
                  ) : (
                    <Badge variant="default">No Batch API</Badge>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#64748B]">
                  {selectedModel.batchPricing.summary}
                </p>
              </div>
            </div>

            {selectedModel.timeWindowPricing && (
              <div className="rounded-xl border border-[#CCFBF1] bg-[#F0FDFA]/60 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                  <Clock className="h-3.5 w-3.5" />
                  Peak / Off-Peak Time-Window Rates
                </div>
                <p className="text-xs text-[#111827]">
                  Peak ({selectedModel.timeWindowPricing.peakWindowUtc}):{" "}
                  <span className="font-medium tabular-nums">
                    {formatTokenPricePer1M(
                      selectedModel.timeWindowPricing.peakInputPricePer1M
                    )}{" "}
                    in /{" "}
                    {formatTokenPricePer1M(
                      selectedModel.timeWindowPricing.peakOutputPricePer1M
                    )}{" "}
                    out
                  </span>
                  {" · "}Off-Peak:{" "}
                  <span className="font-medium tabular-nums text-[#0F766E]">
                    {formatTokenPricePer1M(
                      selectedModel.timeWindowPricing.offPeakInputPricePer1M
                    )}{" "}
                    in /{" "}
                    {formatTokenPricePer1M(
                      selectedModel.timeWindowPricing.offPeakOutputPricePer1M
                    )}{" "}
                    out
                  </span>
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
