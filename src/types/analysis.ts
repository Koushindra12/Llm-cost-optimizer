import type { ModelSpec } from "./pricing";
import type { ProviderId, WorkloadItem } from "./workload";

export type OptimizationMethodId =
  | "model-downgrade"
  | "prompt-caching"
  | "batch-processing"
  | "smart-routing";

export interface OptimizationBreakdownItem {
  method: OptimizationMethodId;
  label: string;
  description: string;
  monthlySavings: number;
  sharePct: number;
}

export interface ModelComparisonOption {
  model: ModelSpec;
  providerName: string;
  estimatedMonthlyCost: number;
  monthlySavingsVsCurrent: number;
  savingsPct: number;
  isCurrent: boolean;
  isRecommended: boolean;
  tradeOffs: string;
}

export interface WorkloadAnalysis {
  workload: WorkloadItem;
  currentModel: ModelSpec;
  recommendedModel: ModelSpec;
  currentMonthlyCost: number;
  optimizedMonthlyCost: number;
  monthlySavings: number;
  savingsPct: number;
  annualSavings: number;
  recommendationReason: string;
  appliedMethods: OptimizationMethodId[];
  methodSavings: Record<OptimizationMethodId, number>;
  topModelOptions: ModelComparisonOption[];
}

export interface OptimizationRecommendationDetail {
  id: string;
  workloadId: string;
  workloadName: string;
  method: OptimizationMethodId;
  methodLabel: string;
  currentConfig: string;
  suggestedConfig: string;
  estimatedMonthlySavings: number;
  estimatedAnnualSavings: number;
  qualityTradeOff: "Minimal" | "Low" | "Moderate";
  confidenceLabel: "Illustrative Estimate";
  summaryReason: string;
  technicalExplanation: string;
  implementationSteps: string[];
  caveats: string[];
}

export interface MonthlyProjectionPoint {
  month: string;
  currentSpend: number;
  optimizedSpend: number;
  cumulativeSavings: number;
}

export interface CostAnalysisSummary {
  totalCurrentMonthlySpend: number;
  totalOptimizedMonthlySpend: number;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  overallSavingsPct: number;
  breakdownByMethod: OptimizationBreakdownItem[];
  workloadAnalyses: WorkloadAnalysis[];
  recommendations: OptimizationRecommendationDetail[];
  monthlyProjection: MonthlyProjectionPoint[];
  providerSpend: Array<{
    provider: ProviderId;
    providerName: string;
    currentSpend: number;
    optimizedSpend: number;
  }>;
}
