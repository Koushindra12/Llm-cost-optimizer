import type { CatalogModelEntry, ModelCategory } from "../../types/pricing";
import type { ProviderId } from "../../types/workload";
import { VERIFIED_PROVIDERS, VERIFIED_PROVIDER_LIST } from "./providers.ts";
import { VERIFIED_MODEL_CATALOG } from "./verified-models.ts";
import { UNVERIFIED_MODEL_CATALOG } from "./unverified-models.ts";

export { VERIFIED_PROVIDERS, VERIFIED_PROVIDER_LIST };
export { VERIFIED_MODEL_CATALOG, UNVERIFIED_MODEL_CATALOG };

export const ALL_CATALOG_MODELS: CatalogModelEntry[] = [
  ...VERIFIED_MODEL_CATALOG,
  ...UNVERIFIED_MODEL_CATALOG,
];

export function getCatalogModelsByProvider(
  providerId: ProviderId,
  options?: { verifiedOnly?: boolean }
): CatalogModelEntry[] {
  const source = options?.verifiedOnly
    ? VERIFIED_MODEL_CATALOG
    : ALL_CATALOG_MODELS;
  return source.filter((m) => m.providerId === providerId);
}

export function findCatalogModel(
  modelId: string,
  providerId?: ProviderId
): CatalogModelEntry | undefined {
  return ALL_CATALOG_MODELS.find(
    (m) =>
      m.modelId === modelId &&
      (providerId === undefined || m.providerId === providerId)
  );
}

/**
 * Returns verified base prices ONLY if the model's pricingStatus is "verified"
 * and numeric prices are present. Never returns placeholder or unverified prices.
 */
export function getVerifiedUnitPricing(modelId: string): {
  inputPricePer1M: number;
  outputPricePer1M: number;
  currency: "USD";
  verifiedDate: string;
} | null {
  const model = VERIFIED_MODEL_CATALOG.find(
    (m) => m.modelId === modelId && m.pricingStatus === "verified"
  );
  if (
    !model ||
    model.inputPricePer1M === null ||
    model.outputPricePer1M === null ||
    !model.priceVerificationDate
  ) {
    return null;
  }

  return {
    inputPricePer1M: model.inputPricePer1M,
    outputPricePer1M: model.outputPricePer1M,
    currency: model.currency,
    verifiedDate: model.priceVerificationDate,
  };
}

export const MODEL_CATEGORY_LABELS: Record<ModelCategory, string> = {
  flagship: "Flagship",
  "mid-tier": "Mid-tier",
  smallest: "Smallest / Fast",
};

export function formatTokenPricePer1M(price: number | null): string {
  if (price === null) return "Unverified";
  if (price < 0.1) return `$${price.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
  return `$${price.toFixed(2)}`;
}
