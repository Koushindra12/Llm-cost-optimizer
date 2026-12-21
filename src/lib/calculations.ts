import type { ModelSpec } from "@/types/pricing";
import type { QualityRequirement, WorkloadItem } from "@/types/workload";

const QUALITY_RANK: Record<QualityRequirement, number> = {
  standard: 1,
  high: 2,
  critical: 3,
};

/**
 * Computes monthly USD spend for a given workload on a given model (before optimizations).
 */
export function calculateBaseMonthlyCost(
  workload: WorkloadItem,
  model: ModelSpec
): number {
  const totalInputTokens = workload.monthlyRequests * workload.avgInputTokens;
  const totalOutputTokens = workload.monthlyRequests * workload.avgOutputTokens;

  const inputCost = (totalInputTokens / 1_000_000) * model.inputPricePer1M;
  const outputCost = (totalOutputTokens / 1_000_000) * model.outputPricePer1M;

  return inputCost + outputCost;
}

export function canModelSatisfyRequirement(
  model: ModelSpec,
  requirement: QualityRequirement
): boolean {
  return (
    QUALITY_RANK[model.maxRecommendedRequirement] >= QUALITY_RANK[requirement]
  );
}

/**
 * Computes monthly spend with prompt caching and batch discounts applied
 * (illustrative simulation).
 */
export function calculateEffectiveCostWithLevers(
  workload: WorkloadItem,
  model: ModelSpec,
  options: {
    applyCaching: boolean;
    applyBatch: boolean;
    smartRoutingBlendModel?: ModelSpec;
  }
): {
  finalCost: number;
  cachingSavings: number;
  batchSavings: number;
  routingSavings: number;
} {
  const totalInputTokens = workload.monthlyRequests * workload.avgInputTokens;
  const totalOutputTokens = workload.monthlyRequests * workload.avgOutputTokens;

  let inputCost = (totalInputTokens / 1_000_000) * model.inputPricePer1M;
  let outputCost = (totalOutputTokens / 1_000_000) * model.outputPricePer1M;
  const baseCost = inputCost + outputCost;

  // 1. Smart routing: route 45% of routine requests to a lower-cost fast model
  let routingSavings = 0;
  if (options.smartRoutingBlendModel && options.smartRoutingBlendModel.id !== model.id) {
    const routineShare = 0.45;
    const altCost = calculateBaseMonthlyCost(workload, options.smartRoutingBlendModel);
    const blended = baseCost * (1 - routineShare) + altCost * routineShare;
    if (blended < baseCost) {
      routingSavings = baseCost - blended;
      const ratio = blended / baseCost;
      inputCost *= ratio;
      outputCost *= ratio;
    }
  }

  // 2. Prompt caching discount on repeated input prefix
  let cachingSavings = 0;
  if (options.applyCaching && model.supportsCaching && workload.repeatedPrefixPct >= 20) {
    const cacheableShare = Math.min(workload.repeatedPrefixPct / 100, 0.85) * 0.85;
    cachingSavings = inputCost * cacheableShare * model.cacheDiscountRatio;
    inputCost -= cachingSavings;
  }

  // 3. Batch processing discount on async-eligible portion
  let batchSavings = 0;
  if (options.applyBatch && model.supportsBatch && workload.batchEligiblePct >= 20) {
    const batchShare = workload.batchEligiblePct / 100;
    const preBatchTotal = inputCost + outputCost;
    batchSavings = preBatchTotal * batchShare * model.batchDiscountRatio;
  }

  const finalCost = Math.max(inputCost + outputCost - batchSavings, 0);

  return {
    finalCost,
    cachingSavings,
    batchSavings,
    routingSavings,
  };
}
