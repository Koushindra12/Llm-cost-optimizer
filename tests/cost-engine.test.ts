import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateTotalMonthlyCost,
  calculateWorkloadCost,
  formatCost,
  validateWorkload,
} from "../src/lib/cost-engine/index.ts";
import type { CatalogModelEntry } from "../src/types/pricing.ts";

const TEST_CATALOG: CatalogModelEntry[] = [
  {
    providerId: "openai",
    modelId: "test-model-2-8",
    displayName: "Test Model ($2 / $8)",
    category: "mid-tier",
    inputPricePer1M: 2,
    outputPricePer1M: 8,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://openai.com/api/pricing/",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 128000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Not tested here.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not tested here.",
    },
  },
  {
    providerId: "anthropic",
    modelId: "test-model-1-5",
    displayName: "Test Model ($1 / $5)",
    category: "smallest",
    inputPricePer1M: 1,
    outputPricePer1M: 5,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://www.anthropic.com/pricing",
    priceVerificationDate: "2026-12-21",
    pricingStatus: "verified",
    contextWindowTokens: 200000,
    promptCaching: {
      supported: false,
      verified: true,
      summary: "Not tested here.",
    },
    batchPricing: {
      supported: false,
      verified: true,
      summary: "Not tested here.",
    },
  },
  {
    providerId: "groq",
    modelId: "unverified-enterprise-model",
    displayName: "Unverified Enterprise Model",
    category: "mid-tier",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://groq.com/pricing",
    priceVerificationDate: null,
    pricingStatus: "unverified",
    contextWindowTokens: 131072,
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Unverified.",
    },
    batchPricing: {
      supported: false,
      verified: false,
      summary: "Unverified.",
    },
  },
  {
    providerId: "deepseek",
    modelId: "unavailable-model",
    displayName: "Unavailable Retired Model",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    priceVerificationDate: null,
    pricingStatus: "unavailable",
    contextWindowTokens: null,
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Unavailable.",
    },
    batchPricing: {
      supported: false,
      verified: false,
      summary: "Unavailable.",
    },
  },
  {
    providerId: "mistral",
    modelId: "tampered-unverified-with-numbers",
    displayName: "Tampered Unverified Entry",
    category: "smallest",
    inputPricePer1M: 0.5,
    outputPricePer1M: 1.5,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://docs.mistral.ai/getting-started/pricing/",
    priceVerificationDate: null,
    pricingStatus: "unverified",
    contextWindowTokens: 32000,
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Unverified.",
    },
    batchPricing: {
      supported: false,
      verified: false,
      summary: "Unverified.",
    },
  },
];

test("example test case: 40,000 requests, 2,000 in, 500 out at $2 / $8 per 1M", () => {
  const calc = calculateWorkloadCost(
    {
      id: "wl-example",
      name: "Example Workload",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: 40_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(calc.ok, true);
  assert.equal(calc.result.totalInputTokens, 80_000_000);
  assert.equal(calc.result.totalOutputTokens, 20_000_000);
  assert.equal(calc.result.inputMonthlyCost, 160);
  assert.equal(calc.result.outputMonthlyCost, 160);
  assert.equal(calc.result.totalMonthlyCost, 320);
  assert.equal(calc.result.currency, "USD");
});

test("calculates input tokens, output tokens, input cost, output cost, and total monthly cost against centralized verified catalog", () => {
  // Uses live verified catalog entry: gpt-6.2-sol ($2.00 in / $10.00 out)
  const calc = calculateWorkloadCost({
    id: "wl-verified-sol",
    name: "Support Bot",
    provider: "openai",
    modelId: "gpt-6.2-sol",
    monthlyRequests: 100_000,
    avgInputTokens: 1_500,
    avgOutputTokens: 300,
  });

  assert.equal(calc.ok, true);
  assert.equal(calc.result.totalInputTokens, 150_000_000);
  assert.equal(calc.result.totalOutputTokens, 30_000_000);
  assert.equal(calc.result.inputMonthlyCost, 300);
  assert.equal(calc.result.outputMonthlyCost, 300);
  assert.equal(calc.result.totalMonthlyCost, 600);
  assert.equal(calc.result.currency, "USD");
});

test("aggregates multiple valid workloads deterministically", () => {
  const total = calculateTotalMonthlyCost(
    [
      {
        id: "wl-1",
        name: "Workload 1",
        provider: "openai",
        modelId: "test-model-2-8",
        monthlyRequests: 40_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
      },
      {
        id: "wl-2",
        name: "Workload 2",
        provider: "anthropic",
        modelId: "test-model-1-5",
        monthlyRequests: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 200,
      },
    ],
    { catalog: TEST_CATALOG }
  );

  // Workload 1: 80M in ($160) + 20M out ($160) = $320
  // Workload 2: 10M in ($10) + 2M out ($10) = $20
  assert.equal(total.totalWorkloadCount, 2);
  assert.equal(total.requestedWorkloadCount, 2);
  assert.equal(total.totalInputTokens, 90_000_000);
  assert.equal(total.totalOutputTokens, 22_000_000);
  assert.equal(total.totalInputCost, 170);
  assert.equal(total.totalOutputCost, 170);
  assert.equal(total.combinedMonthlyCost, 340);
  assert.equal(total.currency, "USD");
  assert.equal(total.hasErrors, false);
});

test("handles zero requests cleanly with zero tokens and zero cost", () => {
  const calc = calculateWorkloadCost(
    {
      id: "wl-zero",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: 0,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(calc.ok, true);
  assert.equal(calc.result.totalInputTokens, 0);
  assert.equal(calc.result.totalOutputTokens, 0);
  assert.equal(calc.result.inputMonthlyCost, 0);
  assert.equal(calc.result.outputMonthlyCost, 0);
  assert.equal(calc.result.totalMonthlyCost, 0);
});

test("rejects negative values without silently replacing with zero", () => {
  const negRequests = calculateWorkloadCost(
    {
      id: "wl-neg-req",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: -10,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(negRequests.ok, false);
  assert.ok(
    negRequests.errors.some((e) => e.code === "INVALID_MONTHLY_REQUESTS")
  );

  const negTokens = validateWorkload(
    {
      id: "wl-neg-tok",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: 1_000,
      avgInputTokens: -50,
      avgOutputTokens: -1,
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(negTokens.valid, false);
  assert.ok(negTokens.errors.some((e) => e.code === "INVALID_INPUT_TOKENS"));
  assert.ok(negTokens.errors.some((e) => e.code === "INVALID_OUTPUT_TOKENS"));
});

test("rejects missing model pricing / unknown model IDs with clear error", () => {
  const missing = calculateWorkloadCost(
    {
      id: "wl-missing",
      provider: "openai",
      modelId: "does-not-exist",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    },
    { catalog: TEST_CATALOG }
  );

  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.code === "MODEL_NOT_FOUND"));
});

test("rejects unverified and unavailable pricing (even if numeric prices were tampered)", () => {
  // Real catalog unverified Groq Llama model
  const realUnverified = calculateWorkloadCost({
    id: "wl-real-unverified",
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    monthlyRequests: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 250,
  });
  assert.equal(realUnverified.ok, false);
  assert.ok(realUnverified.errors.some((e) => e.code === "UNVERIFIED_PRICING"));

  // Real catalog unavailable DeepSeek legacy alias
  const realUnavailable = calculateWorkloadCost({
    id: "wl-real-unavailable",
    provider: "deepseek",
    modelId: "deepseek-chat",
    monthlyRequests: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 250,
  });
  assert.equal(realUnavailable.ok, false);
  assert.ok(
    realUnavailable.errors.some((e) => e.code === "UNAVAILABLE_PRICING")
  );

  // Tampered unverified entry that has numbers attached
  const tampered = calculateWorkloadCost(
    {
      id: "wl-tampered",
      provider: "mistral",
      modelId: "tampered-unverified-with-numbers",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(tampered.ok, false);
  assert.ok(tampered.errors.some((e) => e.code === "UNVERIFIED_PRICING"));
});

test("rejects NaN and Infinity numeric inputs without producing NaN or Infinity", () => {
  const nanInput = calculateWorkloadCost(
    {
      id: "wl-nan",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: Number.NaN,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(nanInput.ok, false);
  assert.ok(nanInput.errors.some((e) => e.code === "INVALID_MONTHLY_REQUESTS"));

  const infInput = calculateWorkloadCost(
    {
      id: "wl-inf",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: 1_000,
      avgInputTokens: Number.POSITIVE_INFINITY,
      avgOutputTokens: Number.NEGATIVE_INFINITY,
    },
    { catalog: TEST_CATALOG }
  );
  assert.equal(infInput.ok, false);
  assert.ok(infInput.errors.some((e) => e.code === "INVALID_INPUT_TOKENS"));
  assert.ok(infInput.errors.some((e) => e.code === "INVALID_OUTPUT_TOKENS"));
});

test("mixed valid and invalid workloads sum only valid workloads and report invalid ones", () => {
  const mixed = calculateTotalMonthlyCost(
    [
      {
        id: "wl-valid",
        name: "Valid One",
        provider: "openai",
        modelId: "test-model-2-8",
        monthlyRequests: 40_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
      },
      {
        id: "wl-invalid",
        name: "Unverified One",
        provider: "groq",
        modelId: "unverified-enterprise-model",
        monthlyRequests: 40_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
      },
    ],
    { catalog: TEST_CATALOG }
  );

  assert.equal(mixed.totalWorkloadCount, 1);
  assert.equal(mixed.requestedWorkloadCount, 2);
  assert.equal(mixed.combinedMonthlyCost, 320);
  assert.equal(mixed.hasErrors, true);
  assert.equal(mixed.invalidWorkloads.length, 1);
  assert.equal(mixed.invalidWorkloads[0].workloadId, "wl-invalid");
});

test("rejects mismatched currency so currencies are never mixed in one total", () => {
  const eurCatalog: CatalogModelEntry[] = [
    {
      ...TEST_CATALOG[0],
      currency: "EUR" as unknown as "USD",
    },
  ];
  const calc = calculateWorkloadCost(
    {
      id: "wl-eur",
      provider: "openai",
      modelId: "test-model-2-8",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    },
    { catalog: eurCatalog, currency: "USD" }
  );
  assert.equal(calc.ok, false);
  assert.ok(calc.errors.some((e) => e.code === "UNSUPPORTED_CURRENCY"));
});

test("formatCost formats USD accurately and guards against NaN / Infinity", () => {
  assert.equal(formatCost(320), "$320.00");
  assert.equal(formatCost(1234.5), "$1,234.50");
  assert.equal(formatCost(Number.NaN), "Invalid cost");
  assert.equal(formatCost(Number.POSITIVE_INFINITY), "Invalid cost");
});
