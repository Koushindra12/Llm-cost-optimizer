import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import { calculateWorkloadCost } from "../cost-engine/base-cost.ts";
import type { CatalogModelEntry, EstimatedQualityTier } from "../../types/pricing";
import { classifyWorkload } from "./classifier.ts";
import type {
  RoutingCandidateEvaluation,
  RoutingEngineOptions,
  RoutingOptimizationSummary,
  RoutingWorkloadInput,
  WorkloadRoutingClassification,
  WorkloadRoutingResult,
} from "./types.ts";

const DEFAULT_MAX_CANDIDATES = 3;

const TIER_RANK: Record<EstimatedQualityTier, number> = {
  "Fast & Economical": 1,
  Balanced: 2,
  Frontier: 3,
};

function normalizePrecision(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

function isVerifiedUsdModel(
  entry: CatalogModelEntry,
  expectedCurrency: "USD"
): boolean {
  return (
    entry.pricingStatus === "verified" &&
    entry.currency === expectedCurrency &&
    entry.inputPricePer1M !== null &&
    Number.isFinite(entry.inputPricePer1M) &&
    entry.inputPricePer1M >= 0 &&
    entry.outputPricePer1M !== null &&
    Number.isFinite(entry.outputPricePer1M) &&
    entry.outputPricePer1M >= 0 &&
    Boolean(entry.priceVerificationDate)
  );
}

function buildTradeOffExplanation(
  currentModel: CatalogModelEntry,
  candidateModel: CatalogModelEntry,
  classification: WorkloadRoutingClassification
): string {
  const notes: string[] = [];

  const tierDelta =
    TIER_RANK[currentModel.estimatedQualityTier] -
    TIER_RANK[candidateModel.estimatedQualityTier];

  if (tierDelta > 0) {
    notes.push(
      `Moves ${tierDelta} estimated tier(s) lower (${currentModel.estimatedQualityTier} -> ${candidateModel.estimatedQualityTier}); do not assume equivalent quality without running task-specific evals.`
    );
  } else if (tierDelta < 0) {
    notes.push(
      `Uses "${candidateModel.estimatedQualityTier}" estimated tier (higher tier than current "${currentModel.estimatedQualityTier}" grouping); no independent benchmark parity is claimed.`
    );
  } else {
    notes.push(
      `Remains in the "${candidateModel.estimatedQualityTier}" estimated tier (illustrative grouping only, not a verified benchmark comparison).`
    );
  }

  if (classification.routingMode === "tiered-split") {
    notes.push(
      `Adds lightweight router classification latency before model dispatch; ${classification.primaryFallbackSharePct}% of complex requests remain on ${currentModel.displayName}.`
    );
  }

  if (candidateModel.providerId !== currentModel.providerId) {
    notes.push(
      "Cross-provider routing requires provider SDK/auth support and prompt re-validation."
    );
  }

  if (candidateModel.availabilityNote) {
    notes.push(candidateModel.availabilityNote);
  }

  return notes.join(" ");
}

/**
 * Evaluates all verified catalog models eligible to serve as smart-routing
 * targets for a classified workload and returns strictly cost-saving candidates.
 */
export function evaluateRoutingCandidates(
  workload: RoutingWorkloadInput,
  classification: WorkloadRoutingClassification,
  options?: RoutingEngineOptions
): RoutingCandidateEvaluation[] {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";

  const currentCostCalc = calculateWorkloadCost(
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

  if (!currentCostCalc.ok) {
    return [];
  }

  const currentModel = catalog.find(
    (m) => m.modelId === workload.modelId && m.providerId === workload.provider
  );
  if (!currentModel) {
    return [];
  }

  const currentMonthlyCost = currentCostCalc.result.totalMonthlyCost;
  const totalTokensPerRequest =
    workload.avgInputTokens + workload.avgOutputTokens;
  const minRank = TIER_RANK[classification.minCandidateTier];
  const routineShare = classification.routedSharePct / 100;
  const primaryShare = classification.primaryFallbackSharePct / 100;

  const evaluations: RoutingCandidateEvaluation[] = [];

  for (const candidate of catalog) {
    if (!isVerifiedUsdModel(candidate, currency)) {
      continue;
    }

    const isSameModel =
      candidate.modelId === workload.modelId &&
      candidate.providerId === workload.provider;
    if (isSameModel) {
      continue;
    }

    if (options?.sameProviderOnly && candidate.providerId !== workload.provider) {
      continue;
    }

    if (TIER_RANK[candidate.estimatedQualityTier] < minRank) {
      continue;
    }

    if (
      candidate.contextWindowTokens !== null &&
      totalTokensPerRequest > candidate.contextWindowTokens
    ) {
      continue;
    }

    const candidateFullCalc = calculateWorkloadCost(
      {
        id: workload.id,
        name: workload.name,
        provider: candidate.providerId,
        modelId: candidate.modelId,
        monthlyRequests: workload.monthlyRequests,
        avgInputTokens: workload.avgInputTokens,
        avgOutputTokens: workload.avgOutputTokens,
      },
      { catalog, currency }
    );

    if (!candidateFullCalc.ok) {
      continue;
    }

    const candidateFullMonthlyCost = candidateFullCalc.result.totalMonthlyCost;
    const routedMonthlyCost = normalizePrecision(
      candidateFullMonthlyCost * routineShare + currentMonthlyCost * primaryShare
    );

    const monthlySavings = normalizePrecision(
      currentMonthlyCost - routedMonthlyCost
    );
    if (monthlySavings <= 0) {
      continue;
    }

    const savingsPercentage =
      currentMonthlyCost > 0
        ? normalizePrecision((monthlySavings / currentMonthlyCost) * 100)
        : 0;

    const reason =
      classification.routingMode === "direct-route"
        ? `For ${classification.routingCategory} (${workload.qualityRequirement} quality), routing 100% of calls to verified ${candidate.displayName} ($${candidate.inputPricePer1M}/1M in, $${candidate.outputPricePer1M}/1M out) reduces monthly spend by ${savingsPercentage.toFixed(1)}%.`
        : `For ${classification.routingCategory} (${workload.qualityRequirement} quality), routing ${classification.routedSharePct}% of routine calls to ${candidate.displayName} while retaining ${classification.primaryFallbackSharePct}% on ${currentModel.displayName} saves ${savingsPercentage.toFixed(1)}% ($${monthlySavings.toFixed(2)}/mo).`;

    evaluations.push({
      candidateModel: candidate,
      providerId: candidate.providerId,
      modelId: candidate.modelId,
      displayName: candidate.displayName,
      estimatedQualityTier: candidate.estimatedQualityTier,
      routingMode: classification.routingMode,
      routedSharePct: classification.routedSharePct,
      primaryFallbackSharePct: classification.primaryFallbackSharePct,
      candidateFullMonthlyCost,
      currentMonthlyCost,
      routedMonthlyCost,
      monthlySavings,
      savingsPercentage,
      currency,
      reason,
      qualityAndPerformanceTradeOffs: buildTradeOffExplanation(
        currentModel,
        candidate,
        classification
      ),
    });
  }

  return evaluations;
}

/**
 * Deterministically ranks routing candidates by highest monthly savings,
 * then higher estimated quality tier, then lower input price and modelId.
 */
export function rankRoutingCandidates(
  candidates: readonly RoutingCandidateEvaluation[],
  maxCandidates = DEFAULT_MAX_CANDIDATES
): RoutingCandidateEvaluation[] {
  return [...candidates]
    .sort((a, b) => {
      if (b.monthlySavings !== a.monthlySavings) {
        return b.monthlySavings - a.monthlySavings;
      }
      const tierDiff =
        TIER_RANK[b.estimatedQualityTier] - TIER_RANK[a.estimatedQualityTier];
      if (tierDiff !== 0) {
        return tierDiff;
      }
      const inputA = a.candidateModel.inputPricePer1M ?? Number.MAX_SAFE_INTEGER;
      const inputB = b.candidateModel.inputPricePer1M ?? Number.MAX_SAFE_INTEGER;
      if (inputA !== inputB) {
        return inputA - inputB;
      }
      return a.modelId.localeCompare(b.modelId);
    })
    .slice(0, Math.max(maxCandidates, 0));
}

/**
 * Computes rule-based smart model routing recommendation and savings
 * for a single workload, with safe fallback if no suitable candidate exists.
 */
export function calculateRoutingSavings(
  workload: RoutingWorkloadInput,
  options?: RoutingEngineOptions
): WorkloadRoutingResult {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";
  const maxCandidates = options?.maxCandidates ?? DEFAULT_MAX_CANDIDATES;
  const classification = classifyWorkload(workload);

  const currentCostCalc = calculateWorkloadCost(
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

  if (!currentCostCalc.ok) {
    return {
      workloadId: workload.id,
      workloadName: workload.name || workload.modelId,
      classification,
      qualityRequirement: workload.qualityRequirement,
      status: "invalid-workload",
      currentCost: null,
      currentModel: null,
      fallbackModel: null,
      recommendedCandidate: null,
      topCandidates: [],
      currentMonthlyCost: 0,
      routedMonthlyCost: 0,
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      currency,
      fallbackPlan:
        "No safe fallback available because current model pricing is missing or unverified.",
      message: currentCostCalc.errors.map((e) => e.message).join(" "),
      validationErrors: currentCostCalc.errors,
    };
  }

  const currentModel = catalog.find(
    (m) => m.modelId === workload.modelId && m.providerId === workload.provider
  )!;
  const currentMonthlyCost = currentCostCalc.result.totalMonthlyCost;

  const evaluated = evaluateRoutingCandidates(
    workload,
    classification,
    options
  );
  const topCandidates = rankRoutingCandidates(evaluated, maxCandidates);

  if (topCandidates.length === 0) {
    return {
      workloadId: currentCostCalc.result.workloadId,
      workloadName: currentCostCalc.result.workloadName,
      classification,
      qualityRequirement: workload.qualityRequirement,
      status: "no-suitable-candidate",
      currentCost: currentCostCalc.result,
      currentModel,
      fallbackModel: currentModel,
      recommendedCandidate: null,
      topCandidates: [],
      currentMonthlyCost,
      routedMonthlyCost: currentMonthlyCost,
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      currency,
      fallbackPlan: `Safe fallback active: keep 100% of requests on ${currentModel.displayName}.`,
      message: `No cheaper verified routing candidate meets "${classification.routingCategory}" (${workload.qualityRequirement} quality) constraints; retaining ${currentModel.displayName}.`,
      validationErrors: [],
    };
  }

  const best = topCandidates[0];
  const fallbackPlan =
    classification.routingMode === "tiered-split"
      ? `Route ${classification.routedSharePct}% routine queries to ${best.displayName}; escalate low-confidence or complex cases (${classification.primaryFallbackSharePct}% baseline) to ${currentModel.displayName}.`
      : `Use ${best.displayName} as primary target with ${currentModel.displayName} configured as automatic fallback on schema or confidence failures.`;

  return {
    workloadId: currentCostCalc.result.workloadId,
    workloadName: currentCostCalc.result.workloadName,
    classification,
    qualityRequirement: workload.qualityRequirement,
    status: "recommended",
    currentCost: currentCostCalc.result,
    currentModel,
    fallbackModel: currentModel,
    recommendedCandidate: best,
    topCandidates,
    currentMonthlyCost,
    routedMonthlyCost: best.routedMonthlyCost,
    estimatedMonthlySavings: best.monthlySavings,
    savingsPercentage: best.savingsPercentage,
    currency,
    fallbackPlan,
    message: best.reason,
    validationErrors: [],
  };
}

/**
 * Generates rule-based smart routing recommendations across all workloads.
 * Evaluated independently against base cost to prevent double counting with
 * model downgrades, prompt caching, and batch processing.
 */
export function generateRoutingRecommendations(
  workloads: readonly RoutingWorkloadInput[],
  options?: RoutingEngineOptions
): RoutingOptimizationSummary {
  const currency = options?.currency ?? "USD";
  const results = workloads.map((workload) =>
    calculateRoutingSavings(workload, options)
  );

  let validWorkloadCount = 0;
  let recommendedWorkloadCount = 0;
  let noSuitableCandidateCount = 0;
  let invalidWorkloadCount = 0;
  let totalCurrentMonthlyCost = 0;
  let totalRoutedMonthlyCost = 0;

  for (const r of results) {
    if (r.status === "invalid-workload") {
      invalidWorkloadCount += 1;
      continue;
    }

    validWorkloadCount += 1;
    if (r.status === "recommended") {
      recommendedWorkloadCount += 1;
    } else {
      noSuitableCandidateCount += 1;
    }

    totalCurrentMonthlyCost = normalizePrecision(
      totalCurrentMonthlyCost + r.currentMonthlyCost
    );
    totalRoutedMonthlyCost = normalizePrecision(
      totalRoutedMonthlyCost + r.routedMonthlyCost
    );
  }

  const totalMonthlyRoutingSavings = normalizePrecision(
    Math.max(totalCurrentMonthlyCost - totalRoutedMonthlyCost, 0)
  );
  const overallSavingsPercentage =
    totalCurrentMonthlyCost > 0
      ? normalizePrecision(
          (totalMonthlyRoutingSavings / totalCurrentMonthlyCost) * 100
        )
      : 0;

  return {
    totalWorkloadCount: workloads.length,
    validWorkloadCount,
    recommendedWorkloadCount,
    noSuitableCandidateCount,
    invalidWorkloadCount,
    currency,
    totalCurrentMonthlyCost,
    totalRoutedMonthlyCost,
    totalMonthlyRoutingSavings,
    overallSavingsPercentage,
    results,
  };
}
