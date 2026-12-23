import type {
  CatalogModelEntry,
  CurrencyCode,
  EstimatedQualityTier,
} from "../../types/pricing";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadItem,
} from "../../types/workload";
import type { CostValidationError, WorkloadCostResult } from "../cost-engine/types";

export type RoutingWorkloadInput = Pick<
  WorkloadItem,
  | "id"
  | "name"
  | "provider"
  | "modelId"
  | "monthlyRequests"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "taskType"
  | "qualityRequirement"
>;

export type RoutingTaskCategory =
  | "classification"
  | "summarization"
  | "extraction"
  | "coding"
  | "customer-support"
  | "complex-reasoning"
  | "rag-qa";

export type RoutingComplexityProfile = "routine" | "mixed" | "complex";

export type RoutingStrategyMode = "direct-route" | "tiered-split";

export interface WorkloadRoutingClassification {
  taskType: TaskType;
  routingCategory: RoutingTaskCategory;
  complexityProfile: RoutingComplexityProfile;
  routingMode: RoutingStrategyMode;
  /** Percentage of monthly requests routed to the candidate model (0-100) */
  routedSharePct: number;
  /** Percentage of monthly requests retained on the primary/fallback model */
  primaryFallbackSharePct: number;
  minCandidateTier: EstimatedQualityTier;
  classificationRationale: string;
}

export interface RoutingCandidateEvaluation {
  candidateModel: CatalogModelEntry;
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  estimatedQualityTier: EstimatedQualityTier;
  routingMode: RoutingStrategyMode;
  routedSharePct: number;
  primaryFallbackSharePct: number;
  candidateFullMonthlyCost: number;
  currentMonthlyCost: number;
  routedMonthlyCost: number;
  monthlySavings: number;
  savingsPercentage: number;
  currency: CurrencyCode;
  reason: string;
  qualityAndPerformanceTradeOffs: string;
}

export type WorkloadRoutingStatus =
  | "recommended"
  | "no-suitable-candidate"
  | "invalid-workload";

export interface WorkloadRoutingResult {
  workloadId: string;
  workloadName: string;
  classification: WorkloadRoutingClassification;
  qualityRequirement: QualityRequirement;
  status: WorkloadRoutingStatus;
  currentCost: WorkloadCostResult | null;
  currentModel: CatalogModelEntry | null;
  fallbackModel: CatalogModelEntry | null;
  recommendedCandidate: RoutingCandidateEvaluation | null;
  topCandidates: RoutingCandidateEvaluation[];
  currentMonthlyCost: number;
  routedMonthlyCost: number;
  estimatedMonthlySavings: number;
  savingsPercentage: number;
  currency: CurrencyCode;
  fallbackPlan: string;
  message: string;
  validationErrors: CostValidationError[];
}

export interface RoutingOptimizationSummary {
  totalWorkloadCount: number;
  validWorkloadCount: number;
  recommendedWorkloadCount: number;
  noSuitableCandidateCount: number;
  invalidWorkloadCount: number;
  currency: CurrencyCode;
  totalCurrentMonthlyCost: number;
  totalRoutedMonthlyCost: number;
  totalMonthlyRoutingSavings: number;
  overallSavingsPercentage: number;
  results: WorkloadRoutingResult[];
}

export interface RoutingEngineOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
  sameProviderOnly?: boolean;
  maxCandidates?: number;
}
