import type {
  CostCalculationOptions,
  CostEngineWorkloadInput,
  TotalMonthlyCostResult,
  WorkloadCostCalculationResult,
  WorkloadCostResult,
  InvalidWorkloadCostEntry,
} from "./types.ts";
import { validateWorkload } from "./validation.ts";

const TOKENS_PER_MILLION = 1_000_000;

/**
 * Normalizes IEEE-754 floating-point noise beyond 12 decimal places
 * while preserving exact sub-cent precision.
 */
function normalizePrecision(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

/**
 * Calculates deterministic base monthly LLM cost for a single workload
 * using ONLY verified catalog pricing (no caching, batch, or routing discounts).
 */
export function calculateWorkloadCost(
  workload: CostEngineWorkloadInput,
  options?: CostCalculationOptions
): WorkloadCostCalculationResult {
  const validation = validateWorkload(workload, {
    catalog: options?.catalog,
    expectedCurrency: options?.currency ?? "USD",
  });

  if (!validation.valid) {
    return {
      ok: false,
      workloadId: workload.id,
      workloadName: workload.name ?? workload.modelId,
      result: null,
      errors: validation.errors,
    };
  }

  const { model, inputPricePer1M, outputPricePer1M, currency, priceVerificationDate } =
    validation.data;

  const totalInputTokens = normalizePrecision(
    workload.monthlyRequests * workload.avgInputTokens
  );
  const totalOutputTokens = normalizePrecision(
    workload.monthlyRequests * workload.avgOutputTokens
  );

  const inputMonthlyCost = normalizePrecision(
    (totalInputTokens / TOKENS_PER_MILLION) * inputPricePer1M
  );
  const outputMonthlyCost = normalizePrecision(
    (totalOutputTokens / TOKENS_PER_MILLION) * outputPricePer1M
  );
  const totalMonthlyCost = normalizePrecision(
    inputMonthlyCost + outputMonthlyCost
  );

  return {
    ok: true,
    result: {
      workloadId: workload.id,
      workloadName: workload.name ?? model.displayName,
      provider: workload.provider,
      modelId: model.modelId,
      modelName: model.displayName,
      monthlyRequests: workload.monthlyRequests,
      totalInputTokens,
      totalOutputTokens,
      inputMonthlyCost,
      outputMonthlyCost,
      totalMonthlyCost,
      currency,
      priceVerificationDate,
    },
    errors: [],
  };
}

/**
 * Aggregates deterministic base monthly costs across all valid workloads.
 * Invalid, missing, or unverified workloads are excluded from totals and
 * surfaced explicitly in `invalidWorkloads`.
 */
export function calculateTotalMonthlyCost(
  workloads: readonly CostEngineWorkloadInput[],
  options?: CostCalculationOptions
): TotalMonthlyCostResult {
  const currency = options?.currency ?? "USD";
  const workloadResults: WorkloadCostResult[] = [];
  const invalidWorkloads: InvalidWorkloadCostEntry[] = [];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalInputCost = 0;
  let totalOutputCost = 0;
  let combinedMonthlyCost = 0;

  for (const workload of workloads) {
    const calc = calculateWorkloadCost(workload, options);
    if (!calc.ok) {
      invalidWorkloads.push({
        workloadId: calc.workloadId,
        workloadName: calc.workloadName,
        modelId: workload.modelId,
        provider: workload.provider,
        errors: calc.errors,
      });
      continue;
    }

    const r = calc.result;
    workloadResults.push(r);
    totalInputTokens = normalizePrecision(totalInputTokens + r.totalInputTokens);
    totalOutputTokens = normalizePrecision(
      totalOutputTokens + r.totalOutputTokens
    );
    totalInputCost = normalizePrecision(totalInputCost + r.inputMonthlyCost);
    totalOutputCost = normalizePrecision(totalOutputCost + r.outputMonthlyCost);
    combinedMonthlyCost = normalizePrecision(
      combinedMonthlyCost + r.totalMonthlyCost
    );
  }

  return {
    totalWorkloadCount: workloadResults.length,
    requestedWorkloadCount: workloads.length,
    totalInputTokens,
    totalOutputTokens,
    totalInputCost,
    totalOutputCost,
    combinedMonthlyCost,
    currency,
    workloadResults,
    invalidWorkloads,
    hasErrors: invalidWorkloads.length > 0,
  };
}

/**
 * Formats a numeric USD cost deterministically.
 * Returns "Invalid cost" for NaN or non-finite values.
 */
export function formatCost(
  amount: number,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  }
): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return "Invalid cost";
  }

  const minDigits = options?.minimumFractionDigits ?? 2;
  const maxDigits = options?.maximumFractionDigits ?? 2;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(amount);
}
