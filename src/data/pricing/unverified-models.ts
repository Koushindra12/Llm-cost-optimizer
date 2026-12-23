import type { CatalogModelEntry } from "../../types/pricing";

/**
 * UNVERIFIED / ENTERPRISE / RETIRED PLACEHOLDER ENTRIES
 *
 * Strictly separated from `VERIFIED_MODEL_CATALOG`.
 * Entries here MUST NOT be used silently in cost calculations.
 * Prices remain `null` until publicly verifiable on official documentation.
 */
export const UNVERIFIED_MODEL_CATALOG: CatalogModelEntry[] = [
  {
    providerId: "deepseek",
    modelId: "deepseek-chat",
    displayName: "DeepSeek Chat (Retired Alias)",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    priceVerificationDate: null,
    pricingStatus: "unavailable",
    contextWindowTokens: null,
    availabilityNote:
      "DeepSeek V4 docs note legacy `deepseek-chat` and `deepseek-reasoner` names are retired from standalone pricing and replaced by `deepseek-flash` and `deepseek-v4-pro`.",
    promptCaching: {
      supported: false,
      verified: false,
      summary:
        "Unavailable — legacy alias retired; use `deepseek-flash` instead.",
    },
    batchPricing: {
      supported: false,
      verified: false,
      summary: "Unavailable — legacy alias retired.",
    },
    committedCapacity: {
      supported: false,
      verified: false,
      summary: "Unavailable — legacy alias retired and DeepSeek direct API has no committed-capacity contracts.",
    },
  },
  {
    providerId: "groq",
    modelId: "llama-3.3-70b-versatile",
    displayName: "Llama 3.3 70B Versatile (Enterprise)",
    category: "mid-tier",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Balanced",
    currency: "USD",
    officialPricingSourceUrl: "https://groq.com/pricing",
    priceVerificationDate: null,
    pricingStatus: "unverified",
    contextWindowTokens: 131072,
    availabilityNote:
      "Transitioned to Enterprise / Contact Sales pricing on Groq; public self-serve token rates are not listed.",
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Unverified — custom Enterprise agreement required.",
    },
    batchPricing: {
      supported: true,
      verified: false,
      discountPercentage: null,
      batchInputPricePer1M: null,
      batchOutputPricePer1M: null,
      turnaroundWindow: "Custom Enterprise SLA",
      stackableWithCaching: null,
      summary: "Custom batch agreements only; no public token rate.",
    },
    committedCapacity: {
      supported: false,
      verified: false,
      summary:
        "Unverified — public token pricing is unavailable; committed capacity discounts cannot be calculated.",
    },
  },
  {
    providerId: "groq",
    modelId: "llama-3.1-8b-instant",
    displayName: "Llama 3.1 8B Instant (Enterprise)",
    category: "smallest",
    inputPricePer1M: null,
    outputPricePer1M: null,
    estimatedQualityTier: "Fast & Economical",
    currency: "USD",
    officialPricingSourceUrl: "https://groq.com/pricing",
    priceVerificationDate: null,
    pricingStatus: "unverified",
    contextWindowTokens: 131072,
    availabilityNote:
      "Transitioned to Enterprise / Contact Sales pricing on Groq; public self-serve token rates are not listed.",
    promptCaching: {
      supported: false,
      verified: false,
      summary: "Unverified — custom Enterprise agreement required.",
    },
    batchPricing: {
      supported: true,
      verified: false,
      discountPercentage: null,
      batchInputPricePer1M: null,
      batchOutputPricePer1M: null,
      turnaroundWindow: "Custom Enterprise SLA",
      stackableWithCaching: null,
      summary: "Custom batch agreements only; no public token rate.",
    },
    committedCapacity: {
      supported: false,
      verified: false,
      summary:
        "Unverified — public token pricing is unavailable; committed capacity discounts cannot be calculated.",
    },
  },
];
