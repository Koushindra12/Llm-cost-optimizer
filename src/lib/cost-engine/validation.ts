import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";
import type { CatalogModelEntry, CurrencyCode } from "../../types/pricing";
import type {
  CostEngineWorkloadInput,
  CostValidationError,
  WorkloadValidationResult,
} from "./types.ts";

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function validateWorkload(
  workload: CostEngineWorkloadInput,
  options?: {
    catalog?: readonly CatalogModelEntry[];
    expectedCurrency?: CurrencyCode;
  }
): WorkloadValidationResult {
  const errors: CostValidationError[] = [];
  const catalog = options?.catalog ?? ALL_CATALOG_MODELS;
  const expectedCurrency: CurrencyCode = options?.expectedCurrency ?? "USD";

  if (!isNonNegativeFiniteNumber(workload.monthlyRequests)) {
    errors.push({
      code: "INVALID_MONTHLY_REQUESTS",
      field: "monthlyRequests",
      message:
        "Monthly requests must be a non-negative finite number (no NaN, Infinity, or negative values).",
    });
  }

  if (!isNonNegativeFiniteNumber(workload.avgInputTokens)) {
    errors.push({
      code: "INVALID_INPUT_TOKENS",
      field: "avgInputTokens",
      message:
        "Average input tokens must be a non-negative finite number (no NaN, Infinity, or negative values).",
    });
  }

  if (!isNonNegativeFiniteNumber(workload.avgOutputTokens)) {
    errors.push({
      code: "INVALID_OUTPUT_TOKENS",
      field: "avgOutputTokens",
      message:
        "Average output tokens must be a non-negative finite number (no NaN, Infinity, or negative values).",
    });
  }

  const matchedModel = catalog.find(
    (entry) =>
      entry.modelId === workload.modelId &&
      entry.providerId === workload.provider
  );

  if (!matchedModel) {
    const existsUnderOtherProvider = catalog.find(
      (entry) => entry.modelId === workload.modelId
    );
    if (existsUnderOtherProvider) {
      errors.push({
        code: "PROVIDER_MISMATCH",
        field: "provider",
        message: `Model "${workload.modelId}" belongs to provider "${existsUnderOtherProvider.providerId}", not "${workload.provider}".`,
      });
    } else {
      errors.push({
        code: "MODEL_NOT_FOUND",
        field: "modelId",
        message: `Model "${workload.modelId}" was not found in the centralized pricing catalog.`,
      });
    }
    return { valid: false, data: null, errors };
  }

  if (matchedModel.currency !== expectedCurrency) {
    errors.push({
      code: "UNSUPPORTED_CURRENCY",
      field: "currency",
      message: `Currency "${matchedModel.currency}" cannot be mixed into "${expectedCurrency}" totals.`,
    });
  }

  if (matchedModel.pricingStatus === "unverified") {
    errors.push({
      code: "UNVERIFIED_PRICING",
      field: "pricing",
      message: `Pricing for "${matchedModel.displayName}" (${matchedModel.modelId}) is unverified and cannot be used in deterministic cost calculations.`,
    });
  } else if (matchedModel.pricingStatus === "unavailable") {
    errors.push({
      code: "UNAVAILABLE_PRICING",
      field: "pricing",
      message: `Pricing for "${matchedModel.displayName}" (${matchedModel.modelId}) is unavailable.`,
    });
  }

  if (
    matchedModel.inputPricePer1M === null ||
    matchedModel.outputPricePer1M === null
  ) {
    errors.push({
      code: "MISSING_PRICING",
      field: "pricing",
      message: `Missing input or output token price for "${matchedModel.modelId}".`,
    });
  } else if (
    !isNonNegativeFiniteNumber(matchedModel.inputPricePer1M) ||
    !isNonNegativeFiniteNumber(matchedModel.outputPricePer1M)
  ) {
    errors.push({
      code: "INVALID_PRICE",
      field: "pricing",
      message: `Catalog pricing for "${matchedModel.modelId}" contains an invalid non-finite or negative rate.`,
    });
  }

  if (
    errors.length > 0 ||
    matchedModel.inputPricePer1M === null ||
    matchedModel.outputPricePer1M === null ||
    !matchedModel.priceVerificationDate
  ) {
    if (
      matchedModel.pricingStatus === "verified" &&
      !matchedModel.priceVerificationDate
    ) {
      errors.push({
        code: "UNVERIFIED_PRICING",
        field: "pricing",
        message: `Model "${matchedModel.modelId}" is missing a price verification date.`,
      });
    }
    return { valid: false, data: null, errors };
  }

  return {
    valid: true,
    data: {
      workload,
      model: matchedModel,
      inputPricePer1M: matchedModel.inputPricePer1M,
      outputPricePer1M: matchedModel.outputPricePer1M,
      currency: matchedModel.currency,
      priceVerificationDate: matchedModel.priceVerificationDate,
    },
    errors: [],
  };
}
