import type { CatalogModelEntry, CurrencyCode } from "../../types/pricing";
import type { ProviderId, WorkloadItem } from "../../types/workload";
import type { CostValidationError, WorkloadCostResult } from "../cost-engine/types";

export type CommittedCapacityValidationError = {
  field:
    | CostValidationError["field"]
    | "batchEligiblePct"
    | "residualMonthlySpendUsd"
    | "scenarioDiscountPct"
    | "expectedUtilizationPct";
  code:
    | CostValidationError["code"]
    | "INVALID_BATCH_PERCENTAGE"
    | "INVALID_RESIDUAL_SPEND"
    | "INVALID_DISCOUNT_PCT"
    | "INVALID_UTILIZATION_PCT";
  message: string;
};

export type CommittedCapacityWorkloadInput = Pick<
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
  /**
   * Optional post-caching / post-routing residual synchronous spend (USD)
   * to prevent double counting when combining optimizations.
   */
  residualMonthlySpendUsd?: number;
};

export interface CommittedCapacityCalculationOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
  /**
   * Configurable hypothetical discount % (default: 20%) applied ONLY when
   * `allowHypotheticalScenario` is true and the model's verified committed-capacity
   * arrangement supports custom enterprise/PT contracts.
   */
  scenarioDiscountPct?: number;
  /** Whether a configurable hypothetical discount scenario is enabled (default: true). */
  allowHypotheticalScenario?: boolean;
  /**
   * Optional verified contract discount percentages (0-75) keyed by `modelId`
   * or `providerId`, overriding hypothetical scenarios with verified contract rates.
   */
  verifiedContractDiscounts?: Record<string, number>;
  /**
   * Expected average utilization % (10-100, default: 90) of provisioned/reserved
   * capacity. Utilization below (100 - discountPct)% incurs net idle waste.
   */
  expectedUtilizationPct?: number;
  /** Optional commitment term override in months; respects model minimum if higher. */
  commitmentTermMonths?: number;
}

export type CommittedCapacityPricingBasis =
  | "verified-contract"
  | "hypothetical-scenario"
  | "not-applicable";

export type WorkloadCommittedCapacityStatus =
  | "eligible-beneficial"
  | "utilization-risk-unprofitable"
  | "below-minimum-spend"
  | "requires-verified-contract"
  | "unsupported"
  | "unverified-pricing"
  | "zero-eligible-spend"
  | "invalid-workload";

export interface CommittedCapacityScenarioBreakdown {
  currency: CurrencyCode;
  eligibleBaselineSpendUsd: number;
  discountPercentage: number;
  expectedUtilizationPct: number;
  breakEvenUtilizationPct: number;
  reservedListCapacityUsd: number;
  committedMonthlyCostUsd: number;
  usedCapacityCostUsd: number;
  unusedCapacityWasteUsd: number;
  projectedNetMonthlySavingsUsd: number;
  recommendedMonthlySavingsUsd: number;
  recommendedSavingsPercentage: number;
  commitmentTermMonths: number;
  totalTermCommitmentUsd: number;
  profitableAtExpectedUtilization: boolean;
}

export interface CommittedCapacityEligibilityEvaluation {
  eligible: boolean;
  status: WorkloadCommittedCapacityStatus;
  pricingBasis: CommittedCapacityPricingBasis;
  reason: string;
  model: CatalogModelEntry | null;
  baseCost: WorkloadCostResult | null;
  eligibleMonthlySpendUsd: number;
  excludedBatchSpendUsd: number;
  doubleCountingGuardNote: string;
  minCommitmentTermMonths: number | null;
  minMonthlyBaselineSpendUsd: number | null;
  programName: string | null;
  channelRequirement: string | null;
  unusedCapacityRisk: string | null;
  applicableDiscountPct: number | null;
  validationErrors: CommittedCapacityValidationError[];
}

export interface WorkloadCommittedCapacityResult {
  workloadId: string;
  workloadName: string;
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  status: WorkloadCommittedCapacityStatus;
  pricingBasis: CommittedCapacityPricingBasis;
  pricingLabel: string;
  currency: CurrencyCode;
  baseMonthlyCostUsd: number;
  excludedBatchSpendUsd: number;
  eligibleBaselineSpendUsd: number;
  discountPercentage: number | null;
  expectedUtilizationPct: number;
  breakEvenUtilizationPct: number | null;
  committedMonthlyCostUsd: number;
  unusedCapacityWasteUsd: number;
  estimatedMonthlySavingsUsd: number;
  savingsPercentage: number;
  totalAfterCommitmentMonthlyUsd: number;
  commitmentTermMonths: number | null;
  totalTermCommitmentUsd: number;
  minMonthlyBaselineSpendUsd: number | null;
  programName: string | null;
  channelRequirement: string | null;
  unusedCapacityRisk: string | null;
  doubleCountingGuardNote: string;
  reason: string;
  validationErrors: CommittedCapacityValidationError[];
}

export interface CommittedCapacityOptimizationSummary {
  totalWorkloadCount: number;
  validWorkloadCount: number;
  eligibleBeneficialCount: number;
  hypotheticalScenarioCount: number;
  verifiedContractCount: number;
  ineligibleOrUnsupportedCount: number;
  invalidWorkloadCount: number;
  currency: CurrencyCode;
  scenarioDiscountPct: number;
  expectedUtilizationPct: number;
  totalBaseMonthlySpendUsd: number;
  totalEligibleBaselineSpendUsd: number;
  totalExcludedBatchSpendUsd: number;
  totalCommittedMonthlyCostUsd: number;
  totalUnusedCapacityWasteUsd: number;
  totalMonthlySavingsUsd: number;
  verifiedContractMonthlySavingsUsd: number;
  hypotheticalScenarioMonthlySavingsUsd: number;
  overallSavingsPercentage: number;
  totalLockedTermCommitmentUsd: number;
  pricingDisclaimer: string;
  results: WorkloadCommittedCapacityResult[];
}
