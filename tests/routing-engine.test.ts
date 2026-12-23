import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateRoutingSavings,
  classifyWorkload,
  evaluateRoutingCandidates,
  generateRoutingRecommendations,
  rankRoutingCandidates,
} from "../src/lib/routing-engine/index.ts";
import { DEMO_WORKLOADS } from "../src/data/demo-workloads.ts";
import type { CatalogModelEntry } from "../src/types/pricing.ts";

function makeModel(
  overrides: Partial<CatalogModelEntry> &
    Pick<
      CatalogModelEntry,
      | "providerId"
      | "modelId"
      | "displayName"
      | "category"
      | "inputPricePer1M"
      | "outputPricePer1M"
      | "estimatedQualityTier"
    >
): CatalogModelEntry {
  return {
    currency: "USD",
    officialPricingSourceUrl: "https://openai.com/api/pricing/",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 128000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Not tested.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not tested.",
    },
    ...overrides,
  };
}

const TEST_CATALOG: CatalogModelEntry[] = [
  makeModel({
    providerId: "openai",
    modelId: "frontier-main",
    displayName: "Frontier Main",
    category: "flagship",
    inputPricePer1M: 8,
    outputPricePer1M: 40,
    estimatedQualityTier: "Frontier",
  }),
  makeModel({
    providerId: "anthropic",
    modelId: "balanced-router-target",
    displayName: "Balanced Target",
    category: "mid-tier",
    inputPricePer1M: 2,
    outputPricePer1M: 10,
    estimatedQualityTier: "Balanced",
  }),
  makeModel({
    providerId: "groq",
    modelId: "fast-classifier",
    displayName: "Fast Classifier",
    category: "smallest",
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.5,
    estimatedQualityTier: "Fast & Economical",
    contextWindowTokens: 32000,
  }),
  makeModel({
    providerId: "groq",
    modelId: "unverified-model",
    displayName: "Unverified Model",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Frontier",
    pricingStatus: "unverified",
    priceVerificationDate: null,
  }),
  makeModel({
    providerId: "deepseek",
    modelId: "unavailable-model",
    displayName: "Unavailable Model",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Frontier",
    pricingStatus: "unavailable",
    priceVerificationDate: null,
  }),
];

test("classifies supported task types into deterministic routing profiles", () => {
  const clf = classifyWorkload({
    taskType: "classification",
    qualityRequirement: "standard",
  });
  assert.equal(clf.routingCategory, "classification");
  assert.equal(clf.complexityProfile, "routine");
  assert.equal(clf.routingMode, "direct-route");
  assert.equal(clf.routedSharePct, 100);
  assert.equal(clf.primaryFallbackSharePct, 0);

  const reasoning = classifyWorkload({
    taskType: "agent-reasoning",
    qualityRequirement: "critical",
  });
  assert.equal(reasoning.routingCategory, "complex-reasoning");
  assert.equal(reasoning.complexityProfile, "complex");
  assert.equal(reasoning.routingMode, "tiered-split");
  assert.equal(reasoning.routedSharePct, 35);
  assert.equal(reasoning.primaryFallbackSharePct, 65);
  assert.equal(reasoning.minCandidateTier, "Balanced");

  const coding = classifyWorkload({
    taskType: "code-generation",
    qualityRequirement: "high",
  });
  assert.equal(coding.routingCategory, "coding");
  assert.equal(coding.routedSharePct, 55);

  const support = classifyWorkload({
    taskType: "customer-support",
    qualityRequirement: "high",
  });
  assert.equal(support.routingCategory, "customer-support");
  assert.equal(support.routedSharePct, 65);

  const extraction = classifyWorkload({
    taskType: "data-extraction",
    qualityRequirement: "standard",
  });
  assert.equal(extraction.routingCategory, "extraction");
  assert.equal(extraction.routedSharePct, 100);

  const summary = classifyWorkload({
    taskType: "summarization",
    qualityRequirement: "standard",
  });
  assert.equal(summary.routingCategory, "summarization");
  assert.equal(summary.routedSharePct, 100);
});

test("classification routing recommends 100% direct route to fast verified model with exact cost math", () => {
  // 100,000 req * 1,000 in = 100M in; 100,000 req * 100 out = 10M out
  // frontier-main ($8/$40): 100*8 + 10*40 = $800 + $400 = $1200
  // fast-classifier ($0.10/$0.50): 100*0.1 + 10*0.5 = $10 + $5 = $15
  // Savings: $1185 (98.75%)
  const res = calculateRoutingSavings(
    {
      id: "wl-clf",
      name: "Ticket Tagging",
      provider: "openai",
      modelId: "frontier-main",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "classification",
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "recommended");
  assert.equal(res.recommendedCandidate?.modelId, "fast-classifier");
  assert.equal(res.currentMonthlyCost, 1200);
  assert.equal(res.routedMonthlyCost, 15);
  assert.equal(res.estimatedMonthlySavings, 1185);
  assert.equal(res.savingsPercentage, 98.75);
  assert.ok(
    res.recommendedCandidate!.qualityAndPerformanceTradeOffs.includes(
      "do not assume equivalent quality"
    )
  );
});

test("reasoning workload routing enforces quality constraints and computes tiered split cost", () => {
  // agent-reasoning + critical => 35% routine routed to Balanced+, 65% retained on Frontier primary
  // Fast & Economical (fast-classifier) MUST be excluded!
  // 100,000 req * 1,000 in = 100M in; 100,000 req * 100 out = 10M out
  // Current (frontier-main $8/$40): $1,200
  // Candidate full cost (balanced-router-target $2/$10): 100*2 + 10*10 = $300
  // Blended (35% * $300 + 65% * $1,200) = $105 + $780 = $885
  // Savings = $1,200 - $885 = $315 (26.25%)
  const res = calculateRoutingSavings(
    {
      id: "wl-reason",
      name: "Agent Planner",
      provider: "openai",
      modelId: "frontier-main",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "agent-reasoning",
      qualityRequirement: "critical",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "recommended");
  assert.equal(res.topCandidates.length, 1);
  assert.equal(res.recommendedCandidate?.modelId, "balanced-router-target");
  assert.ok(
    res.topCandidates.every(
      (c) => c.estimatedQualityTier !== "Fast & Economical"
    )
  );
  assert.equal(res.currentMonthlyCost, 1200);
  assert.equal(res.routedMonthlyCost, 885);
  assert.equal(res.estimatedMonthlySavings, 315);
  assert.equal(res.savingsPercentage, 26.25);
  assert.ok(res.fallbackPlan.includes("65%"));
});

test("excludes candidates whose context window is smaller than workload token size", () => {
  const clf = classifyWorkload({
    taskType: "summarization",
    qualityRequirement: "standard",
  });
  // 40,000 tokens per request exceeds fast-classifier's 32,000 context window
  const candidates = evaluateRoutingCandidates(
    {
      id: "wl-long",
      name: "Long Doc",
      provider: "openai",
      modelId: "frontier-main",
      monthlyRequests: 10_000,
      avgInputTokens: 35_000,
      avgOutputTokens: 5_000,
      taskType: "summarization",
      qualityRequirement: "standard",
    },
    clf,
    { catalog: TEST_CATALOG }
  );

  assert.equal(
    candidates.some((c) => c.modelId === "fast-classifier"),
    false
  );
  assert.equal(
    candidates.some((c) => c.modelId === "balanced-router-target"),
    true
  );
});

test("excludes unverified and unavailable models and handles missing current model pricing", () => {
  const clf = classifyWorkload({
    taskType: "classification",
    qualityRequirement: "standard",
  });
  const candidates = evaluateRoutingCandidates(
    {
      id: "wl-valid",
      name: "Valid",
      provider: "openai",
      modelId: "frontier-main",
      monthlyRequests: 10_000,
      avgInputTokens: 500,
      avgOutputTokens: 100,
      taskType: "classification",
      qualityRequirement: "standard",
    },
    clf,
    { catalog: TEST_CATALOG }
  );

  const ids = new Set(candidates.map((c) => c.modelId));
  assert.equal(ids.has("unverified-model"), false);
  assert.equal(ids.has("unavailable-model"), false);

  const missingCurrent = calculateRoutingSavings(
    {
      id: "wl-missing",
      name: "Missing Current",
      provider: "openai",
      modelId: "unknown-model",
      monthlyRequests: 10_000,
      avgInputTokens: 500,
      avgOutputTokens: 100,
      taskType: "classification",
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(missingCurrent.status, "invalid-workload");
  assert.equal(missingCurrent.estimatedMonthlySavings, 0);

  const unverifiedCurrent = calculateRoutingSavings({
    id: "wl-unverified-current",
    name: "Groq Enterprise",
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    monthlyRequests: 10_000,
    avgInputTokens: 500,
    avgOutputTokens: 100,
    taskType: "classification",
    qualityRequirement: "standard",
  });
  assert.equal(unverifiedCurrent.status, "invalid-workload");
  assert.ok(
    unverifiedCurrent.validationErrors.some(
      (e) => e.code === "UNVERIFIED_PRICING"
    )
  );
});

test("returns safe fallback when no suitable cheaper candidate exists", () => {
  const res = calculateRoutingSavings(
    {
      id: "wl-already-cheapest",
      name: "Already Fast Classifier",
      provider: "groq",
      modelId: "fast-classifier",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "classification",
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "no-suitable-candidate");
  assert.equal(res.recommendedCandidate, null);
  assert.equal(res.fallbackModel?.modelId, "fast-classifier");
  assert.equal(res.routedMonthlyCost, res.currentMonthlyCost);
  assert.equal(res.estimatedMonthlySavings, 0);
  assert.ok(res.fallbackPlan.includes("Safe fallback"));
});

test("rankRoutingCandidates sorts deterministically and caps to top 3", () => {
  const clf = classifyWorkload({
    taskType: "classification",
    qualityRequirement: "standard",
  });
  const candidates = evaluateRoutingCandidates(
    {
      id: "wl-rank",
      name: "Rank Check",
      provider: "openai",
      modelId: "frontier-main",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "classification",
      qualityRequirement: "standard",
    },
    clf,
    { catalog: TEST_CATALOG }
  );
  const ranked = rankRoutingCandidates(candidates, 3);
  assert.ok(ranked.length <= 3);
  assert.ok(ranked[0].monthlySavings >= ranked[1].monthlySavings);
});

test("generates valid smart routing recommendations for live DEMO_WORKLOADS", () => {
  const summary = generateRoutingRecommendations(DEMO_WORKLOADS);
  assert.equal(summary.totalWorkloadCount, DEMO_WORKLOADS.length);
  assert.equal(summary.invalidWorkloadCount, 0);
  assert.ok(summary.totalMonthlyRoutingSavings > 0);
  assert.ok(summary.results.every((r) => r.fallbackModel !== null));
});
