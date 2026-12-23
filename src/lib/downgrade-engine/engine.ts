import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import { calculateWorkloadCost } from "../cost-engine/base-cost.ts";
import type { WorkloadCostResult } from "../cost-engine/types.ts";
import type { CatalogModelEntry } from "../../types/pricing";
import {
  QUALITY_TIER_RANK,
  buildTradeOffSummary,
  canSatisfyQualityRequirement,
  describeQualityDifference,
} from "./quality.ts";
import type {
  DowngradeAlternative,
  DowngradeEngineOptions,
  DowngradeRecommendationSummary,
  DowngradeWorkloadInput,
  WorkloadDowngradeRecommendation,
} from "./types.ts";

const DEFAULT_MAX_ALTERNATIVES = 3;

function normalizePrecision(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

function isEligibleVerifiedCatalogModel(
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

/**
 * Finds all verified, available catalog models that satisfy the workload's
 * quality requirement and exclude the workload's current model.
 */
export function findAlternativeModels(
  workload: DowngradeWorkloadInput,
  options?: DowngradeEngineOptions
): CatalogModelEntry[] {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";

  return catalog.filter((entry) => {
    if (!isEligibleVerifiedCatalogModel(entry, currency)) {
      return false;
    }

    const isCurrentModel =
      entry.modelId === workload.modelId &&
      entry.providerId === workload.provider;
    if (isCurrentModel) {
      return false;
    }

    if (options?.sameProviderOnly && entry.providerId !== workload.provider) {
      return false;
    }

    return canSatisfyQualityRequirement(
      entry.estimatedQualityTier,
      workload.qualityRequirement
    );
  });
}

/**
 * Calculates monthly savings and savings percentage for a single alternative model
 * using the deterministic base monthly cost engine.
 * Returns null if candidate pricing cannot be calculated or is not strictly cheaper.
 */
export function calculateModelSavings(
  workload: DowngradeWorkloadInput,
  currentCost: WorkloadCostResult,
  candidateModel: CatalogModelEntry,
  options?: DowngradeEngineOptions
): DowngradeAlternative | null {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";

  const candidateCostCalc = calculateWorkloadCost(
    {
      id: workload.id,
      name: workload.name,
      provider: candidateModel.providerId,
      modelId: candidateModel.modelId,
      monthlyRequests: workload.monthlyRequests,
      avgInputTokens: workload.avgInputTokens,
      avgOutputTokens: workload.avgOutputTokens,
    },
    { catalog, currency }
  );

  if (!candidateCostCalc.ok) {
    return null;
  }

  const alternativeMonthlyCost = candidateCostCalc.result.totalMonthlyCost;
  const monthlySavings = normalizePrecision(
    currentCost.totalMonthlyCost - alternativeMonthlyCost
  );

  if (monthlySavings <= 0) {
    return null;
  }

  const savingsPercentage =
    currentCost.totalMonthlyCost > 0
      ? normalizePrecision(
          (monthlySavings / currentCost.totalMonthlyCost) * 100
        )
      : 0;

  const currentCatalogModel = catalog.find(
    (entry) =>
      entry.modelId === workload.modelId &&
      entry.providerId === workload.provider
  );

  const qualityDifference = describeQualityDifference(
    currentCatalogModel?.estimatedQualityTier ?? null,
    candidateModel.estimatedQualityTier
  );

  const sameProvider = candidateModel.providerId === workload.provider;
  const qualityTradeOffs = buildTradeOffSummary(
    currentCatalogModel,
    candidateModel,
    qualityDifference,
    sameProvider
  );

  const reason = `Meets the "${workload.qualityRequirement}" quality requirement using verified ${candidateModel.displayName} rates ($${candidateModel.inputPricePer1M}/1M in, $${candidateModel.outputPricePer1M}/1M out), reducing base monthly spend by ${savingsPercentage.toFixed(1)}% ($${monthlySavings.toFixed(2)}/mo).`;

  return {
    candidateModel,
    providerId: candidateModel.providerId,
    modelId: candidateModel.modelId,
    displayName: candidateModel.displayName,
    estimatedQualityTier: candidateModel.estimatedQualityTier,
    currentMonthlyCost: currentCost.totalMonthlyCost,
    alternativeMonthlyCost,
    monthlySavings,
    savingsPercentage,
    currency,
    qualityDifference,
    qualityTradeOffs,
    reason,
  };
}

/**
 * Ranks cheaper eligible alternatives deterministically by highest monthly savings,
 * then higher estimated quality tier, then lower input price and modelId.
 */
export function rankModelAlternatives(
  alternatives: readonly DowngradeAlternative[],
  maxAlternatives = DEFAULT_MAX_ALTERNATIVES
): DowngradeAlternative[] {
  return [...alternatives]
    .sort((a, b) => {
      if (b.monthlySavings !== a.monthlySavings) {
        return b.monthlySavings - a.monthlySavings;
      }
      const tierDiff =
        QUALITY_TIER_RANK[b.estimatedQualityTier] -
        QUALITY_TIER_RANK[a.estimatedQualityTier];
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
    .slice(0, Math.max(maxAlternatives, 0));
}

export function recommendDowngradesForWorkload(
  workload: DowngradeWorkloadInput,
  options?: DowngradeEngineOptions
): WorkloadDowngradeRecommendation {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";
  const maxAlternatives = options?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;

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
      qualityRequirement: workload.qualityRequirement,
      status: "invalid-workload",
      currentCost: null,
      currentEstimatedQualityTier: null,
      bestAlternative: null,
      topAlternatives: [],
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      message: currentCostCalc.errors.map((e) => e.message).join(" "),
      validationErrors: currentCostCalc.errors,
    };
  }

  const currentModel = catalog.find(
    (entry) =>
      entry.modelId === workload.modelId &&
      entry.providerId === workload.provider
  );

  const candidates = findAlternativeModels(workload, options);
  const scoredAlternatives = candidates
    .map((candidate) =>
      calculateModelSavings(
        workload,
        currentCostCalc.result,
        candidate,
        options
      )
    )
    .filter((item): item is DowngradeAlternative => item !== null);

  const topAlternatives = rankModelAlternatives(
    scoredAlternatives,
    maxAlternatives
  );

  if (topAlternatives.length === 0) {
    return {
      workloadId: workload.id,
      workloadName: currentCostCalc.result.workloadName,
      qualityRequirement: workload.qualityRequirement,
      status: "no-suitable-alternative",
      currentCost: currentCostCalc.result,
      currentEstimatedQualityTier: currentModel?.estimatedQualityTier ?? null,
      bestAlternative: null,
      topAlternatives: [],
      estimatedMonthlySavings: 0,
      savingsPercentage: 0,
      message: `No cheaper verified alternative satisfies the "${workload.qualityRequirement}" quality requirement for ${currentCostCalc.result.modelName}.`,
      validationErrors: [],
    };
  }

  const bestAlternative = topAlternatives[0];

  return {
    workloadId: workload.id,
    workloadName: currentCostCalc.result.workloadName,
    qualityRequirement: workload.qualityRequirement,
    status: "recommended",
    currentCost: currentCostCalc.result,
    currentEstimatedQualityTier: currentModel?.estimatedQualityTier ?? null,
    bestAlternative,
    topAlternatives,
    estimatedMonthlySavings: bestAlternative.monthlySavings,
    savingsPercentage: bestAlternative.savingsPercentage,
    message: `Switching to ${bestAlternative.displayName} is estimated to save $${bestAlternative.monthlySavings.toFixed(2)}/mo (${bestAlternative.savingsPercentage.toFixed(1)}%).`,
    validationErrors: [],
  };
}

/**
 * Generates deterministic model downgrade recommendations across a list of workloads.
 * Does NOT apply caching, batch processing, or smart routing.
 */
export function generateDowngradeRecommendations(
  workloads: readonly DowngradeWorkloadInput[],
  options?: DowngradeEngineOptions
): DowngradeRecommendationSummary {
  const currency = options?.currency ?? "USD";
  const recommendations = workloads.map((workload) =>
    recommendDowngradesForWorkload(workload, options)
  );

  let validWorkloadCount = 0;
  let recommendedWorkloadCount = 0;
  let noAlternativeCount = 0;
  let invalidWorkloadCount = 0;
  let totalCurrentMonthlyCost = 0;
  let totalRecommendedMonthlyCost = 0;

  for (const rec of recommendations) {
    if (rec.status === "invalid-workload" || !rec.currentCost) {
      invalidWorkloadCount += 1;
      continue;
    }

    validWorkloadCount += 1;
    totalCurrentMonthlyCost = normalizePrecision(
      totalCurrentMonthlyCost + rec.currentCost.totalMonthlyCost
    );

    if (rec.status === "recommended" && rec.bestAlternative) {
      recommendedWorkloadCount += 1;
      totalRecommendedMonthlyCost = normalizePrecision(
        totalRecommendedMonthlyCost + rec.bestAlternative.alternativeMonthlyCost
      );
    } else {
      noAlternativeCount += 1;
      totalRecommendedMonthlyCost = normalizePrecision(
        totalRecommendedMonthlyCost + rec.currentCost.totalMonthlyCost
      );
    }
  }

  const totalMonthlySavings = normalizePrecision(
    Math.max(totalCurrentMonthlyCost - totalRecommendedMonthlyCost, 0)
  );
  const totalSavingsPercentage =
    totalCurrentMonthlyCost > 0
      ? normalizePrecision(
          (totalMonthlySavings / totalCurrentMonthlyCost) * 100
        )
      : 0;

  return {
    totalWorkloadCount: workloads.length,
    validWorkloadCount,
    recommendedWorkloadCount,
    noAlternativeCount,
    invalidWorkloadCount,
    totalCurrentMonthlyCost,
    totalRecommendedMonthlyCost,
    totalMonthlySavings,
    totalSavingsPercentage,
    currency,
    recommendations,
  };
}
