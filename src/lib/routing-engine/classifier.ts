import type { EstimatedQualityTier } from "../../types/pricing";
import type { QualityRequirement, TaskType } from "../../types/workload";
import type {
  RoutingComplexityProfile,
  RoutingStrategyMode,
  RoutingTaskCategory,
  RoutingWorkloadInput,
  WorkloadRoutingClassification,
} from "./types.ts";

const TASK_TO_ROUTING_CATEGORY: Record<TaskType, RoutingTaskCategory> = {
  classification: "classification",
  summarization: "summarization",
  "data-extraction": "extraction",
  "code-generation": "coding",
  "customer-support": "customer-support",
  "agent-reasoning": "complex-reasoning",
  "rag-qa": "rag-qa",
};

const CATEGORY_BASE_COMPLEXITY: Record<
  RoutingTaskCategory,
  RoutingComplexityProfile
> = {
  classification: "routine",
  summarization: "routine",
  extraction: "routine",
  "customer-support": "mixed",
  "rag-qa": "mixed",
  coding: "complex",
  "complex-reasoning": "complex",
};

const ROUTED_SHARE_MATRIX: Record<
  RoutingTaskCategory,
  Record<QualityRequirement, number>
> = {
  classification: { standard: 100, high: 85, critical: 50 },
  summarization: { standard: 100, high: 80, critical: 45 },
  extraction: { standard: 100, high: 80, critical: 45 },
  "customer-support": { standard: 100, high: 65, critical: 40 },
  "rag-qa": { standard: 85, high: 55, critical: 35 },
  coding: { standard: 80, high: 55, critical: 40 },
  "complex-reasoning": { standard: 75, high: 45, critical: 35 },
};

function resolveMinCandidateTier(
  qualityRequirement: QualityRequirement,
  routingMode: RoutingStrategyMode
): EstimatedQualityTier {
  if (qualityRequirement === "critical") {
    // For full direct replacement on critical tasks, stay within Frontier.
    // For tiered-split routing, routine sub-traffic may use Balanced (never Fast & Economical).
    return routingMode === "direct-route" ? "Frontier" : "Balanced";
  }
  if (qualityRequirement === "high") {
    // High-quality workloads require at least Balanced tier.
    return "Balanced";
  }
  return "Fast & Economical";
}

/**
 * Deterministically classifies a workload by task type and quality requirement
 * into a rule-based routing category, complexity profile, and traffic split.
 */
export function classifyWorkload(
  workload: Pick<RoutingWorkloadInput, "taskType" | "qualityRequirement">
): WorkloadRoutingClassification {
  const routingCategory = TASK_TO_ROUTING_CATEGORY[workload.taskType];
  const complexityProfile = CATEGORY_BASE_COMPLEXITY[routingCategory];
  const routedSharePct =
    ROUTED_SHARE_MATRIX[routingCategory][workload.qualityRequirement];
  const primaryFallbackSharePct = 100 - routedSharePct;
  const routingMode: RoutingStrategyMode =
    routedSharePct === 100 ? "direct-route" : "tiered-split";
  const minCandidateTier = resolveMinCandidateTier(
    workload.qualityRequirement,
    routingMode
  );

  const classificationRationale =
    routingMode === "direct-route"
      ? `Classified as "${routingCategory}" (${complexityProfile} complexity, ${workload.qualityRequirement} quality), eligible for 100% direct routing to a verified ${minCandidateTier}+ model.`
      : `Classified as "${routingCategory}" (${complexityProfile} complexity, ${workload.qualityRequirement} quality). Rule-based tiered routing shifts ${routedSharePct}% of routine traffic to a ${minCandidateTier}+ model while keeping ${primaryFallbackSharePct}% on the primary escalation model.`;

  return {
    taskType: workload.taskType,
    routingCategory,
    complexityProfile,
    routingMode,
    routedSharePct,
    primaryFallbackSharePct,
    minCandidateTier,
    classificationRationale,
  };
}
