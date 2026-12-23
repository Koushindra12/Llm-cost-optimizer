import type { CatalogModelEntry, CurrencyCode } from "../../types/pricing";
import type { ProviderId, TaskType, WorkloadItem } from "../../types/workload";
import type { CostValidationError, WorkloadCostResult } from "../cost-engine/types";

export type BatchWorkloadInput = Pick<
  WorkloadItem,
  | "id"
  | "name"
  | "provider"
  | "modelId"
  | "monthlyRequests"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "batchEligiblePct"
> & {
  taskType?: TaskType;
};

export interface BatchCalculationOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
}

export type WorkloadBatchStatus =
  | "beneficial"
  | "not-beneficial"
  | "unsupported"
  | "unverified-batch-pricing"
  | "zero-batch-eligible"
  | "invalid-workload";

export interface BatchTokenBreakdown {
  monthlyRequests: number;
  batchEligiblePct: number;
  eligibleBatchRequests: number;
  synchronousRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  batchInputTokens: number;
  batchOutputTokens: number;
  syncInputTokens: number;
  syncOutputTokens: number;
}

export interface BatchCostBreakdown {
  currency: CurrencyCode;
  batchInputPricePer1M: number;
  batchOutputPricePer1M: number;
  batchInputCost: number;
  batchOutputCost: number;
  batchPortionCost: number;
  syncInputCost: number;
  syncOutputCost: number;
  syncPortionCost: number;
  optimizedTotalMonthlyCost: number;
}

export interface BatchEligibilityEvaluation {
  eligible: boolean;
  status: WorkloadBatchStatus;
  reason: string;
  model: CatalogModelEntry | null;
  baseCost: WorkloadCostResult | null;
  turnaroundWindow: string | null;
  constraints: string[];
  validationErrors: CostValidationError[];
}

export interface WorkloadBatchResult {
  workloadId: string;
  workloadName: string;
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  status: WorkloadBatchStatus;
  currency: CurrencyCode;
  batchEligiblePct: number;
  eligibleBatchRequests: number;
  synchronousRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  batchInputTokens: number;
  batchOutputTokens: number;
  syncInputTokens: number;
  syncOutputTokens: number;
  normalTotalMonthlyCost: number;
  syncPortionCost: number;
  batchPortionCost: number;
  optimizedTotalMonthlyCost: number;
  estimatedMonthlySavings: number;
  savingsPercentage: number;
  batchInputPricePer1M: number | null;
  batchOutputPricePer1M: number | null;
  turnaroundWindow: string | null;
  constraints: string[];
  reason: string;
  validationErrors: CostValidationError[];
}

export interface BatchOptimizationSummary {
  totalWorkloadCount: number;
  validWorkloadCount: number;
  beneficialWorkloadCount: number;
  unsupportedOrZeroCount: number;
  invalidWorkloadCount: number;
  currency: CurrencyCode;
  totalNormalMonthlyCost: number;
  totalOptimizedMonthlyCost: number;
  totalMonthlyBatchSavings: number;
  overallSavingsPercentage: number;
  totalBatchEligibleRequests: number;
  totalBatchInputTokens: number;
  totalBatchOutputTokens: number;
  results: WorkloadBatchResult[];
}
