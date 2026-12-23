import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateTotalPromptCachingOptimization,
  calculateWorkloadPromptCaching,
} from "../src/lib/caching-engine/index.ts";
import { DEMO_WORKLOADS } from "../src/data/demo-workloads.ts";
import type { CatalogModelEntry } from "../src/types/pricing.ts";

const TEST_CATALOG: CatalogModelEntry[] = [
  {
    providerId: "anthropic",
    modelId: "cache-ttl-model",
    displayName: "Anthropic Cache TTL Test Model",
    category: "mid-tier",
    inputPricePer1M: 2.0,
    outputPricePer1M: 10.0,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://www.anthropic.com/pricing",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 1_000_000,
    promptCaching: {
      supported: true,
      verified: true,
      mechanism: "ttl-write-and-read",
      cachedInputPricePer1M: 0.1,
      minCacheableTokens: 512,
      defaultTtlMinutes: 5,
      defaultTtlLabel: "5m ephemeral",
      cacheWriteMultiplier: 1.25,
      extendedTtlMinutes: 60,
      extendedTtlLabel: "1h extended",
      extendedCacheWriteMultiplier: 2.0,
      summary: "Min 512 tokens, 1.25x write, $0.10/1M read.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not used in Task 4.",
    },
  },
  {
    providerId: "mistral",
    modelId: "no-cache-model",
    displayName: "Unsupported Cache Model",
    category: "mid-tier",
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://docs.mistral.ai/getting-started/pricing/",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 128_000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Prompt caching not supported.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not used in Task 4.",
    },
  },
  {
    providerId: "google",
    modelId: "unverified-cache-price-model",
    displayName: "Missing Cache Rate Model",
    category: "smallest",
    inputPricePer1M: 0.3,
    outputPricePer1M: 2.5,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 1_000_000,
    promptCaching: {
      supported: true,
      verified: false,
      mechanism: "implicit-and-explicit",
      cachedInputPricePer1M: null,
      minCacheableTokens: 4096,
      defaultTtlMinutes: 5,
      defaultTtlLabel: "5m minimum",
      cacheWriteMultiplier: 1.0,
      summary: "Cache price not verified.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not used in Task 4.",
    },
  },
];

test("zero repeated tokens yields zero caching savings and leaves input cost unchanged", () => {
  const res = calculateWorkloadPromptCaching(
    {
      id: "wl-zero",
      name: "Zero Repeated",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 100_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 400,
      repeatedPrefixPct: 0,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "zero-repeated-tokens");
  assert.equal(res.cacheableInputTokens, 0);
  assert.equal(res.cacheWriteTokens, 0);
  assert.equal(res.cacheReadTokens, 0);
  assert.equal(res.nonCacheableInputTokens, res.totalInputTokens);
  assert.equal(res.optimizedInputCost, res.normalInputCost);
  assert.equal(res.estimatedMonthlySavings, 0);
});

test("full repeated tokens (100%) splits strictly between write and read with no double counting", () => {
  // 100,000 req * 1,000 in = 100,000,000 tokens
  // Normal input cost at $2/1M = $200
  // Override write fraction = 10% (0.1) -> 10M write tokens, 90M read tokens
  // Write cost = 10M * ($2 * 1.25 = $2.50/1M) = $25 (overhead = $5)
  // Read cost = 90M * $0.10/1M = $9
  // Non-cacheable = 0
  // Optimized input cost = $25 + $9 = $34; savings = $200 - $34 = $166
  const res = calculateWorkloadPromptCaching(
    {
      id: "wl-full",
      name: "Full Repeated",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      repeatedPrefixPct: 100,
    },
    { catalog: TEST_CATALOG, cacheWriteFractionOverride: 0.1 }
  );

  assert.equal(res.status, "beneficial");
  assert.equal(res.totalInputTokens, 100_000_000);
  assert.equal(res.nonCacheableInputTokens, 0);
  assert.equal(res.cacheableInputTokens, 100_000_000);
  assert.equal(res.cacheWriteTokens, 10_000_000);
  assert.equal(res.cacheReadTokens, 90_000_000);
  assert.equal(
    res.nonCacheableInputTokens + res.cacheWriteTokens + res.cacheReadTokens,
    res.totalInputTokens
  );
  assert.equal(res.normalInputCost, 200);
  assert.equal(res.cacheWriteCost, 25);
  assert.equal(res.cacheWriteOverheadCost, 5);
  assert.equal(res.cacheReadCost, 9);
  assert.equal(res.optimizedInputCost, 34);
  assert.equal(res.estimatedMonthlySavings, 166);
});

test("partial repeated tokens (60%) computes non-cacheable + write + read accurately with zero double counting", () => {
  // 50,000 req * 2,000 in = 100,000,000 tokens ($200 normal input)
  // 60% repeated = 1,200 tok/req (>= 512 min), 60M cacheable, 40M non-cacheable
  // 40M non-cacheable * $2/1M = $80
  // Write fraction 5% of cacheable: 3M write tokens * $2.50/1M = $7.50 (overhead = $1.50)
  // Read tokens: 57M * $0.10/1M = $5.70
  // Optimized input cost = $80 + $7.50 + $5.70 = $93.20
  // Savings = $200 - $93.20 = $106.80
  const res = calculateWorkloadPromptCaching(
    {
      id: "wl-partial",
      name: "Partial Repeated",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 50_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: 60,
    },
    { catalog: TEST_CATALOG, cacheWriteFractionOverride: 0.05 }
  );

  assert.equal(res.status, "beneficial");
  assert.equal(res.nonCacheableInputTokens, 40_000_000);
  assert.equal(res.cacheWriteTokens, 3_000_000);
  assert.equal(res.cacheReadTokens, 57_000_000);
  assert.equal(
    res.nonCacheableInputTokens + res.cacheWriteTokens + res.cacheReadTokens,
    res.totalInputTokens
  );
  assert.equal(res.nonCacheableInputCost, 80);
  assert.equal(res.cacheWriteCost, 7.5);
  assert.equal(res.cacheWriteOverheadCost, 1.5);
  assert.equal(res.cacheReadCost, 5.7);
  assert.equal(res.optimizedInputCost, 93.2);
  assert.equal(res.estimatedMonthlySavings, 106.8);
});

test("unsupported model caching (e.g., Mistral Small 4) applies zero discount", () => {
  const res = calculateWorkloadPromptCaching(
    {
      id: "wl-unsup",
      name: "Mistral Small",
      provider: "mistral",
      modelId: "no-cache-model",
      monthlyRequests: 100_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: 80,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "unsupported");
  assert.equal(res.estimatedMonthlySavings, 0);
  assert.equal(res.optimizedInputCost, res.normalInputCost);

  // Also verify live catalog mistral-small-latest
  const liveRes = calculateWorkloadPromptCaching({
    id: "wl-live-mistral",
    name: "Live Mistral Small",
    provider: "mistral",
    modelId: "mistral-small-latest",
    monthlyRequests: 100_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 300,
    repeatedPrefixPct: 80,
  });
  assert.equal(liveRes.status, "unsupported");
  assert.equal(liveRes.estimatedMonthlySavings, 0);
});

test("missing or unverified cache prices yield zero savings and clear status", () => {
  const res = calculateWorkloadPromptCaching(
    {
      id: "wl-missing-cache",
      name: "Unverified Cache Rate",
      provider: "google",
      modelId: "unverified-cache-price-model",
      monthlyRequests: 50_000,
      avgInputTokens: 6_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: 80,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(res.status, "unverified-cache-pricing");
  assert.equal(res.estimatedMonthlySavings, 0);
  assert.equal(res.optimizedInputCost, res.normalInputCost);

  // Live catalog gemini-3.5-flash-lite also has unverified cache price
  const liveFlashLite = calculateWorkloadPromptCaching({
    id: "wl-live-flash-lite",
    name: "Flash Lite",
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
    monthlyRequests: 50_000,
    avgInputTokens: 6_000,
    avgOutputTokens: 300,
    repeatedPrefixPct: 80,
  });
  assert.equal(liveFlashLite.status, "unverified-cache-pricing");
  assert.equal(liveFlashLite.estimatedMonthlySavings, 0);
});

test("accounts for cache write overhead and flags low-volume TTL misses as not-beneficial", () => {
  // Only 1,000 requests/month across 8,640 5-minute windows in a month -> every request is a cold write!
  // 1.25x write penalty makes caching MORE expensive than standard input, so engine refuses to recommend it.
  const lowVolume = calculateWorkloadPromptCaching(
    {
      id: "wl-low-vol",
      name: "Sparse Traffic",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 1_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: 50,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(lowVolume.status, "not-beneficial");
  assert.ok(lowVolume.cacheWriteOverheadCost > 0);
  assert.ok(lowVolume.projectedInputCostIfEnabled > lowVolume.normalInputCost);
  assert.equal(lowVolume.optimizedInputCost, lowVolume.normalInputCost);
  assert.equal(lowVolume.estimatedMonthlySavings, 0);

  // Switching to 1h extended TTL (720 windows/month) makes 1,000 requests/month slightly positive or check 2,000 requests:
  const extendedTtl = calculateWorkloadPromptCaching(
    {
      id: "wl-extended",
      name: "Extended 1h TTL",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 5_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: 50,
    },
    { catalog: TEST_CATALOG, ttlMode: "extended" }
  );

  assert.equal(extendedTtl.ttlMinutesUsed, 60);
  assert.equal(extendedTtl.status, "beneficial");
  assert.ok(extendedTtl.cacheWriteOverheadCost > 0);
  assert.ok(extendedTtl.estimatedMonthlySavings > 0);
});

test("enforces provider minimum cacheable token thresholds", () => {
  // Gemini 4 Neon requires 4,096 repeated prefix tokens. 1,600 * 55% = 880 < 4,096 -> below-min-tokens
  const belowGeminiFloor = calculateWorkloadPromptCaching({
    id: "wl-below-gemini",
    name: "Short Prefix on Gemini",
    provider: "google",
    modelId: "gemini-4-neon",
    monthlyRequests: 160_000,
    avgInputTokens: 1_600,
    avgOutputTokens: 240,
    repeatedPrefixPct: 55,
  });

  assert.equal(belowGeminiFloor.status, "below-min-tokens");
  assert.equal(belowGeminiFloor.minCacheableTokensRequired, 4096);
  assert.equal(belowGeminiFloor.estimatedMonthlySavings, 0);
});

test("rejects invalid repeatedPrefixPct values cleanly", () => {
  const negPct = calculateWorkloadPromptCaching(
    {
      id: "wl-bad-pct",
      name: "Invalid Pct",
      provider: "anthropic",
      modelId: "cache-ttl-model",
      monthlyRequests: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 300,
      repeatedPrefixPct: -5,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(negPct.status, "invalid-workload");
  assert.equal(negPct.estimatedMonthlySavings, 0);
});

test("aggregates prompt caching across DEMO_WORKLOADS cleanly with no double counting", () => {
  const summary = calculateTotalPromptCachingOptimization(DEMO_WORKLOADS);

  assert.equal(summary.totalWorkloadCount, DEMO_WORKLOADS.length);
  assert.equal(summary.invalidWorkloadCount, 0);
  assert.ok(summary.beneficialWorkloadCount >= 3);
  assert.ok(summary.totalMonthlyCachingSavings > 0);

  for (const r of summary.results) {
    assert.equal(
      r.nonCacheableInputTokens + r.cacheWriteTokens + r.cacheReadTokens,
      r.totalInputTokens,
      `Token conservation failed for ${r.workloadId}`
    );
  }
});
