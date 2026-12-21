import { MOCK_MODELS, PROVIDERS, getModelById } from "@/data/models";
import {
  calculateBaseMonthlyCost,
  calculateEffectiveCostWithLevers,
  canModelSatisfyRequirement,
} from "@/lib/calculations";
import type {
  CostAnalysisSummary,
  ModelComparisonOption,
  MonthlyProjectionPoint,
  OptimizationBreakdownItem,
  OptimizationMethodId,
  OptimizationRecommendationDetail,
  WorkloadAnalysis,
} from "@/types/analysis";
import type { ModelSpec } from "@/types/pricing";
import type { ProviderId, WorkloadItem } from "@/types/workload";

const MONTH_LABELS = ["M1", "M2", "M3", "M4", "M5", "M6"];

function pickRecommendedModel(
  workload: WorkloadItem,
  currentModel: ModelSpec
): {
  recommendedModel: ModelSpec;
  smartRoutingTarget?: ModelSpec;
} {
  const currentCost = calculateBaseMonthlyCost(workload, currentModel);

  // Candidates that satisfy the quality requirement
  const eligible = MOCK_MODELS.filter((m) =>
    canModelSatisfyRequirement(m, workload.qualityRequirement)
  );

  // Sort by lowest monthly cost while favoring task strength fit
  const scored = eligible
    .map((m) => {
      const cost = calculateBaseMonthlyCost(workload, m);
      const strengthBonus = m.strengths.includes(workload.taskType) ? 0.92 : 1;
      return { model: m, cost, weightedScore: cost * strengthBonus };
    })
    .sort((a, b) => a.weightedScore - b.weightedScore);

  const cheapestFit = scored[0]?.model ?? currentModel;
  const cheapestCost = calculateBaseMonthlyCost(workload, cheapestFit);

  // If quality is critical and current is already frontier, recommend smart routing
  // instead of full model replacement, unless another frontier model is notably cheaper
  if (
    workload.qualityRequirement === "critical" &&
    currentModel.qualityTier === "Frontier"
  ) {
    const fastRoutingTarget = MOCK_MODELS.filter(
      (m) => m.qualityTier !== "Frontier" && m.strengths.includes(workload.taskType)
    ).sort(
      (a, b) =>
        calculateBaseMonthlyCost(workload, a) - calculateBaseMonthlyCost(workload, b)
    )[0];

    // If another frontier model saves >15%, suggest that, otherwise keep current + route
    if (cheapestFit.id !== currentModel.id && cheapestCost < currentCost * 0.85) {
      return {
        recommendedModel: cheapestFit,
        smartRoutingTarget: fastRoutingTarget,
      };
    }

    return {
      recommendedModel: currentModel,
      smartRoutingTarget: fastRoutingTarget,
    };
  }

  // Only recommend switching if it saves at least 12%
  if (cheapestFit.id !== currentModel.id && cheapestCost < currentCost * 0.88) {
    return { recommendedModel: cheapestFit };
  }

  return { recommendedModel: currentModel };
}

function buildTopModelOptions(
  workload: WorkloadItem,
  currentModel: ModelSpec,
  recommendedModel: ModelSpec
): ModelComparisonOption[] {
  const currentCost = calculateBaseMonthlyCost(workload, currentModel);

  const ranked = [...MOCK_MODELS]
    .filter((m) => canModelSatisfyRequirement(m, workload.qualityRequirement))
    .map((m) => {
      const est = calculateBaseMonthlyCost(workload, m);
      const savings = currentCost - est;
      const savingsPct = currentCost > 0 ? (savings / currentCost) * 100 : 0;
      return {
        model: m,
        providerName: PROVIDERS[m.provider].name,
        estimatedMonthlyCost: est,
        monthlySavingsVsCurrent: savings,
        savingsPct,
        isCurrent: m.id === currentModel.id,
        isRecommended: m.id === recommendedModel.id,
        tradeOffs: m.tradeOffSummary,
      };
    })
    .sort((a, b) => a.estimatedMonthlyCost - b.estimatedMonthlyCost);

  // Ensure recommended and current models are represented in the top 3 when helpful
  const top3: ModelComparisonOption[] = [];
  const pushUnique = (item?: ModelComparisonOption) => {
    if (item && !top3.some((x) => x.model.id === item.model.id) && top3.length < 3) {
      top3.push(item);
    }
  };

  pushUnique(ranked.find((r) => r.isRecommended));
  for (const candidate of ranked) {
    if (top3.length >= 3) break;
    pushUnique(candidate);
  }

  return top3;
}

export function analyzeWorkloads(workloads: WorkloadItem[]): CostAnalysisSummary {
  if (workloads.length === 0) {
    return {
      totalCurrentMonthlySpend: 0,
      totalOptimizedMonthlySpend: 0,
      totalMonthlySavings: 0,
      totalAnnualSavings: 0,
      overallSavingsPct: 0,
      breakdownByMethod: [
        {
          method: "model-downgrade",
          label: "Right-Sized Model Selection",
          description: "Matching routine or high-volume tasks to faster, lower-cost tiers.",
          monthlySavings: 0,
          sharePct: 0,
        },
        {
          method: "prompt-caching",
          label: "Prompt Prefix Caching",
          description: "Reusing static system prompts and shared context across requests.",
          monthlySavings: 0,
          sharePct: 0,
        },
        {
          method: "batch-processing",
          label: "Async Batch Processing",
          description: "Routing offline and scheduled jobs to 50%-discounted batch queues.",
          monthlySavings: 0,
          sharePct: 0,
        },
        {
          method: "smart-routing",
          label: "Smart Complexity Routing",
          description: "Sending simpler traffic to fast models while reserving frontier models.",
          monthlySavings: 0,
          sharePct: 0,
        },
      ],
      workloadAnalyses: [],
      recommendations: [],
      monthlyProjection: MONTH_LABELS.map((month) => ({
        month,
        currentSpend: 0,
        optimizedSpend: 0,
        cumulativeSavings: 0,
      })),
      providerSpend: [],
    };
  }

  const totalMethodSavings: Record<OptimizationMethodId, number> = {
    "model-downgrade": 0,
    "prompt-caching": 0,
    "batch-processing": 0,
    "smart-routing": 0,
  };

  const recommendations: OptimizationRecommendationDetail[] = [];

  const workloadAnalyses: WorkloadAnalysis[] = workloads.map((workload) => {
    const currentModel = getModelById(workload.modelId);
    const currentMonthlyCost = calculateBaseMonthlyCost(workload, currentModel);

    const { recommendedModel, smartRoutingTarget } = pickRecommendedModel(
      workload,
      currentModel
    );

    const recommendedBaseCost = calculateBaseMonthlyCost(
      workload,
      recommendedModel
    );
    const downgradeSavings = Math.max(currentMonthlyCost - recommendedBaseCost, 0);

    const levers = calculateEffectiveCostWithLevers(workload, recommendedModel, {
      applyCaching: true,
      applyBatch: true,
      smartRoutingBlendModel: smartRoutingTarget,
    });

    const methodSavings: Record<OptimizationMethodId, number> = {
      "model-downgrade": downgradeSavings,
      "prompt-caching": levers.cachingSavings,
      "batch-processing": levers.batchSavings,
      "smart-routing": levers.routingSavings,
    };

    (Object.keys(methodSavings) as OptimizationMethodId[]).forEach((key) => {
      totalMethodSavings[key] += methodSavings[key];
    });

    const optimizedMonthlyCost = levers.finalCost;
    const monthlySavings = Math.max(currentMonthlyCost - optimizedMonthlyCost, 0);
    const savingsPct =
      currentMonthlyCost > 0 ? (monthlySavings / currentMonthlyCost) * 100 : 0;

    const appliedMethods: OptimizationMethodId[] = [];
    if (downgradeSavings > 1) appliedMethods.push("model-downgrade");
    if (levers.routingSavings > 1) appliedMethods.push("smart-routing");
    if (levers.cachingSavings > 1) appliedMethods.push("prompt-caching");
    if (levers.batchSavings > 1) appliedMethods.push("batch-processing");

    // Build reason string
    const reasonParts: string[] = [];
    if (recommendedModel.id !== currentModel.id) {
      reasonParts.push(
        `Switch from ${currentModel.name} to ${recommendedModel.name} for ${workload.qualityRequirement} quality tier`
      );
    }
    if (levers.routingSavings > 1 && smartRoutingTarget) {
      reasonParts.push(
        `route ~45% simpler queries to ${smartRoutingTarget.name}`
      );
    }
    if (levers.cachingSavings > 1) {
      reasonParts.push(
        `enable prefix caching (${workload.repeatedPrefixPct}% repeated input)`
      );
    }
    if (levers.batchSavings > 1) {
      reasonParts.push(
        `move ${workload.batchEligiblePct}% async traffic to batch API`
      );
    }

    const recommendationReason =
      reasonParts.length > 0
        ? reasonParts.join("; ") + "."
        : "Current configuration is already well aligned with quality and cost targets.";

    // Detailed recommendations per lever
    if (downgradeSavings > 5 && recommendedModel.id !== currentModel.id) {
      recommendations.push({
        id: `${workload.id}-downgrade`,
        workloadId: workload.id,
        workloadName: workload.name,
        method: "model-downgrade",
        methodLabel: "Right-Sized Model Selection",
        currentConfig: `${PROVIDERS[currentModel.provider].name} · ${currentModel.name}`,
        suggestedConfig: `${PROVIDERS[recommendedModel.provider].name} · ${recommendedModel.name}`,
        estimatedMonthlySavings: downgradeSavings,
        estimatedAnnualSavings: downgradeSavings * 12,
        qualityTradeOff:
          workload.qualityRequirement === "standard" ? "Minimal" : "Low",
        confidenceLabel: "Illustrative Estimate",
        summaryReason: `${recommendedModel.name} satisfies ${workload.qualityRequirement}-tier quality requirements for ${workload.taskType} at substantially lower token rates.`,
        technicalExplanation:
          `At ${workload.monthlyRequests.toLocaleString()} requests/month averaging ${workload.avgInputTokens} input and ${workload.avgOutputTokens} output tokens, moving from ${currentModel.name} ($${currentModel.inputPricePer1M}/1M in, $${currentModel.outputPricePer1M}/1M out) to ${recommendedModel.name} ($${recommendedModel.inputPricePer1M}/1M in, $${recommendedModel.outputPricePer1M}/1M out) reduces base token spend without altering prompt structure.`,
        implementationSteps: [
          "Run an offline eval across 100–200 representative production prompts.",
          "Shadow-test the target model on 10% of traffic behind a feature flag.",
          "Monitor output schema validity and fallback triggers before full cutover.",
        ],
        caveats: [
          "Verify edge-case instruction adherence on multi-step or ambiguous inputs.",
          "Tokenization differences between providers can shift token counts by ±8%.",
        ],
      });
    }

    if (levers.routingSavings > 5 && smartRoutingTarget) {
      recommendations.push({
        id: `${workload.id}-routing`,
        workloadId: workload.id,
        workloadName: workload.name,
        method: "smart-routing",
        methodLabel: "Smart Complexity Routing",
        currentConfig: `100% traffic on ${recommendedModel.name}`,
        suggestedConfig: `55% ${recommendedModel.name} / 45% ${smartRoutingTarget.name}`,
        estimatedMonthlySavings: levers.routingSavings,
        estimatedAnnualSavings: levers.routingSavings * 12,
        qualityTradeOff: "Low",
        confidenceLabel: "Illustrative Estimate",
        summaryReason: `Critical workloads rarely need frontier reasoning on every call. Routing straightforward requests to ${smartRoutingTarget.name} preserves frontier accuracy where it counts.`,
        technicalExplanation:
          `A lightweight pre-flight classifier (or heuristic based on prompt length, diff size, or intent score) separates routine requests from complex reasoning calls. Modeling a conservative 45% routine split captures meaningful cost reduction while keeping critical paths on ${recommendedModel.name}.`,
        implementationSteps: [
          "Log request complexity signals (token count, tool count, user tier).",
          "Introduce a fast rule-based or classifier router before the LLM gateway.",
          "Escalate low-confidence responses back to the frontier model automatically.",
        ],
        caveats: [
          "Adds ~15–40ms routing overhead if using a secondary classifier.",
          "Actual routine-vs-complex split varies by workload distribution.",
        ],
      });
    }

    if (levers.cachingSavings > 5) {
      recommendations.push({
        id: `${workload.id}-caching`,
        workloadId: workload.id,
        workloadName: workload.name,
        method: "prompt-caching",
        methodLabel: "Prompt Prefix Caching",
        currentConfig: `Uncached prefix (${workload.repeatedPrefixPct}% repeated input)`,
        suggestedConfig: `Cached static prefix on ${recommendedModel.name}`,
        estimatedMonthlySavings: levers.cachingSavings,
        estimatedAnnualSavings: levers.cachingSavings * 12,
        qualityTradeOff: "Minimal",
        confidenceLabel: "Illustrative Estimate",
        summaryReason: `With ${workload.repeatedPrefixPct}% repeated input prefix, caching static system instructions and few-shot context cuts input token billing with zero output change.`,
        technicalExplanation:
          `${recommendedModel.name} supports prompt prefix caching (modeled at ${(recommendedModel.cacheDiscountRatio * 100).toFixed(0)}% discount on cached reads). Restructuring prompts so static instructions, schemas, and reference docs sit strictly at the beginning maximizes cache hit rates.`,
        implementationSteps: [
          "Move dynamic timestamps, user IDs, and retrieved chunks to the end of the prompt.",
          "Ensure static prefix exceeds provider minimum cacheable token threshold.",
          "Group similar tenant or tool-schema requests to keep cache entries warm.",
        ],
        caveats: [
          "Cache TTL windows (typically 5–60 minutes) reduce hit rates on sparse traffic.",
          "Small cache-write premiums may apply on cold prefixes.",
        ],
      });
    }

    if (levers.batchSavings > 5) {
      recommendations.push({
        id: `${workload.id}-batch`,
        workloadId: workload.id,
        workloadName: workload.name,
        method: "batch-processing",
        methodLabel: "Async Batch Processing",
        currentConfig: `Real-time synchronous API (${workload.batchEligiblePct}% async-ready)`,
        suggestedConfig: `Batch API queue for ${workload.batchEligiblePct}% eligible traffic`,
        estimatedMonthlySavings: levers.batchSavings,
        estimatedAnnualSavings: levers.batchSavings * 12,
        qualityTradeOff: "Minimal",
        confidenceLabel: "Illustrative Estimate",
        summaryReason: `${workload.batchEligiblePct}% of this workload tolerates asynchronous completion, unlocking up to ${(recommendedModel.batchDiscountRatio * 100).toFixed(0)}% batch token discounts with identical model weights.`,
        technicalExplanation:
          `Batch endpoints process queued JSONL jobs within an SLA window (typically up to 24 hours) using the exact same underlying model checkpoint—meaning zero quality regression for scheduled digests, bulk extraction, and offline evaluations.`,
        implementationSteps: [
          "Separate interactive user-facing calls from scheduled or background jobs.",
          "Serialize non-urgent payloads into nightly or hourly batch job manifests.",
          "Add webhook or polling workers to ingest batch outputs.",
        ],
        caveats: [
          "Not suitable for latency-sensitive or interactive chat workflows.",
          "Requires retry handling for partial batch job failures.",
        ],
      });
    }

    return {
      workload,
      currentModel,
      recommendedModel,
      currentMonthlyCost,
      optimizedMonthlyCost,
      monthlySavings,
      savingsPct,
      annualSavings: monthlySavings * 12,
      recommendationReason,
      appliedMethods,
      methodSavings,
      topModelOptions: buildTopModelOptions(
        workload,
        currentModel,
        recommendedModel
      ),
    };
  });

  const totalCurrentMonthlySpend = workloadAnalyses.reduce(
    (sum, item) => sum + item.currentMonthlyCost,
    0
  );
  const totalOptimizedMonthlySpend = workloadAnalyses.reduce(
    (sum, item) => sum + item.optimizedMonthlyCost,
    0
  );
  const totalMonthlySavings = Math.max(
    totalCurrentMonthlySpend - totalOptimizedMonthlySpend,
    0
  );
  const totalAnnualSavings = totalMonthlySavings * 12;
  const overallSavingsPct =
    totalCurrentMonthlySpend > 0
      ? (totalMonthlySavings / totalCurrentMonthlySpend) * 100
      : 0;

  const breakdownByMethod: OptimizationBreakdownItem[] = [
    {
      method: "model-downgrade",
      label: "Model Downgrade",
      description: "Right-sizing routine workloads to fast/balanced models.",
      monthlySavings: totalMethodSavings["model-downgrade"],
      sharePct:
        totalMonthlySavings > 0
          ? (totalMethodSavings["model-downgrade"] / totalMonthlySavings) * 100
          : 0,
    },
    {
      method: "prompt-caching",
      label: "Prompt Caching",
      description: "Discounted reads on repeated system prompts & context.",
      monthlySavings: totalMethodSavings["prompt-caching"],
      sharePct:
        totalMonthlySavings > 0
          ? (totalMethodSavings["prompt-caching"] / totalMonthlySavings) * 100
          : 0,
    },
    {
      method: "batch-processing",
      label: "Batch Processing",
      description: "Async queue pricing for non-real-time pipelines.",
      monthlySavings: totalMethodSavings["batch-processing"],
      sharePct:
        totalMonthlySavings > 0
          ? (totalMethodSavings["batch-processing"] / totalMonthlySavings) * 100
          : 0,
    },
    {
      method: "smart-routing",
      label: "Smart Routing",
      description: "Tiered routing for mixed-complexity critical flows.",
      monthlySavings: totalMethodSavings["smart-routing"],
      sharePct:
        totalMonthlySavings > 0
          ? (totalMethodSavings["smart-routing"] / totalMonthlySavings) * 100
          : 0,
    },
  ];

  // 6-month illustrative projection assuming modest 4% MoM volume growth
  const monthlyProjection: MonthlyProjectionPoint[] = MONTH_LABELS.map(
    (month, idx) => {
      const growthFactor = Math.pow(1.04, idx);
      const currentSpend = totalCurrentMonthlySpend * growthFactor;
      const optimizedSpend = totalOptimizedMonthlySpend * growthFactor;
      const prevCumulative = idx === 0 ? 0 : 0;
      void prevCumulative;
      return {
        month,
        currentSpend: Math.round(currentSpend),
        optimizedSpend: Math.round(optimizedSpend),
        cumulativeSavings: Math.round(
          Array.from({ length: idx + 1 }).reduce<number>(
            (acc, _, stepIdx) =>
              acc + totalMonthlySavings * Math.pow(1.04, stepIdx),
            0
          )
        ),
      };
    }
  );

  // Spend by provider
  const providerMap = new Map<
    ProviderId,
    { currentSpend: number; optimizedSpend: number }
  >();
  for (const wa of workloadAnalyses) {
    const cur = providerMap.get(wa.currentModel.provider) ?? {
      currentSpend: 0,
      optimizedSpend: 0,
    };
    cur.currentSpend += wa.currentMonthlyCost;
    providerMap.set(wa.currentModel.provider, cur);

    const opt = providerMap.get(wa.recommendedModel.provider) ?? {
      currentSpend: 0,
      optimizedSpend: 0,
    };
    opt.optimizedSpend += wa.optimizedMonthlyCost;
    providerMap.set(wa.recommendedModel.provider, opt);
  }

  const providerSpend = Array.from(providerMap.entries()).map(
    ([provider, vals]) => ({
      provider,
      providerName: PROVIDERS[provider].shortName,
      currentSpend: Math.round(vals.currentSpend),
      optimizedSpend: Math.round(vals.optimizedSpend),
    })
  );

  recommendations.sort(
    (a, b) => b.estimatedMonthlySavings - a.estimatedMonthlySavings
  );

  return {
    totalCurrentMonthlySpend,
    totalOptimizedMonthlySpend,
    totalMonthlySavings,
    totalAnnualSavings,
    overallSavingsPct,
    breakdownByMethod,
    workloadAnalyses,
    recommendations,
    monthlyProjection,
    providerSpend,
  };
}
