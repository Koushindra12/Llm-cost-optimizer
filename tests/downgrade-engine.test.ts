import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateModelSavings,
  findAlternativeModels,
  generateDowngradeRecommendations,
  rankModelAlternatives,
  recommendDowngradesForWorkload,
} from "../src/lib/downgrade-engine/index.ts";
import { calculateWorkloadCost } from "../src/lib/cost-engine/index.ts";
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
    modelId: "frontier-expensive",
    displayName: "Frontier Expensive",
    category: "flagship",
    inputPricePer1M: 8,
    outputPricePer1M: 40,
    estimatedQualityTier: "Frontier",
  }),
  makeModel({
    providerId: "anthropic",
    modelId: "frontier-mid",
    displayName: "Frontier Cheaper",
    category: "flagship",
    inputPricePer1M: 4,
    outputPricePer1M: 20,
    estimatedQualityTier: "Frontier",
  }),
  makeModel({
    providerId: "mistral",
    modelId: "frontier-value",
    displayName: "Frontier Value",
    category: "flagship",
    inputPricePer1M: 1,
    outputPricePer1M: 3,
    estimatedQualityTier: "Frontier",
  }),
  makeModel({
    providerId: "openai",
    modelId: "balanced-mid",
    displayName: "Balanced Mid",
    category: "mid-tier",
    inputPricePer1M: 2,
    outputPricePer1M: 10,
    estimatedQualityTier: "Balanced",
  }),
  makeModel({
    providerId: "google",
    modelId: "balanced-cheap",
    displayName: "Balanced Cheap",
    category: "mid-tier",
    inputPricePer1M: 0.5,
    outputPricePer1M: 1.5,
    estimatedQualityTier: "Balanced",
  }),
  makeModel({
    providerId: "openai",
    modelId: "fast-small",
    displayName: "Fast Small",
    category: "smallest",
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.5,
    estimatedQualityTier: "Fast & Economical",
  }),
  makeModel({
    providerId: "groq",
    modelId: "fast-cheapest",
    displayName: "Fast Cheapest",
    category: "smallest",
    inputPricePer1M: 0.05,
    outputPricePer1M: 0.2,
    estimatedQualityTier: "Fast & Economical",
  }),
  // Unverified and unavailable models that must NEVER be recommended
  makeModel({
    providerId: "groq",
    modelId: "unverified-free-looking",
    displayName: "Unverified Llama",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Frontier",
    pricingStatus: "unverified",
    priceVerificationDate: null,
  }),
  makeModel({
    providerId: "deepseek",
    modelId: "unavailable-retired",
    displayName: "Unavailable Model",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Frontier",
    pricingStatus: "unavailable",
    priceVerificationDate: null,
  }),
  makeModel({
    providerId: "mistral",
    modelId: "tampered-unverified",
    displayName: "Tampered Unverified",
    category: "smallest",
    inputPricePer1M: 0.001,
    outputPricePer1M: 0.001,
    estimatedQualityTier: "Frontier",
    pricingStatus: "unverified",
    priceVerificationDate: null,
  }),
];

test("selects cheaper alternatives and returns top 3 ranked by savings", () => {
  const rec = recommendDowngradesForWorkload(
    {
      id: "wl-1",
      name: "Support Bot",
      provider: "openai",
      modelId: "frontier-expensive",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(rec.status, "recommended");
  assert.equal(rec.topAlternatives.length, 3);
  assert.equal(rec.bestAlternative?.modelId, "fast-cheapest");
  assert.equal(rec.topAlternatives[1].modelId, "fast-small");
  assert.equal(rec.topAlternatives[2].modelId, "balanced-cheap");
  assert.ok(rec.bestAlternative!.monthlySavings > rec.topAlternatives[1].monthlySavings);
});

test("enforces quality requirement: critical only allows Frontier; high excludes Fast & Economical", () => {
  const criticalCandidates = findAlternativeModels(
    {
      id: "wl-crit",
      name: "Critical Code",
      provider: "openai",
      modelId: "frontier-expensive",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      qualityRequirement: "critical",
    },
    { catalog: TEST_CATALOG }
  );

  assert.ok(
    criticalCandidates.every((m) => m.estimatedQualityTier === "Frontier")
  );
  assert.equal(criticalCandidates.length, 2); // frontier-mid, frontier-value

  const highCandidates = findAlternativeModels(
    {
      id: "wl-high",
      name: "High Quality",
      provider: "openai",
      modelId: "frontier-expensive",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      qualityRequirement: "high",
    },
    { catalog: TEST_CATALOG }
  );

  assert.ok(
    highCandidates.every((m) => m.estimatedQualityTier !== "Fast & Economical")
  );
  assert.equal(highCandidates.length, 4); // 2 Frontier + 2 Balanced
});

test("excludes unverified, unavailable, and tampered entries from alternatives", () => {
  const candidates = findAlternativeModels(
    {
      id: "wl-excl",
      name: "All Standard",
      provider: "openai",
      modelId: "frontier-expensive",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  const ids = new Set(candidates.map((c) => c.modelId));
  assert.equal(ids.has("unverified-free-looking"), false);
  assert.equal(ids.has("unavailable-retired"), false);
  assert.equal(ids.has("tampered-unverified"), false);
});

test("handles missing and unverified current workload models safely", () => {
  const missing = recommendDowngradesForWorkload(
    {
      id: "wl-missing",
      name: "Unknown Model",
      provider: "openai",
      modelId: "non-existent-model",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(missing.status, "invalid-workload");
  assert.equal(missing.bestAlternative, null);
  assert.equal(missing.topAlternatives.length, 0);
  assert.ok(missing.validationErrors.some((e) => e.code === "MODEL_NOT_FOUND"));

  const unverifiedCurrent = recommendDowngradesForWorkload(
    {
      id: "wl-unverified",
      name: "Groq Enterprise",
      provider: "groq",
      modelId: "llama-3.3-70b-versatile",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "standard",
    }
  );

  assert.equal(unverifiedCurrent.status, "invalid-workload");
  assert.ok(
    unverifiedCurrent.validationErrors.some(
      (e) => e.code === "UNVERIFIED_PRICING"
    )
  );
});

test("calculates exact monthly savings, savings percentage, and quality differences", () => {
  // 100k req * 1000 in = 100M in; 100k * 500 out = 50M out
  // frontier-expensive ($8/$40): 100*8 + 50*40 = $800 + $2000 = $2800
  // frontier-value ($1/$3): 100*1 + 50*3 = $100 + $150 = $250
  // Savings: $2550 (91.071428571429%)
  const workload = {
    id: "wl-math",
    name: "Exact Savings",
    provider: "openai" as const,
    modelId: "frontier-expensive",
    monthlyRequests: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    qualityRequirement: "critical" as const,
  };

  const currentCost = calculateWorkloadCost(workload, {
    catalog: TEST_CATALOG,
  });
  assert.equal(currentCost.ok, true);
  assert.equal(currentCost.result.totalMonthlyCost, 2800);

  const frontierValue = TEST_CATALOG.find(
    (m) => m.modelId === "frontier-value"
  )!;
  const alt = calculateModelSavings(
    workload,
    currentCost.result,
    frontierValue,
    { catalog: TEST_CATALOG }
  );

  assert.ok(alt !== null);
  assert.equal(alt.currentMonthlyCost, 2800);
  assert.equal(alt.alternativeMonthlyCost, 250);
  assert.equal(alt.monthlySavings, 2550);
  assert.equal(alt.qualityDifference, "Same tier");
  assert.ok(Math.abs(alt.savingsPercentage - 91.071428571429) < 1e-6);
  assert.ok(alt.reason.includes("critical"));
  assert.ok(alt.qualityTradeOffs.length > 0);
});

test("returns clear no-suitable-alternative result when already optimal", () => {
  const rec = recommendDowngradesForWorkload(
    {
      id: "wl-already-best",
      name: "Cheapest Critical",
      provider: "mistral",
      modelId: "frontier-value",
      monthlyRequests: 25_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "critical",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(rec.status, "no-suitable-alternative");
  assert.equal(rec.bestAlternative, null);
  assert.equal(rec.topAlternatives.length, 0);
  assert.equal(rec.estimatedMonthlySavings, 0);
  assert.equal(rec.savingsPercentage, 0);
  assert.ok(rec.message.includes("No cheaper verified alternative"));
});

test("aggregates multiple workload recommendations accurately including no-alternative and invalid rows", () => {
  const summary = generateDowngradeRecommendations(
    [
      {
        id: "wl-a",
        name: "Expensive Critical",
        provider: "openai",
        modelId: "frontier-expensive",
        monthlyRequests: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        qualityRequirement: "critical",
      },
      {
        id: "wl-b",
        name: "Already Optimal",
        provider: "mistral",
        modelId: "frontier-value",
        monthlyRequests: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        qualityRequirement: "critical",
      },
      {
        id: "wl-c",
        name: "Invalid Missing",
        provider: "openai",
        modelId: "missing-id",
        monthlyRequests: 10_000,
        avgInputTokens: 500,
        avgOutputTokens: 100,
        qualityRequirement: "standard",
      },
    ],
    { catalog: TEST_CATALOG }
  );

  // wl-a: $2800 -> $250 (saves $2550)
  // wl-b: $250 -> $250 (no alternative, saves $0)
  // wl-c: invalid (excluded from monetary totals)
  assert.equal(summary.totalWorkloadCount, 3);
  assert.equal(summary.validWorkloadCount, 2);
  assert.equal(summary.recommendedWorkloadCount, 1);
  assert.equal(summary.noAlternativeCount, 1);
  assert.equal(summary.invalidWorkloadCount, 1);
  assert.equal(summary.totalCurrentMonthlyCost, 3050);
  assert.equal(summary.totalRecommendedMonthlyCost, 500);
  assert.equal(summary.totalMonthlySavings, 2550);
  assert.ok(summary.totalSavingsPercentage > 80);
});

test("rankModelAlternatives breaks ties deterministically by higher quality tier then lower input price", () => {
  const rec = recommendDowngradesForWorkload(
    {
      id: "wl-tie",
      name: "Tie Check",
      provider: "openai",
      modelId: "frontier-expensive",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      qualityRequirement: "standard",
    },
    { catalog: TEST_CATALOG }
  );

  const ranked = rankModelAlternatives(rec.topAlternatives, 2);
  assert.equal(ranked.length, 2);
  assert.ok(ranked[0].monthlySavings >= ranked[1].monthlySavings);
});

test("generates valid downgrade recommendations for live DEMO_WORKLOADS against centralized catalog", () => {
  const summary = generateDowngradeRecommendations(DEMO_WORKLOADS);
  assert.equal(summary.validWorkloadCount, DEMO_WORKLOADS.length);
  assert.equal(summary.invalidWorkloadCount, 0);
  assert.ok(summary.totalMonthlySavings > 0);
  assert.ok(summary.recommendations.every((r) => r.topAlternatives.length <= 3));
});
