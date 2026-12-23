import type { ProviderId, QualityRequirement, TaskType } from "./workload";

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  shortName: string;
  badgeColor: string;
  officialPricingUrl: string;
  officialModelsUrl: string;
  notes: string;
}

export type QualityTierLabel = "Frontier" | "Balanced" | "Fast & Economical";

/**
 * Legacy Stage 1 mock model specification kept for existing demo cost-analysis stubs.
 * Do not confuse with verified catalog entries in `CatalogModelEntry`.
 */
export interface ModelSpec {
  id: string;
  name: string;
  provider: ProviderId;
  inputPricePer1M: number;
  outputPricePer1M: number;
  qualityScore: number;
  qualityTier: QualityTierLabel;
  supportsCaching: boolean;
  cacheDiscountRatio: number;
  supportsBatch: boolean;
  batchDiscountRatio: number;
  strengths: TaskType[];
  maxRecommendedRequirement: QualityRequirement;
  contextWindowLabel: string;
  latencyTier: "Ultra-Low" | "Low" | "Moderate";
  tradeOffSummary: string;
}

export type ModelCategory = "flagship" | "mid-tier" | "smallest";

export type PricingStatus = "verified" | "unverified" | "unavailable";

export type CurrencyCode = "USD";

/**
 * Rough capability tier for UI grouping only.
 * Explicitly NOT an independently verified benchmark score.
 */
export type EstimatedQualityTier = "Frontier" | "Balanced" | "Fast & Economical";

export type PromptCachingMetadata =
  | {
      supported: false;
      verified: boolean;
      summary: string;
    }
  | {
      supported: true;
      verified: boolean;
      mechanism:
        | "automatic-prefix"
        | "ttl-write-and-read"
        | "implicit-and-explicit"
        | "cache-hit-miss";
      cachedInputPricePer1M: number | null;
      /** Minimum repeated prefix tokens required for caching to engage (null if undocumented) */
      minCacheableTokens: number | null;
      /** Default cache lifetime in minutes (null if best-effort / undocumented) */
      defaultTtlMinutes: number | null;
      defaultTtlLabel: string;
      /** Multiplier on standard input price when writing/creating cache (1.0 = standard rate) */
      cacheWriteMultiplier: number;
      /** Optional extended TTL window in minutes (e.g. Anthropic 1h = 60, OpenAI 12h = 720) */
      extendedTtlMinutes?: number | null;
      extendedTtlLabel?: string;
      extendedCacheWriteMultiplier?: number;
      cacheWrite5mMultiplier?: number;
      cacheWrite1hMultiplier?: number;
      cacheReadMultiplier?: number;
      offPeakCachedInputPricePer1M?: number;
      peakCachedInputPricePer1M?: number;
      summary: string;
    };

export type BatchPricingMetadata =
  | {
      supported: false;
      verified: boolean;
      summary: string;
    }
  | {
      supported: true;
      verified: boolean;
      discountPercentage: number | null;
      batchInputPricePer1M: number | null;
      batchOutputPricePer1M: number | null;
      turnaroundWindow: string;
      stackableWithCaching: boolean | null;
      requestRestrictions?: string;
      summary: string;
    };

export type CommittedCapacityMetadata =
  | {
      supported: false;
      verified: boolean;
      summary: string;
    }
  | {
      supported: true;
      verified: boolean;
      programName: string;
      mechanism:
        | "reserved-capacity-contract"
        | "provisioned-throughput-gsus"
        | "hyperscaler-or-enterprise-pt"
        | "enterprise-volume-contract"
        | "provisioned-lpu-bundles";
      /** Published fixed % discount off PAYG rates, or null if contract-negotiated */
      verifiedDiscountPercentage: number | null;
      supportsHypotheticalScenario: boolean;
      minCommitmentTermMonths: number;
      minMonthlyBaselineSpendUsd: number;
      channelRequirement: string;
      unusedCapacityRisk: string;
      officialSourceUrl: string;
      summary: string;
    };

export interface TimeWindowPricingMetadata {
  peakWindowUtc: string;
  offPeakNote: string;
  offPeakInputPricePer1M: number;
  offPeakOutputPricePer1M: number;
  peakInputPricePer1M: number;
  peakOutputPricePer1M: number;
}

export interface CatalogModelEntry {
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  category: ModelCategory;
  /**
   * Standard input USD price per 1,000,000 tokens.
   * Strictly `null` when pricingStatus is "unverified" or "unavailable".
   */
  inputPricePer1M: number | null;
  /**
   * Standard output USD price per 1,000,000 tokens.
   * Strictly `null` when pricingStatus is "unverified" or "unavailable".
   */
  outputPricePer1M: number | null;
  /** Illustrative capability grouping only — NOT a verified benchmark. */
  estimatedQualityTier: EstimatedQualityTier;
  currency: CurrencyCode;
  officialPricingSourceUrl: string;
  /** ISO date string (YYYY-MM-DD) when official pricing was verified, or null if unverified */
  priceVerificationDate: string | null;
  pricingStatus: PricingStatus;
  contextWindowTokens: number | null;
  contextPricingNote?: string;
  availabilityNote?: string;
  promptCaching: PromptCachingMetadata;
  batchPricing: BatchPricingMetadata;
  committedCapacity?: CommittedCapacityMetadata;
  timeWindowPricing?: TimeWindowPricingMetadata;
}
