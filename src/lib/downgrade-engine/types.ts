import type { CurrencyCode, EstimatedQualityTier, CatalogModelEntry } from "../../types/pricing";
import type { ProviderId, QualityRequirement, WorkloadItem } from "../../types/workload";
import type { CostValidationError, WorkloadCostResult } from "../cost-engine/types";

export type DowngradeWorkloadInput = Pick<
  WorkloadItem,
  | "id"
  | "name"
  | "provider"
  | "modelId"
  | "monthlyRequests"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "qualityRequirement"
> & {
  taskType?: WorkloadItem["taskType"];
};

export type QualityTierDifferenceLabel =
  | "Same tier"
  | "1 tier lower"
  | "2 tiers lower"
  | "Higher tier at lower cost";

export interface DowngradeAlternative {
  candidateModel: CatalogModelEntry;
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  estimatedQualityTier: EstimatedQualityTier;
  currentMonthlyCost: number;
  alternativeMonthlyCost: number;
  monthlySavings: number;
  savingsPercentage: number;
  currency: CurrencyCode;
  qualityDifference: QualityTierDifferenceLabel;
  qualityTradeOffs: string;
  reason: string;
}

export type WorkloadDowngradeStatus =
  | "recommended"
  | "no-suitable-alternative"
  | "invalid-workload";

export interface WorkloadDowngradeRecommendation {
  workloadId: string;
  workloadName: string;
  qualityRequirement: QualityRequirement;
  status: WorkloadDowngradeStatus;
  currentCost: WorkloadCostResult | null;
  currentEstimatedQualityTier: EstimatedQualityTier | null;
  bestAlternative: DowngradeAlternative | null;
  topAlternatives: DowngradeAlternative[];
  estimatedMonthlySavings: number;
  savingsPercentage: number;
  message: string;
  validationErrors: CostValidationError[];
}

export interface DowngradeRecommendationSummary {
  totalWorkloadCount: number;
  validWorkloadCount: number;
  recommendedWorkloadCount: number;
  noAlternativeCount: number;
  invalidWorkloadCount: number;
  totalCurrentMonthlyCost: number;
  totalRecommendedMonthlyCost: number;
  totalMonthlySavings: number;
  totalSavingsPercentage: number;
  currency: CurrencyCode;
  recommendations: WorkloadDowngradeRecommendation[];
}

export interface DowngradeEngineOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
  sameProviderOnly?: boolean;
  maxAlternatives?: number;
}
