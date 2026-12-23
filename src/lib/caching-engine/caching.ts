import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import { calculateWorkloadCost } from "../cost-engine/base-cost.ts";
import type {
  CachingCalculationOptions,
  CachingOptimizationSummary,
  CachingWorkloadInput,
  WorkloadCachingResult,
} from "./types.ts";

const TOKENS_PER_MILLION = 1_000_000;
const MINUTES_PER_30_DAY_MONTH = 30 * 24 * 60; // 43,200 minutes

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

/**
 * Computes provider-specific prompt caching optimization for a single workload.
 * Pure & deterministic: prevents double counting so
 * nonCacheableInputTokens + cacheWriteTokens + cacheReadTokens === totalInputTokens.
 */
export function calculateWorkloadPromptCaching(
  workload: CachingWorkloadInput,
  options?: CachingCalculationOptions
): WorkloadCachingResult {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";
  const ttlMode = options?.ttlMode ?? "default";

  if (!isValidPercentage(workload.repeatedPrefixPct)) {
    return {
      workloadId: workload.id,
      workloadName: workload.name || workload.modelId,
      providerId: workload.provider,
      modelId: workload.modelId,
      displayName: workload.modelId,
      status: "invalid-workload",
      currency,
      repeatedPrefixPct: workload.repeatedPrefixPct,
      prefixTokensPerRequest: 0,
      minCacheableTokensRequired: null,
      ttlMinutesUsed: null,
      ttlLabel: "N/A",
      totalInputTokens: 0,
      nonCacheableInputTokens: 0,
      cacheableInputTokens: 0,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
      normalInputCost: 0,
      nonCacheableInputCost: 0,
      cacheWriteCost: 0,
      cacheWriteOverheadCost: 0,
      cacheReadCost: 0,
      optimizedInputCost: 0,
      projectedInputCostIfEnabled: 0,
      estimatedMonthlySavings: 0,
      inputSavingsPercentage: 0,
      totalWorkloadSavingsPercentage: 0,
      outputMonthlyCost: 0,
      normalTotalMonthlyCost: 0,
      optimizedTotalMonthlyCost: 0,
      assumptions: [],
      reason:
        "Repeated input prefix percentage must be a finite number between 0 and 100.",
      validationErrors: [
        {
          code: "INVALID_INPUT_TOKENS",
          field: "avgInputTokens",
          message:
            "repeatedPrefixPct must be a finite percentage between 0 and 100.",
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
      workloadId: workload.id,
      workloadName: workload.name || workload.modelId,
      providerId: workload.provider,
      modelId: workload.modelId,
      displayName: workload.modelId,
      status: "invalid-workload",
      currency,
      repeatedPrefixPct: workload.repeatedPrefixPct,
      prefixTokensPerRequest: 0,
      minCacheableTokensRequired: null,
      ttlMinutesUsed: null,
      ttlLabel: "N/A",
      totalInputTokens: 0,
      nonCacheableInputTokens: 0,
      cacheableInputTokens: 0,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
      normalInputCost: 0,
      nonCacheableInputCost: 0,
      cacheWriteCost: 0,
      cacheWriteOverheadCost: 0,
      cacheReadCost: 0,
      optimizedInputCost: 0,
      projectedInputCostIfEnabled: 0,
      estimatedMonthlySavings: 0,
      inputSavingsPercentage: 0,
      totalWorkloadSavingsPercentage: 0,
      outputMonthlyCost: 0,
      normalTotalMonthlyCost: 0,
      optimizedTotalMonthlyCost: 0,
      assumptions: [],
      reason: baseCalc.errors.map((e) => e.message).join(" "),
      validationErrors: baseCalc.errors,
    };
  }

  const base = baseCalc.result;
  const model = catalog.find(
    (m) => m.modelId === base.modelId && m.providerId === base.provider
  )!;
  const inputPricePer1M = model.inputPricePer1M!;
  const totalInputTokens = base.totalInputTokens;
  const normalInputCost = base.inputMonthlyCost;
  const outputMonthlyCost = base.outputMonthlyCost;
  const normalTotalMonthlyCost = base.totalMonthlyCost;

  const repeatedRatio = workload.repeatedPrefixPct / 100;
  const prefixTokensPerRequest = normalizePrecision(
    workload.avgInputTokens * repeatedRatio
  );

  const buildNoSavingsResult = (
    status: WorkloadCachingResult["status"],
    reason: string,
    assumptions: string[],
    extra?: {
      minCacheableTokensRequired?: number | null;
      ttlMinutesUsed?: number | null;
      ttlLabel?: string;
      cacheableInputTokens?: number;
      nonCacheableInputTokens?: number;
      cacheWriteTokens?: number;
      cacheReadTokens?: number;
      nonCacheableInputCost?: number;
      cacheWriteCost?: number;
      cacheWriteOverheadCost?: number;
      cacheReadCost?: number;
      projectedInputCostIfEnabled?: number;
    }
  ): WorkloadCachingResult => ({
    workloadId: base.workloadId,
    workloadName: base.workloadName,
    providerId: base.provider,
    modelId: base.modelId,
    displayName: base.modelName,
    status,
    currency,
    repeatedPrefixPct: workload.repeatedPrefixPct,
    prefixTokensPerRequest,
    minCacheableTokensRequired: extra?.minCacheableTokensRequired ?? null,
    ttlMinutesUsed: extra?.ttlMinutesUsed ?? null,
    ttlLabel: extra?.ttlLabel ?? "Not applied",
    totalInputTokens,
    nonCacheableInputTokens:
      extra?.nonCacheableInputTokens ?? totalInputTokens,
    cacheableInputTokens: extra?.cacheableInputTokens ?? 0,
    cacheWriteTokens: extra?.cacheWriteTokens ?? 0,
    cacheReadTokens: extra?.cacheReadTokens ?? 0,
    normalInputCost,
    nonCacheableInputCost: extra?.nonCacheableInputCost ?? normalInputCost,
    cacheWriteCost: extra?.cacheWriteCost ?? 0,
    cacheWriteOverheadCost: extra?.cacheWriteOverheadCost ?? 0,
    cacheReadCost: extra?.cacheReadCost ?? 0,
    optimizedInputCost: normalInputCost,
    projectedInputCostIfEnabled:
      extra?.projectedInputCostIfEnabled ?? normalInputCost,
    estimatedMonthlySavings: 0,
    inputSavingsPercentage: 0,
    totalWorkloadSavingsPercentage: 0,
    outputMonthlyCost,
    normalTotalMonthlyCost,
    optimizedTotalMonthlyCost: normalTotalMonthlyCost,
    assumptions,
    reason,
    validationErrors: [],
  });

  if (
    workload.repeatedPrefixPct === 0 ||
    workload.monthlyRequests === 0 ||
    workload.avgInputTokens === 0
  ) {
    return buildNoSavingsResult(
      "zero-repeated-tokens",
      "No repeated input prefix tokens configured (0% repeated prefix or zero request/token volume).",
      ["Output token billing is unaffected by prompt caching."]
    );
  }

  const caching = model.promptCaching;
  if (!caching.supported) {
    return buildNoSavingsResult(
      "unsupported",
      `${model.displayName} does not support prompt caching (${caching.summary}).`,
      ["No caching discount applied to unsupported models."]
    );
  }

  if (!caching.verified || caching.cachedInputPricePer1M === null) {
    return buildNoSavingsResult(
      "unverified-cache-pricing",
      `Prompt caching rate for ${model.displayName} is unverified (${caching.summary}). Caching savings are excluded.`,
      ["Unverified cache rates are never silently estimated."]
    );
  }

  if (
    caching.minCacheableTokens !== null &&
    prefixTokensPerRequest < caching.minCacheableTokens
  ) {
    return buildNoSavingsResult(
      "below-min-tokens",
      `Repeated prefix (${Math.round(prefixTokensPerRequest).toLocaleString()} tokens/req) is below ${model.displayName}'s minimum cacheable threshold of ${caching.minCacheableTokens.toLocaleString()} tokens.`,
      [
        `Provider minimum cacheable prefix: ${caching.minCacheableTokens.toLocaleString()} tokens.`,
        "Prefixes below the provider threshold are billed at standard uncached input rates.",
      ],
      {
        minCacheableTokensRequired: caching.minCacheableTokens,
        ttlMinutesUsed: caching.defaultTtlMinutes,
        ttlLabel: caching.defaultTtlLabel,
      }
    );
  }

  // Determine TTL & write multiplier based on provider metadata
  const useExtended =
    ttlMode === "extended" &&
    caching.extendedTtlMinutes !== undefined &&
    caching.extendedTtlMinutes !== null &&
    caching.extendedCacheWriteMultiplier !== undefined;

  const ttlMinutesUsed = useExtended
    ? caching.extendedTtlMinutes!
    : caching.defaultTtlMinutes;
  const ttlLabel = useExtended
    ? caching.extendedTtlLabel ?? `${caching.extendedTtlMinutes}m extended`
    : caching.defaultTtlLabel;
  const writeMultiplier = useExtended
    ? caching.extendedCacheWriteMultiplier!
    : caching.cacheWriteMultiplier;

  // Partition total input tokens cleanly:
  // nonCacheableInputTokens + cacheWriteTokens + cacheReadTokens === totalInputTokens
  const cacheableInputTokens = normalizePrecision(
    totalInputTokens * repeatedRatio
  );
  const nonCacheableInputTokens = normalizePrecision(
    totalInputTokens - cacheableInputTokens
  );

  let estimatedWriteRequests: number;
  const assumptions: string[] = [
    "Repeated prefix tokens are placed deterministically at token index 0 (start of prompt).",
    "Output tokens are billed at standard rates and excluded from caching savings.",
  ];

  if (caching.minCacheableTokens !== null) {
    assumptions.push(
      `Prefix length (${Math.round(prefixTokensPerRequest).toLocaleString()} tokens/req) meets the ${caching.minCacheableTokens.toLocaleString()}-token minimum.`
    );
  } else {
    assumptions.push(
      "Provider does not publish a numeric minimum token floor in the catalog rate card; prefix eligibility assumed."
    );
  }

  if (options?.cacheWriteFractionOverride !== undefined) {
    const clamped = Math.min(
      Math.max(options.cacheWriteFractionOverride, 0),
      1
    );
    estimatedWriteRequests = workload.monthlyRequests * clamped;
    assumptions.push(
      `Explicit write fraction override (${(clamped * 100).toFixed(1)}%) applied.`
    );
  } else if (ttlMinutesUsed !== null) {
    const ttlWindowsInMonth = Math.ceil(
      MINUTES_PER_30_DAY_MONTH / ttlMinutesUsed
    );
    estimatedWriteRequests = Math.min(
      workload.monthlyRequests,
      ttlWindowsInMonth
    );
    assumptions.push(
      `Assumes uniform 30-day traffic across ${ttlWindowsInMonth.toLocaleString()} TTL windows (${ttlLabel}), causing ${estimatedWriteRequests.toLocaleString()} cache write(s) and ${normalizePrecision(workload.monthlyRequests - estimatedWriteRequests).toLocaleString()} cache read(s).`
    );
  } else {
    // Provider-managed automatic cache without published numeric TTL: conservative 1% miss/write rate
    estimatedWriteRequests = Math.min(
      workload.monthlyRequests,
      Math.max(1, Math.ceil(workload.monthlyRequests * 0.01))
    );
    assumptions.push(
      `Provider manages TTL internally (${ttlLabel}); conservatively models ${estimatedWriteRequests.toLocaleString()} cold cache write(s) (~1% of requests).`
    );
  }

  const cacheWriteTokens = normalizePrecision(
    Math.min(cacheableInputTokens, estimatedWriteRequests * prefixTokensPerRequest)
  );
  const cacheReadTokens = normalizePrecision(
    Math.max(cacheableInputTokens - cacheWriteTokens, 0)
  );

  const nonCacheableInputCost = normalizePrecision(
    (nonCacheableInputTokens / TOKENS_PER_MILLION) * inputPricePer1M
  );
  const cacheWriteRatePer1M = inputPricePer1M * writeMultiplier;
  const cacheWriteCost = normalizePrecision(
    (cacheWriteTokens / TOKENS_PER_MILLION) * cacheWriteRatePer1M
  );
  const cacheWriteOverheadCost = normalizePrecision(
    (cacheWriteTokens / TOKENS_PER_MILLION) *
      (cacheWriteRatePer1M - inputPricePer1M)
  );
  const cacheReadCost = normalizePrecision(
    (cacheReadTokens / TOKENS_PER_MILLION) * caching.cachedInputPricePer1M
  );

  assumptions.push(
    `Cache write rate: ${writeMultiplier}x standard input ($${cacheWriteRatePer1M.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}/1M); cache read rate: $${caching.cachedInputPricePer1M}/1M.`
  );

  const projectedInputCostIfEnabled = normalizePrecision(
    nonCacheableInputCost + cacheWriteCost + cacheReadCost
  );

  const rawSavings = normalizePrecision(
    normalInputCost - projectedInputCostIfEnabled
  );

  if (rawSavings <= 0) {
    return buildNoSavingsResult(
      "not-beneficial",
      `Cache write overhead (${writeMultiplier}x across ${estimatedWriteRequests.toLocaleString()} TTL refreshes) outweighs read discounts at this request volume.`,
      assumptions,
      {
        minCacheableTokensRequired: caching.minCacheableTokens,
        ttlMinutesUsed,
        ttlLabel,
        cacheableInputTokens,
        nonCacheableInputTokens,
        cacheWriteTokens,
        cacheReadTokens,
        nonCacheableInputCost,
        cacheWriteCost,
        cacheWriteOverheadCost,
        cacheReadCost,
        projectedInputCostIfEnabled,
      }
    );
  }

  const inputSavingsPercentage =
    normalInputCost > 0
      ? normalizePrecision((rawSavings / normalInputCost) * 100)
      : 0;
  const optimizedTotalMonthlyCost = normalizePrecision(
    projectedInputCostIfEnabled + outputMonthlyCost
  );
  const totalWorkloadSavingsPercentage =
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
    repeatedPrefixPct: workload.repeatedPrefixPct,
    prefixTokensPerRequest,
    minCacheableTokensRequired: caching.minCacheableTokens,
    ttlMinutesUsed,
    ttlLabel,
    totalInputTokens,
    nonCacheableInputTokens,
    cacheableInputTokens,
    cacheWriteTokens,
    cacheReadTokens,
    normalInputCost,
    nonCacheableInputCost,
    cacheWriteCost,
    cacheWriteOverheadCost,
    cacheReadCost,
    optimizedInputCost: projectedInputCostIfEnabled,
    projectedInputCostIfEnabled,
    estimatedMonthlySavings: rawSavings,
    inputSavingsPercentage,
    totalWorkloadSavingsPercentage,
    outputMonthlyCost,
    normalTotalMonthlyCost,
    optimizedTotalMonthlyCost,
    assumptions,
    reason: `${workload.repeatedPrefixPct}% repeated prefix (${Math.round(prefixTokensPerRequest).toLocaleString()} tok/req) qualifies for ${model.displayName} prompt caching (${ttlLabel}), saving ${inputSavingsPercentage.toFixed(1)}% of input spend.`,
    validationErrors: [],
  };
}

/**
 * Aggregates deterministic prompt caching optimization across all workloads.
 * Does NOT apply model downgrades, batch discounts, or smart routing.
 */
export function calculateTotalPromptCachingOptimization(
  workloads: readonly CachingWorkloadInput[],
  options?: CachingCalculationOptions
): CachingOptimizationSummary {
  const currency = options?.currency ?? "USD";
  const results = workloads.map((workload) =>
    calculateWorkloadPromptCaching(workload, options)
  );

  let validWorkloadCount = 0;
  let beneficialWorkloadCount = 0;
  let ineligibleOrNeutralCount = 0;
  let invalidWorkloadCount = 0;
  let totalNormalInputCost = 0;
  let totalOptimizedInputCost = 0;
  let totalNormalMonthlyCost = 0;
  let totalOptimizedMonthlyCost = 0;
  let totalCacheableTokens = 0;
  let totalCacheWriteTokens = 0;
  let totalCacheReadTokens = 0;

  for (const r of results) {
    if (r.status === "invalid-workload") {
      invalidWorkloadCount += 1;
      continue;
    }

    validWorkloadCount += 1;
    if (r.status === "beneficial") {
      beneficialWorkloadCount += 1;
    } else {
      ineligibleOrNeutralCount += 1;
    }

    totalNormalInputCost = normalizePrecision(
      totalNormalInputCost + r.normalInputCost
    );
    totalOptimizedInputCost = normalizePrecision(
      totalOptimizedInputCost + r.optimizedInputCost
    );
    totalNormalMonthlyCost = normalizePrecision(
      totalNormalMonthlyCost + r.normalTotalMonthlyCost
    );
    totalOptimizedMonthlyCost = normalizePrecision(
      totalOptimizedMonthlyCost + r.optimizedTotalMonthlyCost
    );
    totalCacheableTokens = normalizePrecision(
      totalCacheableTokens + r.cacheableInputTokens
    );
    totalCacheWriteTokens = normalizePrecision(
      totalCacheWriteTokens + r.cacheWriteTokens
    );
    totalCacheReadTokens = normalizePrecision(
      totalCacheReadTokens + r.cacheReadTokens
    );
  }

  const totalMonthlyCachingSavings = normalizePrecision(
    Math.max(totalNormalInputCost - totalOptimizedInputCost, 0)
  );
  const inputSavingsPercentage =
    totalNormalInputCost > 0
      ? normalizePrecision(
          (totalMonthlyCachingSavings / totalNormalInputCost) * 100
        )
      : 0;
  const overallSavingsPercentage =
    totalNormalMonthlyCost > 0
      ? normalizePrecision(
          (totalMonthlyCachingSavings / totalNormalMonthlyCost) * 100
        )
      : 0;

  return {
    totalWorkloadCount: workloads.length,
    validWorkloadCount,
    beneficialWorkloadCount,
    ineligibleOrNeutralCount,
    invalidWorkloadCount,
    currency,
    totalNormalInputCost,
    totalOptimizedInputCost,
    totalNormalMonthlyCost,
    totalOptimizedMonthlyCost,
    totalMonthlyCachingSavings,
    inputSavingsPercentage,
    overallSavingsPercentage,
    totalCacheableTokens,
    totalCacheWriteTokens,
    totalCacheReadTokens,
    results,
  };
}
