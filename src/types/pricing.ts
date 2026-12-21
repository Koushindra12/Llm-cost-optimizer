import type { ProviderId, QualityRequirement, TaskType } from "./workload";

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  shortName: string;
  badgeColor: string;
}

export type QualityTierLabel = "Frontier" | "Balanced" | "Fast & Economical";

export interface ModelSpec {
  id: string;
  name: string;
  provider: ProviderId;
  /** Illustrative mock USD per 1M input tokens */
  inputPricePer1M: number;
  /** Illustrative mock USD per 1M output tokens */
  outputPricePer1M: number;
  /** Quality score (1-100) used for mock recommendation heuristics */
  qualityScore: number;
  qualityTier: QualityTierLabel;
  /** Supports prompt caching discount (illustrative) */
  supportsCaching: boolean;
  /** Discount ratio on cached input tokens (e.g., 0.5 = 50% off) */
  cacheDiscountRatio: number;
  /** Supports async batch API discount (illustrative) */
  supportsBatch: boolean;
  /** Discount ratio on batch-eligible requests (e.g., 0.5 = 50% off) */
  batchDiscountRatio: number;
  /** Best suited task types */
  strengths: TaskType[];
  /** Minimum quality requirement this model comfortably satisfies */
  maxRecommendedRequirement: QualityRequirement;
  contextWindowLabel: string;
  latencyTier: "Ultra-Low" | "Low" | "Moderate";
  tradeOffSummary: string;
}
