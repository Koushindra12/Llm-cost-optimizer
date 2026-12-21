import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_CATALOG_MODELS,
  VERIFIED_MODEL_CATALOG,
  UNVERIFIED_MODEL_CATALOG,
  VERIFIED_PROVIDER_LIST,
  getCatalogModelsByProvider,
  getVerifiedUnitPricing,
  findCatalogModel,
} from "../src/data/pricing/catalog.ts";
import {
  validateCatalogEntry,
  validatePricingCatalog,
} from "../src/lib/pricing-validation.ts";
import type { ProviderId } from "../src/types/workload.ts";

const EXPECTED_PROVIDERS: ProviderId[] = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
];

test("supports all six required providers with metadata", () => {
  const providerIds = VERIFIED_PROVIDER_LIST.map((p) => p.id);
  for (const id of EXPECTED_PROVIDERS) {
    assert.ok(providerIds.includes(id), `Missing provider: ${id}`);
  }
  assert.equal(providerIds.length, 6);
});

test("every provider has at least 3 models covering flagship, mid-tier, and smallest", () => {
  for (const providerId of EXPECTED_PROVIDERS) {
    const models = getCatalogModelsByProvider(providerId);
    assert.ok(
      models.length >= 3,
      `Expected >= 3 models for ${providerId}, got ${models.length}`
    );
    const categories = new Set(models.map((m) => m.category));
    assert.ok(categories.has("flagship"), `${providerId} missing flagship`);
    assert.ok(categories.has("mid-tier"), `${providerId} missing mid-tier`);
    assert.ok(categories.has("smallest"), `${providerId} missing smallest`);
  }
});

test("full catalog passes Zod schema and uniqueness validation", () => {
  const result = validatePricingCatalog(ALL_CATALOG_MODELS);
  assert.equal(
    result.valid,
    true,
    `Catalog validation failed:\n${result.errors.join("\n")}`
  );
});

test("verified catalog is strictly separated from unverified/unavailable entries", () => {
  assert.ok(VERIFIED_MODEL_CATALOG.length > 0);
  assert.ok(UNVERIFIED_MODEL_CATALOG.length > 0);

  for (const entry of VERIFIED_MODEL_CATALOG) {
    assert.equal(entry.pricingStatus, "verified");
    assert.equal(typeof entry.inputPricePer1M, "number");
    assert.equal(typeof entry.outputPricePer1M, "number");
    assert.ok(entry.priceVerificationDate !== null);
    assert.ok(entry.officialPricingSourceUrl.startsWith("https://"));
  }

  for (const entry of UNVERIFIED_MODEL_CATALOG) {
    assert.notEqual(entry.pricingStatus, "verified");
    assert.equal(entry.inputPricePer1M, null);
    assert.equal(entry.outputPricePer1M, null);
    assert.equal(entry.priceVerificationDate, null);
  }
});

test("getVerifiedUnitPricing returns prices for verified models and null for unverified/unknown models", () => {
  const openaiFlagship = getVerifiedUnitPricing("gpt-6.3-astra");
  assert.ok(openaiFlagship !== null);
  assert.equal(openaiFlagship.inputPricePer1M, 8.0);
  assert.equal(openaiFlagship.outputPricePer1M, 40.0);
  assert.equal(openaiFlagship.currency, "USD");

  // Unverified / unavailable entries must NEVER return fallback or fake numbers
  assert.equal(getVerifiedUnitPricing("llama-3.3-70b-versatile"), null);
  assert.equal(getVerifiedUnitPricing("llama-3.1-8b-instant"), null);
  assert.equal(getVerifiedUnitPricing("deepseek-chat"), null);
  assert.equal(getVerifiedUnitPricing("non-existent-model"), null);
});

test("validation rejects unverified entry that attempts to attach fake numeric prices", () => {
  const sampleUnverified = UNVERIFIED_MODEL_CATALOG[0];
  const tampered = {
    ...sampleUnverified,
    inputPricePer1M: 0.99,
    outputPricePer1M: 1.99,
  };
  const check = validateCatalogEntry(tampered);
  assert.equal(check.valid, false);
});

test("provider filtering and model lookup helpers work accurately", () => {
  const anthropicModels = getCatalogModelsByProvider("anthropic", {
    verifiedOnly: true,
  });
  assert.ok(anthropicModels.every((m) => m.providerId === "anthropic"));
  assert.ok(anthropicModels.some((m) => m.modelId === "claude-sonnet-5-5"));

  const found = findCatalogModel("mistral-small-latest", "mistral");
  assert.ok(found !== undefined);
  assert.equal(found.promptCaching.supported, false);
});
