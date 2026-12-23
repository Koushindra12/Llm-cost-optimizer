import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBatchCost,
  calculateBatchEligibleTokens,
  calculateBatchSavings,
  calculateTotalBatchOptimization,
  evaluateBatchEligibility,
} from "../src/lib/batch-engine/index.ts";
import { DEMO_WORKLOADS } from "../src/data/demo-workloads.ts";
import type { CatalogModelEntry } from "../src/types/pricing.ts";

const TEST_CATALOG: CatalogModelEntry[] = [
  {
    providerId: "openai",
    modelId: "asymmetric-batch-model",
    displayName: "Asymmetric Batch Rate Model",
    category: "mid-tier",
    inputPricePer1M: 2.0,
    outputPricePer1M: 10.0,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://openai.com/api/pricing/",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 128_000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Not tested.",
    },
    batchPricing: {
      supported: true,
      verified: true,
      // Deliberately NOT 50%: 30% off input ($1.40) and 60% off output ($4.00)
      discountPercentage: null,
      batchInputPricePer1M: 1.4,
      batchOutputPricePer1M: 4.0,
      turnaroundWindow: "Up to 24 hours",
      stackableWithCaching: false,
      requestRestrictions: "Max 50,000 requests per batch manifest.",
      summary: "Asymmetric verified batch rates: $1.40 in / $4.00 out.",
    },
  },
  {
    providerId: "deepseek",
    modelId: "no-batch-model",
    displayName: "Unsupported Batch Model",
    category: "mid-tier",
    inputPricePer1M: 0.3,
    outputPricePer1M: 1.2,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 1_000_000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Not tested.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "No separate Batch API.",
    },
  },
  {
    providerId: "groq",
    modelId: "unverified-batch-model",
    displayName: "Missing Verified Batch Prices",
    category: "flagship",
    inputPricePer1M: 0.8,
    outputPricePer1M: 4.0,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://groq.com/pricing",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 131_072,
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Not tested.",
    },
    batchPricing: {
      supported: true,
      verified: false,
      discountPercentage: 50,
      batchInputPricePer1M: null,
      batchOutputPricePer1M: null,
      turnaroundWindow: "24h to 7 days",
      stackableWithCaching: false,
      summary: "Batch rates unverified for preview model.",
    },
  },
];

test("zero batch eligibility yields zero savings and keeps all tokens synchronous", () => {
  const res = calculateBatchSavings(
    {
      id: "wl-zero-batch",
      name: "Interactive Chat",
      provider: "openai",
      modelId: "asymmetric-batch-model",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 0,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "zero-batch-eligible");
  assert.equal(res.eligibleBatchRequests, 0);
  assert.equal(res.synchronousRequests, 100_000);
  assert.equal(res.batchInputTokens, 0);
  assert.equal(res.batchOutputTokens, 0);
  assert.equal(res.syncInputTokens, res.totalInputTokens);
  assert.equal(res.syncOutputTokens, res.totalOutputTokens);
  assert.equal(res.optimizedTotalMonthlyCost, res.normalTotalMonthlyCost);
  assert.equal(res.estimatedMonthlySavings, 0);
});

test("full batch eligibility (100%) uses asymmetric verified input/output batch rates without generic 50% assumption", () => {
  // 100,000 req * 1,000 in = 100M in; 100,000 req * 500 out = 50M out
  // Normal: 100 * $2 + 50 * $10 = $200 + $500 = $700
  // Batch (100%): 100 * $1.40 + 50 * $4.00 = $140 + $200 = $340 (NOT $350!)
  // Savings: $700 - $340 = $360 (51.428571428571%)
  const res = calculateBatchSavings(
    {
      id: "wl-full-batch",
      name: "Overnight ETL",
      provider: "openai",
      modelId: "asymmetric-batch-model",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      batchEligiblePct: 100,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "beneficial");
  assert.equal(res.eligibleBatchRequests, 100_000);
  assert.equal(res.synchronousRequests, 0);
  assert.equal(res.syncInputTokens, 0);
  assert.equal(res.syncOutputTokens, 0);
  assert.equal(res.normalTotalMonthlyCost, 700);
  assert.equal(res.batchPortionCost, 340);
  assert.equal(res.syncPortionCost, 0);
  assert.equal(res.optimizedTotalMonthlyCost, 340);
  assert.equal(res.estimatedMonthlySavings, 360);
});

test("partial batch eligibility (40%) partitions tokens cleanly with zero double counting", () => {
  // 100,000 req -> 40,000 batch + 60,000 sync
  // Normal total = $700
  // Sync (60%): $700 * 0.6 = $420
  // Batch (40%): 40M * $1.40 + 20M * $4.00 = $56 + $80 = $136
  // Optimized = $420 + $136 = $556; Savings = $144
  const workload = {
    id: "wl-partial-batch",
    name: "Hybrid Pipeline",
    provider: "openai" as const,
    modelId: "asymmetric-batch-model",
    monthlyRequests: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    batchEligiblePct: 40,
  };

  const tokens = calculateBatchEligibleTokens(workload);
  assert.equal(
    tokens.eligibleBatchRequests + tokens.synchronousRequests,
    tokens.monthlyRequests
  );
  assert.equal(
    tokens.batchInputTokens + tokens.syncInputTokens,
    tokens.totalInputTokens
  );
  assert.equal(
    tokens.batchOutputTokens + tokens.syncOutputTokens,
    tokens.totalOutputTokens
  );

  const cost = calculateBatchCost(tokens, TEST_CATALOG[0]);
  assert.equal(cost.syncPortionCost, 420);
  assert.equal(cost.batchPortionCost, 136);
  assert.equal(cost.optimizedTotalMonthlyCost, 556);

  const savings = calculateBatchSavings(workload, { catalog: TEST_CATALOG });
  assert.equal(savings.status, "beneficial");
  assert.equal(savings.estimatedMonthlySavings, 144);
  assert.equal(savings.optimizedTotalMonthlyCost, 556);
});

test("marks unsupported batch models clearly and applies zero discount", () => {
  const res = calculateBatchSavings(
    {
      id: "wl-unsupported",
      name: "DeepSeek Job",
      provider: "deepseek",
      modelId: "no-batch-model",
      monthlyRequests: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 90,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "unsupported");
  assert.equal(res.estimatedMonthlySavings, 0);
  assert.equal(res.optimizedTotalMonthlyCost, res.normalTotalMonthlyCost);

  // Live catalog DeepSeek V4 Pro also has no Batch API
  const liveDeepSeek = calculateBatchSavings({
    id: "wl-live-deepseek",
    name: "Live DeepSeek",
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    monthlyRequests: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 200,
    batchEligiblePct: 80,
  });
  assert.equal(liveDeepSeek.status, "unsupported");
  assert.equal(liveDeepSeek.estimatedMonthlySavings, 0);
});

test("rejects missing or unverified batch prices without applying a generic 50% discount", () => {
  const res = calculateBatchSavings(
    {
      id: "wl-unverified-batch",
      name: "Qwen Preview",
      provider: "groq",
      modelId: "unverified-batch-model",
      monthlyRequests: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 100,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "unverified-batch-pricing");
  assert.equal(res.estimatedMonthlySavings, 0);
  assert.equal(res.optimizedTotalMonthlyCost, res.normalTotalMonthlyCost);

  // Live catalog qwen/qwen3.8-27b also has unverified batch token rates
  const liveQwen = calculateBatchSavings({
    id: "wl-live-qwen",
    name: "Live Qwen Preview",
    provider: "groq",
    modelId: "qwen/qwen3.8-27b",
    monthlyRequests: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 200,
    batchEligiblePct: 100,
  });
  assert.equal(liveQwen.status, "unverified-batch-pricing");
  assert.equal(liveQwen.estimatedMonthlySavings, 0);
});

test("surfaces provider constraints and interactive task latency advisories", () => {
  const evalResult = evaluateBatchEligibility(
    {
      id: "wl-interactive",
      name: "Live Chat Batch Attempt",
      provider: "openai",
      modelId: "asymmetric-batch-model",
      monthlyRequests: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 50,
      taskType: "customer-support",
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(evalResult.eligible, true);
  assert.equal(evalResult.turnaroundWindow, "Up to 24 hours");
  assert.ok(
    evalResult.constraints.some((c) => c.includes("Latency advisory"))
  );
  assert.ok(
    evalResult.constraints.some((c) => c.includes("Max 50,000 requests"))
  );
});

test("rejects invalid batchEligiblePct inputs cleanly", () => {
  const invalid = calculateBatchSavings(
    {
      id: "wl-bad-pct",
      name: "Bad Batch Pct",
      provider: "openai",
      modelId: "asymmetric-batch-model",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 120,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(invalid.status, "invalid-workload");
  assert.equal(invalid.estimatedMonthlySavings, 0);
});

test("aggregates batch optimization across DEMO_WORKLOADS with exact token conservation", () => {
  const summary = calculateTotalBatchOptimization(DEMO_WORKLOADS);

  assert.equal(summary.totalWorkloadCount, DEMO_WORKLOADS.length);
  assert.equal(summary.invalidWorkloadCount, 0);
  assert.equal(summary.beneficialWorkloadCount, DEMO_WORKLOADS.length);
  assert.ok(summary.totalMonthlyBatchSavings > 0);

  for (const r of summary.results) {
    assert.equal(
      r.batchInputTokens + r.syncInputTokens,
      r.totalInputTokens,
      `Input token conservation failed for ${r.workloadId}`
    );
    assert.equal(
      r.batchOutputTokens + r.syncOutputTokens,
      r.totalOutputTokens,
      `Output token conservation failed for ${r.workloadId}`
    );
  }
});
