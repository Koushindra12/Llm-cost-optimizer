import type { CatalogModelEntry, EstimatedQualityTier } from "../../types/pricing";
import type { QualityRequirement } from "../../types/workload";
import type { QualityTierDifferenceLabel } from "./types.ts";

export const QUALITY_TIER_RANK: Record<EstimatedQualityTier, number> = {
  "Fast & Economical": 1,
  Balanced: 2,
  Frontier: 3,
};

export const REQUIRED_TIER_MIN_RANK: Record<QualityRequirement, number> = {
  standard: 1,
  high: 2,
  critical: 3,
};

export function canSatisfyQualityRequirement(
  modelTier: EstimatedQualityTier,
  requirement: QualityRequirement
): boolean {
  return QUALITY_TIER_RANK[modelTier] >= REQUIRED_TIER_MIN_RANK[requirement];
}

export function describeQualityDifference(
  currentTier: EstimatedQualityTier | null,
  candidateTier: EstimatedQualityTier
): QualityTierDifferenceLabel {
  if (!currentTier) return "Same tier";
  const delta = QUALITY_TIER_RANK[currentTier] - QUALITY_TIER_RANK[candidateTier];
  if (delta === 0) return "Same tier";
  if (delta === 1) return "1 tier lower";
  if (delta >= 2) return "2 tiers lower";
  return "Higher tier at lower cost";
}

export function buildTradeOffSummary(
  currentModel: CatalogModelEntry | undefined,
  candidateModel: CatalogModelEntry,
  qualityDifference: QualityTierDifferenceLabel,
  sameProvider: boolean
): string {
  const parts: string[] = [];

  if (qualityDifference === "Same tier") {
    parts.push(
      `Maintains the "${candidateModel.estimatedQualityTier}" estimated tier (illustrative grouping, not an independent benchmark).`
    );
  } else if (qualityDifference === "Higher tier at lower cost") {
    parts.push(
      `Steps up to "${candidateModel.estimatedQualityTier}" estimated tier while lowering cost.`
    );
  } else {
    parts.push(
      `Moves ${qualityDifference.toLowerCase()} to "${candidateModel.estimatedQualityTier}" estimated tier; validate output quality on representative prompts.`
    );
  }

  if (!sameProvider) {
    parts.push(
      "Cross-provider switch requires prompt/SDK adaptation and latency verification."
    );
  }

  if (
    currentModel?.contextWindowTokens &&
    candidateModel.contextWindowTokens &&
    candidateModel.contextWindowTokens < currentModel.contextWindowTokens
  ) {
    parts.push(
      `Smaller context window (${candidateModel.contextWindowTokens.toLocaleString()} vs ${currentModel.contextWindowTokens.toLocaleString()} tokens).`
    );
  }

  if (candidateModel.availabilityNote) {
    parts.push(candidateModel.availabilityNote);
  } else if (candidateModel.contextPricingNote) {
    parts.push(candidateModel.contextPricingNote);
  }

  return parts.join(" ");
}
