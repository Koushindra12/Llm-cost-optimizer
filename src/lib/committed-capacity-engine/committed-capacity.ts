import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import { calculateWorkloadCost } from "../cost-engine/base-cost.ts";
import type {
  CommittedCapacityCalculationOptions,
  CommittedCapacityEligibilityEvaluation,
  CommittedCapacityOptimizationSummary,
  CommittedCapacityPricingBasis,
  CommittedCapacityScenarioBreakdown,
  CommittedCapacityValidationError,
  CommittedCapacityWorkloadInput,
  WorkloadCommittedCapacityResult,
} from "./types.ts";

export const DEFAULT_HYPOTHETICAL_DISCOUNT_PCT = 20;
export const DEFAULT_EXPECTED_UTILIZATION_PCT = 90;

function roundCurrency(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function validateScenarioInputs(
  workload: CommittedCapacityWorkloadInput,
  options?: CommittedCapacityCalculationOptions
): {
  errors: CommittedCapacityValidationError[];
  scenarioDiscountPct: number;
  expectedUtilizationPct: number;
} {
  const errors: CommittedCapacityValidationError[] = [];

  if (
    !Number.isFinite(workload.batchEligiblePct) ||
    workload.batchEligiblePct < 0 ||
    workload.batchEligiblePct > 100
  ) {
    errors.push({
      field: "batchEligiblePct",
      code: "INVALID_BATCH_PERCENTAGE",
      message: "batchEligiblePct must be a finite number between 0 and 100.",
    });
  }

  if (
    workload.residualMonthlySpendUsd !== undefined &&
    (!Number.isFinite(workload.residualMonthlySpendUsd) ||
      workload.residualMonthlySpendUsd < 0)
  ) {
    errors.push({
      field: "residualMonthlySpendUsd",
      code: "INVALID_RESIDUAL_SPEND",
      message: "residualMonthlySpendUsd must be a non-negative finite number.",
    });
  }

  const scenarioDiscountPct =
    options?.scenarioDiscountPct ?? DEFAULT_HYPOTHETICAL_DISCOUNT_PCT;
  if (
    !Number.isFinite(scenarioDiscountPct) ||
    scenarioDiscountPct < 0 ||
    scenarioDiscountPct > 50
  ) {
    errors.push({
      field: "scenarioDiscountPct",
      code: "INVALID_DISCOUNT_PCT",
      message: "scenarioDiscountPct must be between 0 and 50.",
    });
  }

  const expectedUtilizationPct =
    options?.expectedUtilizationPct ?? DEFAULT_EXPECTED_UTILIZATION_PCT;
  if (
    !Number.isFinite(expectedUtilizationPct) ||
    expectedUtilizationPct < 10 ||
    expectedUtilizationPct > 100
  ) {
    errors.push({
      field: "expectedUtilizationPct",
      code: "INVALID_UTILIZATION_PCT",
      message: "expectedUtilizationPct must be between 10 and 100.",
    });
  }

  return { errors, scenarioDiscountPct, expectedUtilizationPct };
}

/**
 * Computes baseline vs. committed-capacity cost, unused-capacity waste,
 * break-even utilization threshold, and total term lock-in.
 */
export function calculateCommittedCapacityScenario(params: {
  eligibleBaselineSpendUsd: number;
  discountPercentage: number;
  expectedUtilizationPct: number;
  commitmentTermMonths: number;
  currency?: "USD";
}): CommittedCapacityScenarioBreakdown {
  const currency = params.currency ?? "USD";
  const eligible = Math.max(0, params.eligibleBaselineSpendUsd);
  const discountRate = params.discountPercentage / 100;
  const utilizationRate = params.expectedUtilizationPct / 100;

  const breakEvenUtilizationPct = roundCurrency((1 - discountRate) * 100);
  const reservedListCapacityUsd =
    utilizationRate > 0 ? roundCurrency(eligible / utilizationRate) : 0;
  const committedMonthlyCostUsd = roundCurrency(
    reservedListCapacityUsd * (1 - discountRate)
  );
  const usedCapacityCostUsd = roundCurrency(eligible * (1 - discountRate));
  const unusedCapacityWasteUsd = roundCurrency(
    Math.max(0, committedMonthlyCostUsd - usedCapacityCostUsd)
  );

  const projectedNetMonthlySavingsUsd = roundCurrency(
    eligible - committedMonthlyCostUsd
  );
  const profitableAtExpectedUtilization = projectedNetMonthlySavingsUsd > 0;
  const recommendedMonthlySavingsUsd = profitableAtExpectedUtilization
    ? projectedNetMonthlySavingsUsd
    : 0;
  const recommendedSavingsPercentage =
    eligible > 0 && profitableAtExpectedUtilization
      ? roundCurrency((recommendedMonthlySavingsUsd / eligible) * 100)
      : 0;
  const totalTermCommitmentUsd = roundCurrency(
    committedMonthlyCostUsd * params.commitmentTermMonths
  );

  return {
    currency,
    eligibleBaselineSpendUsd: roundCurrency(eligible),
    discountPercentage: params.discountPercentage,
    expectedUtilizationPct: params.expectedUtilizationPct,
    breakEvenUtilizationPct,
    reservedListCapacityUsd,
    committedMonthlyCostUsd,
    usedCapacityCostUsd,
    unusedCapacityWasteUsd,
    projectedNetMonthlySavingsUsd,
    recommendedMonthlySavingsUsd,
    recommendedSavingsPercentage,
    commitmentTermMonths: params.commitmentTermMonths,
    totalTermCommitmentUsd,
    profitableAtExpectedUtilization,
  };
}

/**
 * Evaluates whether a workload's provider, model, sync share, and monthly spend
 * justify committed-capacity pricing, without applying generic discounts to unsupported models.
 */
export function evaluateCommittedCapacityEligibility(
  workload: CommittedCapacityWorkloadInput,
  options?: CommittedCapacityCalculationOptions
): CommittedCapacityEligibilityEvaluation {
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const currency = options?.currency ?? "USD";
  const allowHypothetical = options?.allowHypotheticalScenario ?? true;

  const inputCheck = validateScenarioInputs(workload, options);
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

  const model =
    catalog.find(
      (entry) =>
        entry.modelId === workload.modelId &&
        entry.providerId === workload.provider
    ) ?? null;

  if (
    inputCheck.errors.length === 0 &&
    model &&
    model.pricingStatus !== "verified"
  ) {
    return {
      eligible: false,
      status: "unverified-pricing",
      pricingBasis: "not-applicable",
      reason:
        "Model pricing is unverified or unavailable; committed capacity discounts are never assumed.",
      model,
      baseCost: null,
      eligibleMonthlySpendUsd: 0,
      excludedBatchSpendUsd: 0,
      doubleCountingGuardNote: "Unverified pricing excluded.",
      minCommitmentTermMonths: null,
      minMonthlyBaselineSpendUsd: null,
      programName: null,
      channelRequirement: null,
      unusedCapacityRisk: null,
      applicableDiscountPct: null,
      validationErrors: !baseCalc.ok ? baseCalc.errors : [],
    };
  }

  if (inputCheck.errors.length > 0 || !baseCalc.ok) {
    const combinedErrors = [
      ...inputCheck.errors,
      ...(!baseCalc.ok ? baseCalc.errors : []),
    ];
    return {
      eligible: false,
      status: "invalid-workload",
      pricingBasis: "not-applicable",
      reason:
        combinedErrors.map((e) => e.message).join(" ") ||
        "Workload validation failed.",
      model,
      baseCost: null,
      eligibleMonthlySpendUsd: 0,
      excludedBatchSpendUsd: 0,
      doubleCountingGuardNote: "Invalid workload excluded.",
      minCommitmentTermMonths: null,
      minMonthlyBaselineSpendUsd: null,
      programName: null,
      channelRequirement: null,
      unusedCapacityRisk: null,
      applicableDiscountPct: null,
      validationErrors: combinedErrors,
    };
  }

  const baseCost = baseCalc.result;

  if (!model || model.pricingStatus !== "verified") {
    return {
      eligible: false,
      status: "unverified-pricing",
      pricingBasis: "not-applicable",
      reason:
        "Model pricing is unverified or unavailable; committed capacity discounts are never assumed.",
      model,
      baseCost,
      eligibleMonthlySpendUsd: 0,
      excludedBatchSpendUsd: 0,
      doubleCountingGuardNote: "Unverified pricing excluded.",
      minCommitmentTermMonths: null,
      minMonthlyBaselineSpendUsd: null,
      programName: null,
      channelRequirement: null,
      unusedCapacityRisk: null,
      applicableDiscountPct: null,
      validationErrors: [],
    };
  }

  const meta = model.committedCapacity;
  if (!meta || !meta.supported || !meta.verified) {
    return {
      eligible: false,
      status: "unsupported",
      pricingBasis: "not-applicable",
      reason:
        meta?.summary ??
        `${model.displayName} does not publish official committed-capacity support; no generic 20% discount applied.`,
      model,
      baseCost,
      eligibleMonthlySpendUsd: 0,
      excludedBatchSpendUsd: 0,
      doubleCountingGuardNote:
        "Unsupported model for committed capacity — $0 discount applied.",
      minCommitmentTermMonths: null,
      minMonthlyBaselineSpendUsd: null,
      programName: null,
      channelRequirement: null,
      unusedCapacityRisk: null,
      applicableDiscountPct: null,
      validationErrors: [],
    };
  }

  const batchRatio = workload.batchEligiblePct / 100;
  const excludedBatchSpendUsd = roundCurrency(
    baseCost.totalMonthlyCost * batchRatio
  );
  const rawSyncSpendUsd = roundCurrency(baseCost.totalMonthlyCost * (1 - batchRatio));
  const eligibleMonthlySpendUsd =
    workload.residualMonthlySpendUsd !== undefined
      ? roundCurrency(Math.min(rawSyncSpendUsd, workload.residualMonthlySpendUsd))
      : rawSyncSpendUsd;

  const doubleCountingGuardNote =
    workload.residualMonthlySpendUsd !== undefined
      ? `Restricted to residual synchronous spend ($${eligibleMonthlySpendUsd.toFixed(2)}/mo after prior optimizations) and excludes ${workload.batchEligiblePct}% batch-eligible traffic ($${excludedBatchSpendUsd.toFixed(2)}/mo) to prevent double counting.`
      : `Excludes ${workload.batchEligiblePct}% asynchronous batch-eligible spend ($${excludedBatchSpendUsd.toFixed(2)}/mo) so real-time reservations never double count Batch API savings.`;

  if (eligibleMonthlySpendUsd <= 0) {
    return {
      eligible: false,
      status: "zero-eligible-spend",
      pricingBasis: "not-applicable",
      reason:
        "Zero synchronous spend remains eligible after excluding batch traffic or zero monthly requests.",
      model,
      baseCost,
      eligibleMonthlySpendUsd: 0,
      excludedBatchSpendUsd,
      doubleCountingGuardNote,
      minCommitmentTermMonths: meta.minCommitmentTermMonths,
      minMonthlyBaselineSpendUsd: meta.minMonthlyBaselineSpendUsd,
      programName: meta.programName,
      channelRequirement: meta.channelRequirement,
      unusedCapacityRisk: meta.unusedCapacityRisk,
      applicableDiscountPct: null,
      validationErrors: [],
    };
  }

  // Check verified contract overrides first (exact model key, then provider key, then verified catalog field)
  const overrideRate =
    options?.verifiedContractDiscounts?.[`${model.providerId}:${model.modelId}`] ??
    options?.verifiedContractDiscounts?.[model.modelId] ??
    options?.verifiedContractDiscounts?.[model.providerId] ??
    meta.verifiedDiscountPercentage;

  let pricingBasis: CommittedCapacityPricingBasis = "not-applicable";
  let applicableDiscountPct: number | null = null;

  if (
    overrideRate !== null &&
    overrideRate !== undefined &&
    Number.isFinite(overrideRate) &&
    overrideRate > 0
  ) {
    pricingBasis = "verified-contract";
    applicableDiscountPct = Math.min(overrideRate, 75);
  } else if (
    allowHypothetical &&
    meta.supportsHypotheticalScenario &&
    inputCheck.scenarioDiscountPct > 0
  ) {
    pricingBasis = "hypothetical-scenario";
    applicableDiscountPct = inputCheck.scenarioDiscountPct;
  }

  if (pricingBasis === "not-applicable" || applicableDiscountPct === null) {
    return {
      eligible: false,
      status: "requires-verified-contract",
      pricingBasis: "not-applicable",
      reason: `${meta.programName} requires a custom negotiated enterprise quote (no fixed public self-serve discount published, and hypothetical scenarios are disabled).`,
      model,
      baseCost,
      eligibleMonthlySpendUsd,
      excludedBatchSpendUsd,
      doubleCountingGuardNote,
      minCommitmentTermMonths: meta.minCommitmentTermMonths,
      minMonthlyBaselineSpendUsd: meta.minMonthlyBaselineSpendUsd,
      programName: meta.programName,
      channelRequirement: meta.channelRequirement,
      unusedCapacityRisk: meta.unusedCapacityRisk,
      applicableDiscountPct: null,
      validationErrors: [],
    };
  }

  if (eligibleMonthlySpendUsd < meta.minMonthlyBaselineSpendUsd) {
    return {
      eligible: false,
      status: "below-minimum-spend",
      pricingBasis: "not-applicable",
      reason: `Eligible synchronous spend ($${eligibleMonthlySpendUsd.toFixed(2)}/mo) is below ${meta.programName}'s minimum baseline threshold ($${meta.minMonthlyBaselineSpendUsd.toLocaleString()}/mo); stay on pay-as-you-go.`,
      model,
      baseCost,
      eligibleMonthlySpendUsd,
      excludedBatchSpendUsd,
      doubleCountingGuardNote,
      minCommitmentTermMonths: meta.minCommitmentTermMonths,
      minMonthlyBaselineSpendUsd: meta.minMonthlyBaselineSpendUsd,
      programName: meta.programName,
      channelRequirement: meta.channelRequirement,
      unusedCapacityRisk: meta.unusedCapacityRisk,
      applicableDiscountPct,
      validationErrors: [],
    };
  }

  return {
    eligible: true,
    status: "eligible-beneficial",
    pricingBasis,
    reason:
      pricingBasis === "verified-contract"
        ? `Applies supplied verified contract discount (${applicableDiscountPct}%) under ${meta.programName}.`
        : `Applies illustrative ${applicableDiscountPct}% contract scenario under ${meta.programName}; actual pricing requires an enterprise/PT agreement.`,
    model,
    baseCost,
    eligibleMonthlySpendUsd,
    excludedBatchSpendUsd,
    doubleCountingGuardNote,
    minCommitmentTermMonths: meta.minCommitmentTermMonths,
    minMonthlyBaselineSpendUsd: meta.minMonthlyBaselineSpendUsd,
    programName: meta.programName,
    channelRequirement: meta.channelRequirement,
    unusedCapacityRisk: meta.unusedCapacityRisk,
    applicableDiscountPct,
    validationErrors: [],
  };
}

/**
 * Computes full baseline vs. committed-capacity breakdown for one workload.
 */
export function calculateWorkloadCommittedCapacity(
  workload: CommittedCapacityWorkloadInput,
  options?: CommittedCapacityCalculationOptions
): WorkloadCommittedCapacityResult {
  const evaluation = evaluateCommittedCapacityEligibility(workload, options);
  const currency = options?.currency ?? "USD";
  const expectedUtilizationPct =
    options?.expectedUtilizationPct ?? DEFAULT_EXPECTED_UTILIZATION_PCT;

  const baseMonthlyCostUsd = evaluation.baseCost?.totalMonthlyCost ?? 0;
  const displayName = evaluation.model?.displayName ?? workload.modelId;

  if (!evaluation.eligible || evaluation.applicableDiscountPct === null) {
    return {
      workloadId: workload.id,
      workloadName: workload.name,
      providerId: workload.provider,
      modelId: workload.modelId,
      displayName,
      status: evaluation.status,
      pricingBasis: evaluation.pricingBasis,
      pricingLabel:
        evaluation.pricingBasis === "verified-contract"
          ? "Verified Contract Rate"
          : "Not Applied (PAYG)",
      currency,
      baseMonthlyCostUsd: roundCurrency(baseMonthlyCostUsd),
      excludedBatchSpendUsd: evaluation.excludedBatchSpendUsd,
      eligibleBaselineSpendUsd: evaluation.eligibleMonthlySpendUsd,
      discountPercentage: evaluation.applicableDiscountPct,
      expectedUtilizationPct,
      breakEvenUtilizationPct:
        evaluation.applicableDiscountPct !== null
          ? roundCurrency(100 - evaluation.applicableDiscountPct)
          : null,
      committedMonthlyCostUsd: roundCurrency(evaluation.eligibleMonthlySpendUsd),
      unusedCapacityWasteUsd: 0,
      estimatedMonthlySavingsUsd: 0,
      savingsPercentage: 0,
      totalAfterCommitmentMonthlyUsd: roundCurrency(baseMonthlyCostUsd),
      commitmentTermMonths: evaluation.minCommitmentTermMonths,
      totalTermCommitmentUsd: 0,
      minMonthlyBaselineSpendUsd: evaluation.minMonthlyBaselineSpendUsd,
      programName: evaluation.programName,
      channelRequirement: evaluation.channelRequirement,
      unusedCapacityRisk: evaluation.unusedCapacityRisk,
      doubleCountingGuardNote: evaluation.doubleCountingGuardNote,
      reason: evaluation.reason,
      validationErrors: evaluation.validationErrors,
    };
  }

  const termMonths = Math.max(
    options?.commitmentTermMonths ?? evaluation.minCommitmentTermMonths ?? 1,
    evaluation.minCommitmentTermMonths ?? 1
  );

  const scenario = calculateCommittedCapacityScenario({
    eligibleBaselineSpendUsd: evaluation.eligibleMonthlySpendUsd,
    discountPercentage: evaluation.applicableDiscountPct,
    expectedUtilizationPct,
    commitmentTermMonths: termMonths,
    currency,
  });

  if (!scenario.profitableAtExpectedUtilization) {
    return {
      workloadId: workload.id,
      workloadName: workload.name,
      providerId: workload.provider,
      modelId: workload.modelId,
      displayName,
      status: "utilization-risk-unprofitable",
      pricingBasis: evaluation.pricingBasis,
      pricingLabel:
        evaluation.pricingBasis === "verified-contract"
          ? `Verified Contract (${scenario.discountPercentage}% off) · Unprofitable`
          : `Hypothetical ${scenario.discountPercentage}% Scenario · Unprofitable`,
      currency,
      baseMonthlyCostUsd: roundCurrency(baseMonthlyCostUsd),
      excludedBatchSpendUsd: evaluation.excludedBatchSpendUsd,
      eligibleBaselineSpendUsd: scenario.eligibleBaselineSpendUsd,
      discountPercentage: scenario.discountPercentage,
      expectedUtilizationPct: scenario.expectedUtilizationPct,
      breakEvenUtilizationPct: scenario.breakEvenUtilizationPct,
      committedMonthlyCostUsd: scenario.committedMonthlyCostUsd,
      unusedCapacityWasteUsd: scenario.unusedCapacityWasteUsd,
      estimatedMonthlySavingsUsd: 0,
      savingsPercentage: 0,
      totalAfterCommitmentMonthlyUsd: roundCurrency(baseMonthlyCostUsd),
      commitmentTermMonths: scenario.commitmentTermMonths,
      totalTermCommitmentUsd: scenario.totalTermCommitmentUsd,
      minMonthlyBaselineSpendUsd: evaluation.minMonthlyBaselineSpendUsd,
      programName: evaluation.programName,
      channelRequirement: evaluation.channelRequirement,
      unusedCapacityRisk: evaluation.unusedCapacityRisk,
      doubleCountingGuardNote: evaluation.doubleCountingGuardNote,
      reason: `Expected utilization (${scenario.expectedUtilizationPct}%) is at or below break-even (${scenario.breakEvenUtilizationPct}%) for a ${scenario.discountPercentage}% discount. Idle capacity waste ($${scenario.unusedCapacityWasteUsd.toFixed(2)}/mo) makes pay-as-you-go cheaper.`,
      validationErrors: [],
    };
  }

  const totalAfterCommitmentMonthlyUsd = roundCurrency(
    baseMonthlyCostUsd - scenario.recommendedMonthlySavingsUsd
  );
  const overallWorkloadSavingsPct =
    baseMonthlyCostUsd > 0
      ? roundCurrency(
          (scenario.recommendedMonthlySavingsUsd / baseMonthlyCostUsd) * 100
        )
      : 0;

  return {
    workloadId: workload.id,
    workloadName: workload.name,
    providerId: workload.provider,
    modelId: workload.modelId,
    displayName,
    status: "eligible-beneficial",
    pricingBasis: evaluation.pricingBasis,
    pricingLabel:
      evaluation.pricingBasis === "verified-contract"
        ? `Verified Contract (${scenario.discountPercentage}% off)`
        : `Hypothetical ${scenario.discountPercentage}% Scenario (Not Published Rate)`,
    currency,
    baseMonthlyCostUsd: roundCurrency(baseMonthlyCostUsd),
    excludedBatchSpendUsd: evaluation.excludedBatchSpendUsd,
    eligibleBaselineSpendUsd: scenario.eligibleBaselineSpendUsd,
    discountPercentage: scenario.discountPercentage,
    expectedUtilizationPct: scenario.expectedUtilizationPct,
    breakEvenUtilizationPct: scenario.breakEvenUtilizationPct,
    committedMonthlyCostUsd: scenario.committedMonthlyCostUsd,
    unusedCapacityWasteUsd: scenario.unusedCapacityWasteUsd,
    estimatedMonthlySavingsUsd: scenario.recommendedMonthlySavingsUsd,
    savingsPercentage: overallWorkloadSavingsPct,
    totalAfterCommitmentMonthlyUsd,
    commitmentTermMonths: scenario.commitmentTermMonths,
    totalTermCommitmentUsd: scenario.totalTermCommitmentUsd,
    minMonthlyBaselineSpendUsd: evaluation.minMonthlyBaselineSpendUsd,
    programName: evaluation.programName,
    channelRequirement: evaluation.channelRequirement,
    unusedCapacityRisk: evaluation.unusedCapacityRisk,
    doubleCountingGuardNote: evaluation.doubleCountingGuardNote,
    reason: evaluation.reason,
    validationErrors: [],
  };
}

/**
 * Aggregates committed-capacity eligibility and savings across multiple workloads,
 * cleanly separating verified contract savings from hypothetical scenario estimates.
 */
export function calculateTotalCommittedCapacityOptimization(
  workloads: readonly CommittedCapacityWorkloadInput[],
  options?: CommittedCapacityCalculationOptions
): CommittedCapacityOptimizationSummary {
  const currency = options?.currency ?? "USD";
  const scenarioDiscountPct =
    options?.scenarioDiscountPct ?? DEFAULT_HYPOTHETICAL_DISCOUNT_PCT;
  const expectedUtilizationPct =
    options?.expectedUtilizationPct ?? DEFAULT_EXPECTED_UTILIZATION_PCT;

  const results = workloads.map((workload) =>
    calculateWorkloadCommittedCapacity(workload, options)
  );

  let validWorkloadCount = 0;
  let eligibleBeneficialCount = 0;
  let hypotheticalScenarioCount = 0;
  let verifiedContractCount = 0;
  let ineligibleOrUnsupportedCount = 0;
  let invalidWorkloadCount = 0;

  let totalBaseMonthlySpendUsd = 0;
  let totalEligibleBaselineSpendUsd = 0;
  let totalExcludedBatchSpendUsd = 0;
  let totalCommittedMonthlyCostUsd = 0;
  let totalUnusedCapacityWasteUsd = 0;
  let totalMonthlySavingsUsd = 0;
  let verifiedContractMonthlySavingsUsd = 0;
  let hypotheticalScenarioMonthlySavingsUsd = 0;
  let totalLockedTermCommitmentUsd = 0;

  for (const row of results) {
    if (row.status === "invalid-workload") {
      invalidWorkloadCount += 1;
      continue;
    }

    validWorkloadCount += 1;
    totalBaseMonthlySpendUsd += row.baseMonthlyCostUsd;
    totalEligibleBaselineSpendUsd += row.eligibleBaselineSpendUsd;
    totalExcludedBatchSpendUsd += row.excludedBatchSpendUsd;

    if (row.status === "eligible-beneficial") {
      eligibleBeneficialCount += 1;
      totalCommittedMonthlyCostUsd += row.committedMonthlyCostUsd;
      totalUnusedCapacityWasteUsd += row.unusedCapacityWasteUsd;
      totalMonthlySavingsUsd += row.estimatedMonthlySavingsUsd;
      totalLockedTermCommitmentUsd += row.totalTermCommitmentUsd;

      if (row.pricingBasis === "verified-contract") {
        verifiedContractCount += 1;
        verifiedContractMonthlySavingsUsd += row.estimatedMonthlySavingsUsd;
      } else if (row.pricingBasis === "hypothetical-scenario") {
        hypotheticalScenarioCount += 1;
        hypotheticalScenarioMonthlySavingsUsd += row.estimatedMonthlySavingsUsd;
      }
    } else {
      ineligibleOrUnsupportedCount += 1;
      totalCommittedMonthlyCostUsd += row.eligibleBaselineSpendUsd;
    }
  }

  const overallSavingsPercentage =
    totalBaseMonthlySpendUsd > 0
      ? roundCurrency((totalMonthlySavingsUsd / totalBaseMonthlySpendUsd) * 100)
      : 0;

  return {
    totalWorkloadCount: workloads.length,
    validWorkloadCount,
    eligibleBeneficialCount,
    hypotheticalScenarioCount,
    verifiedContractCount,
    ineligibleOrUnsupportedCount,
    invalidWorkloadCount,
    currency,
    scenarioDiscountPct,
    expectedUtilizationPct,
    totalBaseMonthlySpendUsd: roundCurrency(totalBaseMonthlySpendUsd),
    totalEligibleBaselineSpendUsd: roundCurrency(totalEligibleBaselineSpendUsd),
    totalExcludedBatchSpendUsd: roundCurrency(totalExcludedBatchSpendUsd),
    totalCommittedMonthlyCostUsd: roundCurrency(totalCommittedMonthlyCostUsd),
    totalUnusedCapacityWasteUsd: roundCurrency(totalUnusedCapacityWasteUsd),
    totalMonthlySavingsUsd: roundCurrency(totalMonthlySavingsUsd),
    verifiedContractMonthlySavingsUsd: roundCurrency(
      verifiedContractMonthlySavingsUsd
    ),
    hypotheticalScenarioMonthlySavingsUsd: roundCurrency(
      hypotheticalScenarioMonthlySavingsUsd
    ),
    overallSavingsPercentage,
    totalLockedTermCommitmentUsd: roundCurrency(totalLockedTermCommitmentUsd),
    pricingDisclaimer:
      "Providers do not publish a uniform public 20% committed-capacity rate card. Unless an explicit verified contract rate is supplied, savings shown under the configurable scenario are illustrative enterprise contract estimates assuming sustained synchronous utilization.",
    results,
  };
}
