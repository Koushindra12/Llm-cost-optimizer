import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import { calculateWorkloadCost } from "../cost-engine/base-cost.ts";
import type { CatalogModelEntry } from "../../types/pricing";
import type {
  BatchCalculationOptions,
  BatchCostBreakdown,
  BatchEligibilityEvaluation,
  BatchOptimizationSummary,
  BatchTokenBreakdown,
  BatchWorkloadInput,
  WorkloadBatchResult,
} from "./types.ts";

const TOKENS_PER_MILLION = 1_000_000;

function normalizePrecision(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

function isValidPercentage(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

function isValidNonNegativeRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Evaluates whether a workload and its selected model support verified batch processing,
 * respecting provider-specific availability, verified batch rates, and processing constraints.
 */
export function evaluateBatchEligibility(
  workload: BatchWorkloadInput,
  options?: BatchCalculationOptions
): BatchEligibilityEvaluation {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";

  if (!isValidPercentage(workload.batchEligiblePct)) {
    return {
      eligible: false,
      status: "invalid-workload",
      reason:
        "Batch-eligible request percentage must be a finite number between 0 and 100.",
      model: null,
      baseCost: null,
      turnaroundWindow: null,
      constraints: [],
      validationErrors: [
        {
          code: "INVALID_MONTHLY_REQUESTS",
          field: "monthlyRequests",
          message:
            "batchEligiblePct must be a finite percentage between 0 and 100.",
        },
      ],
    };
  }

  const baseCalc = calculateWorkloadCost(
    {
      id: workload.id,
      name: workload.name,
      provider: workload.provider,
      modelId: workload.modelId,
      monthlyRequests: workload.monthlyRequests,
      avgInputTokens: workload.avgInputTokens,
      avgOutputTokens: workload.avgOutputTokens,
    },
    { catalog, currency }
  );

  if (!baseCalc.ok) {
    return {
      eligible: false,
      status: "invalid-workload",
      reason: baseCalc.errors.map((e) => e.message).join(" "),
      model: null,
      baseCost: null,
      turnaroundWindow: null,
      constraints: [],
      validationErrors: baseCalc.errors,
    };
  }

  const baseCost = baseCalc.result;
  const model = catalog.find(
    (entry) =>
      entry.modelId === baseCost.modelId &&
      entry.providerId === baseCost.provider
  )!;

  const batch = model.batchPricing;
  if (!batch.supported) {
    return {
      eligible: false,
      status: "unsupported",
      reason: `${model.displayName} does not support batch processing (${batch.summary}).`,
      model,
      baseCost,
      turnaroundWindow: null,
      constraints: [batch.summary],
      validationErrors: [],
    };
  }

  if (
    !batch.verified ||
    !isValidNonNegativeRate(batch.batchInputPricePer1M) ||
    !isValidNonNegativeRate(batch.batchOutputPricePer1M)
  ) {
    return {
      eligible: false,
      status: "unverified-batch-pricing",
      reason: `Verified batch pricing is unavailable for ${model.displayName} (${batch.summary}). No generic discount was assumed.`,
      model,
      baseCost,
      turnaroundWindow: batch.turnaroundWindow,
      constraints: [
        batch.summary,
        "Unverified batch rates are never substituted with a generic discount.",
      ],
      validationErrors: [],
    };
  }

  if (workload.batchEligiblePct === 0 || workload.monthlyRequests === 0) {
    return {
      eligible: false,
      status: "zero-batch-eligible",
      reason:
        "No batch-eligible requests configured (0% batch eligibility or 0 monthly requests).",
      model,
      baseCost,
      turnaroundWindow: batch.turnaroundWindow,
      constraints: [
        `Turnaround window: ${batch.turnaroundWindow}.`,
        "All requests remain on synchronous standard pricing.",
      ],
      validationErrors: [],
    };
  }

  const constraints: string[] = [
    `Asynchronous completion window: ${batch.turnaroundWindow}.`,
    `Verified batch rates: $${batch.batchInputPricePer1M}/1M input, $${batch.batchOutputPricePer1M}/1M output.`,
  ];

  if (batch.stackableWithCaching === false) {
    constraints.push(
      "Provider policy: Batch API pricing does not stack with prompt caching discounts."
    );
  } else if (batch.stackableWithCaching === true) {
    constraints.push(
      "Provider supports combining batch execution with cached context (modeled independently here to prevent double counting)."
    );
  }

  if (batch.requestRestrictions) {
    constraints.push(batch.requestRestrictions);
  }
  if (model.contextPricingNote) {
    constraints.push(model.contextPricingNote);
  }

  if (
    workload.taskType === "customer-support" ||
    workload.taskType === "rag-qa"
  ) {
    constraints.push(
      `Latency advisory: "${workload.taskType}" workloads are typically interactive; only offline/post-processing portions can tolerate ${batch.turnaroundWindow} batch turnaround.`
    );
  }

  return {
    eligible: true,
    status: "beneficial",
    reason: `${workload.batchEligiblePct}% of requests qualify for ${model.displayName} asynchronous batch execution (${batch.turnaroundWindow}).`,
    model,
    baseCost,
    turnaroundWindow: batch.turnaroundWindow,
    constraints,
    validationErrors: [],
  };
}

/**
 * Partitions monthly requests and token volumes cleanly into batch-eligible
 * and synchronous remainders so tokens are never double-counted.
 */
export function calculateBatchEligibleTokens(
  workload: Pick<
    BatchWorkloadInput,
    "monthlyRequests" | "avgInputTokens" | "avgOutputTokens" | "batchEligiblePct"
  >
): BatchTokenBreakdown {
  if (
    !isValidNonNegativeRate(workload.monthlyRequests) ||
    !isValidNonNegativeRate(workload.avgInputTokens) ||
    !isValidNonNegativeRate(workload.avgOutputTokens) ||
    !isValidPercentage(workload.batchEligiblePct)
  ) {
    throw new Error(
      "Invalid numeric inputs for batch token calculation: expected non-negative finite numbers and batchEligiblePct in [0, 100]."
    );
  }

  const batchRatio = workload.batchEligiblePct / 100;
  const eligibleBatchRequests = normalizePrecision(
    workload.monthlyRequests * batchRatio
  );
  const synchronousRequests = normalizePrecision(
    workload.monthlyRequests - eligibleBatchRequests
  );

  const totalInputTokens = normalizePrecision(
    workload.monthlyRequests * workload.avgInputTokens
  );
  const totalOutputTokens = normalizePrecision(
    workload.monthlyRequests * workload.avgOutputTokens
  );

  const batchInputTokens = normalizePrecision(
    eligibleBatchRequests * workload.avgInputTokens
  );
  const batchOutputTokens = normalizePrecision(
    eligibleBatchRequests * workload.avgOutputTokens
  );

  const syncInputTokens = normalizePrecision(
    totalInputTokens - batchInputTokens
  );
  const syncOutputTokens = normalizePrecision(
    totalOutputTokens - batchOutputTokens
  );

  return {
    monthlyRequests: workload.monthlyRequests,
    batchEligiblePct: workload.batchEligiblePct,
    eligibleBatchRequests,
    synchronousRequests,
    totalInputTokens,
    totalOutputTokens,
    batchInputTokens,
    batchOutputTokens,
    syncInputTokens,
    syncOutputTokens,
  };
}

/**
 * Calculates synchronous + batch monthly cost using exact verified catalog batch rates
 * (supports independent input and output batch rates; never assumes a generic 50% discount).
 */
export function calculateBatchCost(
  tokens: BatchTokenBreakdown,
  model: CatalogModelEntry
): BatchCostBreakdown {
  if (
    model.pricingStatus !== "verified" ||
    !isValidNonNegativeRate(model.inputPricePer1M) ||
    !isValidNonNegativeRate(model.outputPricePer1M)
  ) {
    throw new Error(
      `Cannot compute batch cost: standard base pricing for "${model.modelId}" is not verified.`
    );
  }

  if (
    !model.batchPricing.supported ||
    !model.batchPricing.verified ||
    !isValidNonNegativeRate(model.batchPricing.batchInputPricePer1M) ||
    !isValidNonNegativeRate(model.batchPricing.batchOutputPricePer1M)
  ) {
    throw new Error(
      `Cannot compute batch cost: verified batch pricing is unavailable for "${model.modelId}".`
    );
  }

  const batchInputPricePer1M = model.batchPricing.batchInputPricePer1M;
  const batchOutputPricePer1M = model.batchPricing.batchOutputPricePer1M;

  const batchInputCost = normalizePrecision(
    (tokens.batchInputTokens / TOKENS_PER_MILLION) * batchInputPricePer1M
  );
  const batchOutputCost = normalizePrecision(
    (tokens.batchOutputTokens / TOKENS_PER_MILLION) * batchOutputPricePer1M
  );
  const batchPortionCost = normalizePrecision(batchInputCost + batchOutputCost);

  const syncInputCost = normalizePrecision(
    (tokens.syncInputTokens / TOKENS_PER_MILLION) * model.inputPricePer1M
  );
  const syncOutputCost = normalizePrecision(
    (tokens.syncOutputTokens / TOKENS_PER_MILLION) * model.outputPricePer1M
  );
  const syncPortionCost = normalizePrecision(syncInputCost + syncOutputCost);

  const optimizedTotalMonthlyCost = normalizePrecision(
    syncPortionCost + batchPortionCost
  );

  return {
    currency: model.currency,
    batchInputPricePer1M,
    batchOutputPricePer1M,
    batchInputCost,
    batchOutputCost,
    batchPortionCost,
    syncInputCost,
    syncOutputCost,
    syncPortionCost,
    optimizedTotalMonthlyCost,
  };
}

/**
 * Computes full batch processing cost optimization and savings for a single workload.
 * Evaluates against the workload's current model independently to prevent double counting.
 */
export function calculateBatchSavings(
  workload: BatchWorkloadInput,
  options?: BatchCalculationOptions
): WorkloadBatchResult {
  const currency = options?.currency ?? "USD";
  const evaluation = evaluateBatchEligibility(workload, options);

  if (evaluation.status === "invalid-workload" || !evaluation.baseCost || !evaluation.model) {
    return {
      workloadId: workload.id,
      workloadName: workload.name || workload.modelId,
      providerId: workload.provider,
      modelId: workload.modelId,
      displayName: workload.modelId,
      status: "invalid-workload",
      currency,
      batchEligiblePct: workload.batchEligiblePct,
      eligibleBatchRequests: 0,
      synchronousRequests: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      batchInputTokens: 0,
      batchOutputTokens: 0,
      syncInputTokens: 0,
      syncOutputTokens: 0,
      normalTotalMonthlyCost: 0,
      syncPortionCost: 0,
      batchPortionCost: 0,
      optimizedTotalMonthlyCost: 0,
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      batchInputPricePer1M: null,
      batchOutputPricePer1M: null,
      turnaroundWindow: null,
      constraints: evaluation.constraints,
      reason: evaluation.reason,
      validationErrors: evaluation.validationErrors,
    };
  }

  const base = evaluation.baseCost;
  const model = evaluation.model;

  if (!evaluation.eligible) {
    return {
      workloadId: base.workloadId,
      workloadName: base.workloadName,
      providerId: base.provider,
      modelId: base.modelId,
      displayName: base.modelName,
      status: evaluation.status,
      currency,
      batchEligiblePct: workload.batchEligiblePct,
      eligibleBatchRequests: 0,
      synchronousRequests: base.monthlyRequests,
      totalInputTokens: base.totalInputTokens,
      totalOutputTokens: base.totalOutputTokens,
      batchInputTokens: 0,
      batchOutputTokens: 0,
      syncInputTokens: base.totalInputTokens,
      syncOutputTokens: base.totalOutputTokens,
      normalTotalMonthlyCost: base.totalMonthlyCost,
      syncPortionCost: base.totalMonthlyCost,
      batchPortionCost: 0,
      optimizedTotalMonthlyCost: base.totalMonthlyCost,
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      batchInputPricePer1M:
        model.batchPricing.supported ? model.batchPricing.batchInputPricePer1M : null,
      batchOutputPricePer1M:
        model.batchPricing.supported ? model.batchPricing.batchOutputPricePer1M : null,
      turnaroundWindow: evaluation.turnaroundWindow,
      constraints: evaluation.constraints,
      reason: evaluation.reason,
      validationErrors: [],
    };
  }

  const tokens = calculateBatchEligibleTokens(workload);
  const cost = calculateBatchCost(tokens, model);
  const normalTotalMonthlyCost = base.totalMonthlyCost;
  const rawSavings = normalizePrecision(
    normalTotalMonthlyCost - cost.optimizedTotalMonthlyCost
  );

  if (rawSavings <= 0) {
    return {
      workloadId: base.workloadId,
      workloadName: base.workloadName,
      providerId: base.provider,
      modelId: base.modelId,
      displayName: base.modelName,
      status: "not-beneficial",
      currency,
      batchEligiblePct: workload.batchEligiblePct,
      eligibleBatchRequests: tokens.eligibleBatchRequests,
      synchronousRequests: tokens.synchronousRequests,
      totalInputTokens: tokens.totalInputTokens,
      totalOutputTokens: tokens.totalOutputTokens,
      batchInputTokens: tokens.batchInputTokens,
      batchOutputTokens: tokens.batchOutputTokens,
      syncInputTokens: tokens.syncInputTokens,
      syncOutputTokens: tokens.syncOutputTokens,
      normalTotalMonthlyCost,
      syncPortionCost: normalTotalMonthlyCost,
      batchPortionCost: 0,
      optimizedTotalMonthlyCost: normalTotalMonthlyCost,
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      batchInputPricePer1M: cost.batchInputPricePer1M,
      batchOutputPricePer1M: cost.batchOutputPricePer1M,
      turnaroundWindow: evaluation.turnaroundWindow,
      constraints: evaluation.constraints,
      reason: `Batch rates ($${cost.batchInputPricePer1M}/1M in, $${cost.batchOutputPricePer1M}/1M out) do not reduce cost below standard rates.`,
      validationErrors: [],
    };
  }

  const savingsPercentage =
    normalTotalMonthlyCost > 0
      ? normalizePrecision((rawSavings / normalTotalMonthlyCost) * 100)
      : 0;

  return {
    workloadId: base.workloadId,
    workloadName: base.workloadName,
    providerId: base.provider,
    modelId: base.modelId,
    displayName: base.modelName,
    status: "beneficial",
    currency,
    batchEligiblePct: workload.batchEligiblePct,
    eligibleBatchRequests: tokens.eligibleBatchRequests,
    synchronousRequests: tokens.synchronousRequests,
    totalInputTokens: tokens.totalInputTokens,
    totalOutputTokens: tokens.totalOutputTokens,
    batchInputTokens: tokens.batchInputTokens,
    batchOutputTokens: tokens.batchOutputTokens,
    syncInputTokens: tokens.syncInputTokens,
    syncOutputTokens: tokens.syncOutputTokens,
    normalTotalMonthlyCost,
    syncPortionCost: cost.syncPortionCost,
    batchPortionCost: cost.batchPortionCost,
    optimizedTotalMonthlyCost: cost.optimizedTotalMonthlyCost,
    estimatedMonthlySavings: rawSavings,
    savingsPercentage,
    batchInputPricePer1M: cost.batchInputPricePer1M,
    batchOutputPricePer1M: cost.batchOutputPricePer1M,
    turnaroundWindow: evaluation.turnaroundWindow,
    constraints: evaluation.constraints,
    reason: `Routing ${workload.batchEligiblePct}% (${tokens.eligibleBatchRequests.toLocaleString()} req/mo) to ${model.displayName} Batch API saves ${savingsPercentage.toFixed(1)}% ($${rawSavings.toFixed(2)}/mo).`,
    validationErrors: [],
  };
}

/**
 * Aggregates deterministic batch processing optimization across all workloads.
 * Does NOT apply model downgrades, prompt caching, or smart routing.
 */
export function calculateTotalBatchOptimization(
  workloads: readonly BatchWorkloadInput[],
  options?: BatchCalculationOptions
): BatchOptimizationSummary {
  const currency = options?.currency ?? "USD";
  const results = workloads.map((workload) =>
    calculateBatchSavings(workload, options)
  );

  let validWorkloadCount = 0;
  let beneficialWorkloadCount = 0;
  let unsupportedOrZeroCount = 0;
  let invalidWorkloadCount = 0;
  let totalNormalMonthlyCost = 0;
  let totalOptimizedMonthlyCost = 0;
  let totalBatchEligibleRequests = 0;
  let totalBatchInputTokens = 0;
  let totalBatchOutputTokens = 0;

  for (const r of results) {
    if (r.status === "invalid-workload") {
      invalidWorkloadCount += 1;
      continue;
    }

    validWorkloadCount += 1;
    if (r.status === "beneficial") {
      beneficialWorkloadCount += 1;
    } else {
      unsupportedOrZeroCount += 1;
    }

    totalNormalMonthlyCost = normalizePrecision(
      totalNormalMonthlyCost + r.normalTotalMonthlyCost
    );
    totalOptimizedMonthlyCost = normalizePrecision(
      totalOptimizedMonthlyCost + r.optimizedTotalMonthlyCost
    );
    totalBatchEligibleRequests = normalizePrecision(
      totalBatchEligibleRequests + r.eligibleBatchRequests
    );
    totalBatchInputTokens = normalizePrecision(
      totalBatchInputTokens + r.batchInputTokens
    );
    totalBatchOutputTokens = normalizePrecision(
      totalBatchOutputTokens + r.batchOutputTokens
    );
  }

  const totalMonthlyBatchSavings = normalizePrecision(
    Math.max(totalNormalMonthlyCost - totalOptimizedMonthlyCost, 0)
  );
  const overallSavingsPercentage =
    totalNormalMonthlyCost > 0
      ? normalizePrecision(
          (totalMonthlyBatchSavings / totalNormalMonthlyCost) * 100
        )
      : 0;

  return {
    totalWorkloadCount: workloads.length,
    validWorkloadCount,
    beneficialWorkloadCount,
    unsupportedOrZeroCount,
    invalidWorkloadCount,
    currency,
    totalNormalMonthlyCost,
    totalOptimizedMonthlyCost,
    totalMonthlyBatchSavings,
    overallSavingsPercentage,
    totalBatchEligibleRequests,
    totalBatchInputTokens,
    totalBatchOutputTokens,
    results,
  };
}
