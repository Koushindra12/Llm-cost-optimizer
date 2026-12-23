import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_WORKLOADS } from "../src/data/demo-workloads.ts";
import {
  calculateCommittedCapacityScenario,
  calculateTotalCommittedCapacityOptimization,
  calculateWorkloadCommittedCapacity,
  evaluateCommittedCapacityEligibility,
} from "../src/lib/committed-capacity-engine/index.ts";

test("applies configurable 20% hypothetical scenario only when justified and labels it clearly vs verified contract", () => {
  // OpenAI GPT-6.2 Sol: 300k req * (2,000 in * $2 + 400 out * $10) -> $1.2k + $1.2k = $2,400/mo (>= $1,500 min)
  const workload = {
    id: "wl-openai-high",
    name: "Production Support Assistants",
    provider: "openai" as const,
    modelId: "gpt-6.2-sol",
    monthlyRequests: 300_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 400,
    batchEligiblePct: 0,
  };

  // 1. Default hypothetical 20% scenario at 100% flat utilization
  const hypothetical = calculateWorkloadCommittedCapacity(workload, {
    expectedUtilizationPct: 100,
    scenarioDiscountPct: 20,
    allowHypotheticalScenario: true,
  });
  assert.equal(hypothetical.status, "eligible-beneficial");
  assert.equal(hypothetical.pricingBasis, "hypothetical-scenario");
  assert.ok(hypothetical.pricingLabel.includes("Hypothetical 20% Scenario"));
  assert.equal(hypothetical.baseMonthlyCostUsd, 2400);
  assert.equal(hypothetical.committedMonthlyCostUsd, 1920);
  assert.equal(hypothetical.estimatedMonthlySavingsUsd, 480);
  assert.equal(hypothetical.unusedCapacityWasteUsd, 0);
  assert.equal(hypothetical.commitmentTermMonths, 1);

  // 2. When hypothetical scenarios are disabled and no verified contract override exists -> $0 savings
  const strictPublicOnly = calculateWorkloadCommittedCapacity(workload, {
    allowHypotheticalScenario: false,
  });
  assert.equal(strictPublicOnly.status, "requires-verified-contract");
  assert.equal(strictPublicOnly.pricingBasis, "not-applicable");
  assert.equal(strictPublicOnly.estimatedMonthlySavingsUsd, 0);

  // 3. Explicit verified contract rate override -> labeled verified-contract even when hypothetical is off
  const verifiedContract = calculateWorkloadCommittedCapacity(workload, {
    allowHypotheticalScenario: false,
    expectedUtilizationPct: 100,
    verifiedContractDiscounts: { "openai:gpt-6.2-sol": 25 },
  });
  assert.equal(verifiedContract.status, "eligible-beneficial");
  assert.equal(verifiedContract.pricingBasis, "verified-contract");
  assert.equal(verifiedContract.discountPercentage, 25);
  assert.equal(verifiedContract.committedMonthlyCostUsd, 1800);
  assert.equal(verifiedContract.estimatedMonthlySavingsUsd, 600);
});

test("never applies a generic 20% discount to unsupported models (DeepSeek & Preview) or unverified models", () => {
  // Massive DeepSeek spend ($1,320 + $1,980 = $3,300/mo) — unsupported for committed capacity
  const deepseekRes = calculateWorkloadCommittedCapacity(
    {
      id: "wl-ds",
      name: "DeepSeek Reasoning Pipeline",
      provider: "deepseek",
      modelId: "deepseek-v4-pro",
      monthlyRequests: 500_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 1_000,
      batchEligiblePct: 0,
    },
    { scenarioDiscountPct: 20, expectedUtilizationPct: 100 }
  );
  assert.equal(deepseekRes.status, "unsupported");
  assert.equal(deepseekRes.pricingBasis, "not-applicable");
  assert.equal(deepseekRes.estimatedMonthlySavingsUsd, 0);

  // Preview model on Mistral & Groq -> unsupported for long-term commitments
  const mistralPreview = calculateWorkloadCommittedCapacity({
    id: "wl-m-preview",
    name: "Mistral Preview Classifier",
    provider: "mistral",
    modelId: "mistral-5-nano",
    monthlyRequests: 20_000_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 200,
    batchEligiblePct: 0,
  });
  assert.equal(mistralPreview.status, "unsupported");
  assert.equal(mistralPreview.estimatedMonthlySavingsUsd, 0);

  const groqPreview = calculateWorkloadCommittedCapacity({
    id: "wl-g-preview",
    name: "Groq Preview Workload",
    provider: "groq",
    modelId: "qwen/qwen3.8-27b",
    monthlyRequests: 2_000_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    batchEligiblePct: 0,
  });
  assert.equal(groqPreview.status, "unsupported");
  assert.equal(groqPreview.estimatedMonthlySavingsUsd, 0);

  // Unverified Enterprise Llama model -> rejected without inventing savings
  const llamaUnverified = calculateWorkloadCommittedCapacity({
    id: "wl-llama-unverified",
    name: "Groq Enterprise Llama",
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    monthlyRequests: 5_000_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 250,
    batchEligiblePct: 0,
  });
  assert.equal(llamaUnverified.status, "unverified-pricing");
  assert.equal(llamaUnverified.estimatedMonthlySavingsUsd, 0);
});

test("enforces minimum monthly spend threshold and calculates multi-month commitment lock-in", () => {
  // Small Mistral Large 4 workload (~$280/mo) is well below Mistral's $5,000/mo 12-month enterprise threshold
  const smallMistral = calculateWorkloadCommittedCapacity({
    id: "wl-mistral-small-spend",
    name: "Mistral Low Volume",
    provider: "mistral",
    modelId: "mistral-large-latest",
    monthlyRequests: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 1_000,
    batchEligiblePct: 0,
  });
  assert.equal(smallMistral.status, "below-minimum-spend");
  assert.equal(smallMistral.estimatedMonthlySavingsUsd, 0);
  assert.equal(smallMistral.commitmentTermMonths, 12);
  assert.equal(smallMistral.minMonthlyBaselineSpendUsd, 5000);

  // High-volume Mistral Large 4 ($5,600/mo >= $5,000/mo) qualifies with 12-month term lock-in
  const largeMistral = calculateWorkloadCommittedCapacity(
    {
      id: "wl-mistral-enterprise",
      name: "Mistral Enterprise Synthesis",
      provider: "mistral",
      modelId: "mistral-large-latest",
      monthlyRequests: 2_000_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 1_000,
      batchEligiblePct: 0,
    },
    { expectedUtilizationPct: 100, scenarioDiscountPct: 20 }
  );
  assert.equal(largeMistral.status, "eligible-beneficial");
  assert.equal(largeMistral.baseMonthlyCostUsd, 5600);
  assert.equal(largeMistral.committedMonthlyCostUsd, 4480);
  assert.equal(largeMistral.commitmentTermMonths, 12);
  assert.equal(largeMistral.totalTermCommitmentUsd, 4480 * 12);
});

test("accounts for unused-capacity idle risk and flags unprofitable utilization below break-even", () => {
  // At 20% discount, break-even utilization = 80%.
  // At 90% utilization on $1,000 baseline: reservation = $1,111.11 list -> $888.89 committed ($88.89 waste), net savings = $111.11.
  const ninetyPct = calculateCommittedCapacityScenario({
    eligibleBaselineSpendUsd: 1000,
    discountPercentage: 20,
    expectedUtilizationPct: 90,
    commitmentTermMonths: 1,
  });
  assert.equal(ninetyPct.breakEvenUtilizationPct, 80);
  assert.equal(ninetyPct.profitableAtExpectedUtilization, true);
  assert.ok(Math.abs(ninetyPct.committedMonthlyCostUsd - 888.888889) < 0.01);
  assert.ok(Math.abs(ninetyPct.unusedCapacityWasteUsd - 88.888889) < 0.01);
  assert.ok(Math.abs(ninetyPct.recommendedMonthlySavingsUsd - 111.111111) < 0.01);

  // At 75% utilization (< 80% break-even), committed capacity costs MORE than PAYG -> flagged unprofitable ($0 savings)
  const risky = calculateWorkloadCommittedCapacity(
    {
      id: "wl-bursty",
      name: "Bursty Vertex AI Pipeline",
      provider: "google",
      modelId: "gemini-4-carbon",
      monthlyRequests: 250_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200, // 250k * ($4 + $4) = $2,000/mo
      batchEligiblePct: 0,
    },
    { scenarioDiscountPct: 20, expectedUtilizationPct: 75 }
  );
  assert.equal(risky.status, "utilization-risk-unprofitable");
  assert.equal(risky.breakEvenUtilizationPct, 80);
  assert.equal(risky.estimatedMonthlySavingsUsd, 0);
  assert.ok(risky.unusedCapacityWasteUsd > 0);
  assert.ok(risky.committedMonthlyCostUsd > risky.eligibleBaselineSpendUsd);
});

test("prevents double counting with batch processing and prior prompt caching / routing optimizations", () => {
  // Base cost = $4,000/mo (500k * (1k * $4 + 200 * $20)/1M = $4,000)
  // With 60% batchEligiblePct, $2,400 is asynchronous Batch traffic and MUST be excluded -> $1,600 sync spend
  const batchOverlap = calculateWorkloadCommittedCapacity(
    {
      id: "wl-mixed-batch",
      name: "Mixed Sync + Batch",
      provider: "google",
      modelId: "gemini-4-carbon",
      monthlyRequests: 500_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 60,
    },
    { expectedUtilizationPct: 100, scenarioDiscountPct: 20 }
  );
  assert.equal(batchOverlap.baseMonthlyCostUsd, 4000);
  assert.equal(batchOverlap.excludedBatchSpendUsd, 2400);
  assert.equal(batchOverlap.eligibleBaselineSpendUsd, 1600);
  assert.equal(batchOverlap.committedMonthlyCostUsd, 1280);
  assert.equal(batchOverlap.estimatedMonthlySavingsUsd, 320);

  // If caching/routing already reduced residual monthly spend to $1,500 on a $4,000 base -> cap eligible spend at $1,500
  const residualCapped = evaluateCommittedCapacityEligibility(
    {
      id: "wl-residual",
      name: "Post-Cache Residual",
      provider: "google",
      modelId: "gemini-4-carbon",
      monthlyRequests: 500_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 0,
      residualMonthlySpendUsd: 1500,
    },
    { scenarioDiscountPct: 20 }
  );
  assert.equal(residualCapped.eligible, true);
  assert.equal(residualCapped.eligibleMonthlySpendUsd, 1500);
});

test("handles zero requests and rejects invalid numeric scenario inputs cleanly", () => {
  const zeroReqs = calculateWorkloadCommittedCapacity({
    id: "wl-zero",
    name: "Idle Workload",
    provider: "openai",
    modelId: "gpt-6.2-sol",
    monthlyRequests: 0,
    avgInputTokens: 1_000,
    avgOutputTokens: 200,
    batchEligiblePct: 0,
  });
  assert.equal(zeroReqs.status, "zero-eligible-spend");
  assert.equal(zeroReqs.estimatedMonthlySavingsUsd, 0);

  const invalid = calculateWorkloadCommittedCapacity(
    {
      id: "wl-bad",
      name: "Invalid Discount Input",
      provider: "openai",
      modelId: "gpt-6.2-sol",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      batchEligiblePct: 120,
    },
    { expectedUtilizationPct: Number.NaN }
  );
  assert.equal(invalid.status, "invalid-workload");
  assert.ok(invalid.validationErrors.length >= 2);
});

test("aggregates committed capacity across DEMO_WORKLOADS cleanly with verified vs hypothetical split", () => {
  const summary = calculateTotalCommittedCapacityOptimization(DEMO_WORKLOADS, {
    scenarioDiscountPct: 20,
    expectedUtilizationPct: 90,
  });

  assert.equal(summary.totalWorkloadCount, DEMO_WORKLOADS.length);
  assert.equal(summary.invalidWorkloadCount, 0);
  // wl-support-bot (OpenAI GPT-6.2 Sol, $1,968 base - $196.80 batch = $1,771.20 sync >= $1,500) qualifies
  assert.equal(summary.eligibleBeneficialCount, 1);
  assert.equal(summary.hypotheticalScenarioCount, 1);
  assert.equal(summary.verifiedContractCount, 0);
  assert.equal(summary.verifiedContractMonthlySavingsUsd, 0);
  assert.ok(summary.hypotheticalScenarioMonthlySavingsUsd > 0);
  assert.ok(summary.totalUnusedCapacityWasteUsd > 0);
  assert.ok(summary.totalLockedTermCommitmentUsd > 0);
});
