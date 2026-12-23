import { z } from "zod";
import type { CatalogModelEntry } from "../types/pricing";

const promptCachingSchema = z.discriminatedUnion("supported", [
  z.object({
    supported: z.literal(false),
    verified: z.boolean(),
    summary: z.string().min(1),
  }),
  z.object({
    supported: z.literal(true),
    verified: z.boolean(),
    mechanism: z.enum([
      "automatic-prefix",
      "ttl-write-and-read",
      "implicit-and-explicit",
      "cache-hit-miss",
    ]),
    cachedInputPricePer1M: z.number().nonnegative().nullable(),
    minCacheableTokens: z.number().int().positive().nullable(),
    defaultTtlMinutes: z.number().positive().nullable(),
    defaultTtlLabel: z.string().min(1),
    cacheWriteMultiplier: z.number().positive(),
    extendedTtlMinutes: z.number().positive().nullable().optional(),
    extendedTtlLabel: z.string().min(1).optional(),
    extendedCacheWriteMultiplier: z.number().positive().optional(),
    cacheWrite5mMultiplier: z.number().positive().optional(),
    cacheWrite1hMultiplier: z.number().positive().optional(),
    cacheReadMultiplier: z.number().positive().max(1).optional(),
    offPeakCachedInputPricePer1M: z.number().nonnegative().optional(),
    peakCachedInputPricePer1M: z.number().nonnegative().optional(),
    summary: z.string().min(1),
  }),
]);

const batchPricingSchema = z.discriminatedUnion("supported", [
  z.object({
    supported: z.literal(false),
    verified: z.boolean(),
    summary: z.string().min(1),
  }),
  z.object({
    supported: z.literal(true),
    verified: z.boolean(),
    discountPercentage: z.number().min(0).max(100).nullable(),
    batchInputPricePer1M: z.number().nonnegative().nullable(),
    batchOutputPricePer1M: z.number().nonnegative().nullable(),
    turnaroundWindow: z.string().min(1),
    stackableWithCaching: z.boolean().nullable(),
    requestRestrictions: z.string().min(1).optional(),
    summary: z.string().min(1),
  }),
]);

const committedCapacitySchema = z.discriminatedUnion("supported", [
  z.object({
    supported: z.literal(false),
    verified: z.boolean(),
    summary: z.string().min(1),
  }),
  z.object({
    supported: z.literal(true),
    verified: z.boolean(),
    programName: z.string().min(1),
    mechanism: z.enum([
      "reserved-capacity-contract",
      "provisioned-throughput-gsus",
      "hyperscaler-or-enterprise-pt",
      "enterprise-volume-contract",
      "provisioned-lpu-bundles",
    ]),
    verifiedDiscountPercentage: z.number().min(0).max(100).nullable(),
    supportsHypotheticalScenario: z.boolean(),
    minCommitmentTermMonths: z.number().positive(),
    minMonthlyBaselineSpendUsd: z.number().nonnegative(),
    channelRequirement: z.string().min(1),
    unusedCapacityRisk: z.string().min(1),
    officialSourceUrl: z.string().url(),
    summary: z.string().min(1),
  }),
]);

export const catalogModelEntrySchema = z
  .object({
    providerId: z.enum([
      "openai",
      "anthropic",
      "google",
      "mistral",
      "deepseek",
      "groq",
    ]),
    modelId: z.string().min(1),
    displayName: z.string().min(1),
    category: z.enum(["flagship", "mid-tier", "smallest"]),
    inputPricePer1M: z.number().nonnegative().nullable(),
    outputPricePer1M: z.number().nonnegative().nullable(),
    estimatedQualityTier: z.enum([
      "Frontier",
      "Balanced",
      "Fast & Economical",
    ]),
    currency: z.literal("USD"),
    officialPricingSourceUrl: z.string().url(),
    priceVerificationDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD verification date")
      .nullable(),
    pricingStatus: z.enum(["verified", "unverified", "unavailable"]),
    contextWindowTokens: z.number().int().positive().nullable(),
    contextPricingNote: z.string().optional(),
    availabilityNote: z.string().optional(),
    promptCaching: promptCachingSchema,
    batchPricing: batchPricingSchema,
    committedCapacity: committedCapacitySchema.optional(),
    timeWindowPricing: z
      .object({
        peakWindowUtc: z.string().min(1),
        offPeakNote: z.string().min(1),
        offPeakInputPricePer1M: z.number().nonnegative(),
        offPeakOutputPricePer1M: z.number().nonnegative(),
        peakInputPricePer1M: z.number().nonnegative(),
        peakOutputPricePer1M: z.number().nonnegative(),
      })
      .optional(),
  })
  .superRefine((entry, ctx) => {
    if (entry.pricingStatus === "verified") {
      if (entry.inputPricePer1M === null || entry.outputPricePer1M === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Verified model "${entry.modelId}" must have non-null input and output prices.`,
        });
      }
      if (!entry.priceVerificationDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Verified model "${entry.modelId}" must include priceVerificationDate.`,
        });
      }
    } else {
      if (entry.inputPricePer1M !== null || entry.outputPricePer1M !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Non-verified model "${entry.modelId}" must keep input/output prices strictly null.`,
        });
      }
    }
  });

export interface CatalogValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateCatalogEntry(
  entry: CatalogModelEntry
): CatalogValidationResult {
  const parsed = catalogModelEntrySchema.safeParse(entry);
  if (parsed.success) {
    return { valid: true, errors: [] };
  }
  return {
    valid: false,
    errors: parsed.error.issues.map(
      (issue) => `${entry.modelId}: ${issue.message}`
    ),
  };
}

export function validatePricingCatalog(
  entries: CatalogModelEntry[]
): CatalogValidationResult {
  const errors: string[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const key = `${entry.providerId}:${entry.modelId}`;
    if (seenKeys.has(key)) {
      errors.push(`Duplicate model entry detected: ${key}`);
    }
    seenKeys.add(key);

    const res = validateCatalogEntry(entry);
    if (!res.valid) {
      errors.push(...res.errors);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
