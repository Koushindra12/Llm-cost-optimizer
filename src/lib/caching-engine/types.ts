import type { CatalogModelEntry, CurrencyCode } from "../../types/pricing";
import type { ProviderId, WorkloadItem } from "../../types/workload";
import type { CostValidationError } from "../cost-engine/types";

export type CachingWorkloadInput = Pick<
  WorkloadItem,
  | "id"
  | "name"
  | "provider"
  | "modelId"
  | "monthlyRequests"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "repeatedPrefixPct"
>;

export type CachingTtlMode = "default" | "extended";

export interface CachingCalculationOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
  ttlMode?: CachingTtlMode;
  /** Optional deterministic override (0 to 1) for fraction of cacheable requests that incur cache writes */
  cacheWriteFractionOverride?: number;
}

export type WorkloadCachingStatus =
  | "beneficial"
  | "not-beneficial"
  | "below-min-tokens"
  | "unsupported"
  | "unverified-cache-pricing"
  | "zero-repeated-tokens"
  | "invalid-workload";

export interface WorkloadCachingResult {
  workloadId: string;
  workloadName: string;
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  status: WorkloadCachingStatus;
  currency: CurrencyCode;
  repeatedPrefixPct: number;
  prefixTokensPerRequest: number;
  minCacheableTokensRequired: number | null;
  ttlMinutesUsed: number | null;
  ttlLabel: string;
  totalInputTokens: number;
  nonCacheableInputTokens: number;
  cacheableInputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  normalInputCost: number;
  nonCacheableInputCost: number;
  cacheWriteCost: number;
  cacheWriteOverheadCost: number;
  cacheReadCost: number;
  optimizedInputCost: number;
  /** Raw cost if caching were forced on even when write overhead exceeds read savings */
  projectedInputCostIfEnabled: number;
  estimatedMonthlySavings: number;
  inputSavingsPercentage: number;
  totalWorkloadSavingsPercentage: number;
  outputMonthlyCost: number;
  normalTotalMonthlyCost: number;
  optimizedTotalMonthlyCost: number;
  assumptions: string[];
  reason: string;
  validationErrors: CostValidationError[];
}

export interface CachingOptimizationSummary {
  totalWorkloadCount: number;
  validWorkloadCount: number;
  beneficialWorkloadCount: number;
  ineligibleOrNeutralCount: number;
  invalidWorkloadCount: number;
  currency: CurrencyCode;
  totalNormalInputCost: number;
  totalOptimizedInputCost: number;
  totalNormalMonthlyCost: number;
  totalOptimizedMonthlyCost: number;
  totalMonthlyCachingSavings: number;
  inputSavingsPercentage: number;
  overallSavingsPercentage: number;
  totalCacheableTokens: number;
  totalCacheWriteTokens: number;
  totalCacheReadTokens: number;
  results: WorkloadCachingResult[];
}
