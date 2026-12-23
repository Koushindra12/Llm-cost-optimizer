import { z } from "zod";
import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";

export const MAX_WORKLOAD_DESCRIPTION_LENGTH = 4000;
export const MIN_WORKLOAD_DESCRIPTION_LENGTH = 15;
export const MAX_REQUEST_BODY_BYTES = 16_384; // 16 KB

export const analyzeWorkloadRequestSchema = z.object({
  description: z
    .string({ required_error: "Please enter a workload description." })
    .trim()
    .min(
      MIN_WORKLOAD_DESCRIPTION_LENGTH,
      `Please provide at least ${MIN_WORKLOAD_DESCRIPTION_LENGTH} characters describing your AI workload.`
    )
    .max(
      MAX_WORKLOAD_DESCRIPTION_LENGTH,
      `Workload description must not exceed ${MAX_WORKLOAD_DESCRIPTION_LENGTH} characters.`
    ),
});

const fieldProvenanceSchema = z.enum(["explicit", "inferred", "missing"]);

const finiteNonNegativeIntOrNull = (max: number) =>
  z
    .number()
    .refine((n) => Number.isFinite(n), "Must be a finite number.")
    .refine((n) => n >= 0, "Must be non-negative.")
    .refine((n) => n <= max, `Must not exceed ${max.toLocaleString()}.`)
    .nullable();

const finitePercentOrNull = z
  .number()
  .refine((n) => Number.isFinite(n), "Must be a finite number.")
  .refine((n) => n >= 0 && n <= 100, "Percentage must be between 0 and 100.")
  .nullable();

export const geminiExtractedResponseSchema = z.object({
  name: z.string().trim().min(2).max(80),
  taskType: z
    .enum([
      "customer-support",
      "code-generation",
      "summarization",
      "classification",
      "rag-qa",
      "data-extraction",
      "agent-reasoning",
    ])
    .nullable(),
  provider: z
    .enum(["openai", "anthropic", "google", "mistral", "deepseek", "groq"])
    .nullable(),
  modelId: z.string().trim().min(1).max(100).nullable(),
  monthlyRequests: finiteNonNegativeIntOrNull(1_000_000_000),
  avgInputTokens: finiteNonNegativeIntOrNull(2_000_000),
  avgOutputTokens: finiteNonNegativeIntOrNull(500_000),
  qualityRequirement: z.enum(["standard", "high", "critical"]).nullable(),
  repeatedPrefixPct: finitePercentOrNull,
  batchEligiblePct: finitePercentOrNull,
  fieldProvenance: z.object({
    name: fieldProvenanceSchema,
    taskType: fieldProvenanceSchema,
    provider: fieldProvenanceSchema,
    modelId: fieldProvenanceSchema,
    monthlyRequests: fieldProvenanceSchema,
    avgInputTokens: fieldProvenanceSchema,
    avgOutputTokens: fieldProvenanceSchema,
    qualityRequirement: fieldProvenanceSchema,
    repeatedPrefixPct: fieldProvenanceSchema,
    batchEligiblePct: fieldProvenanceSchema,
  }),
  clarificationQuestions: z.array(z.string().trim().min(1).max(300)).max(6),
  extractionSummary: z.string().trim().min(1).max(500),
});

export function isKnownCatalogModel(
  modelId: string,
  providerId?: string | null
): boolean {
  return ALL_CATALOG_MODELS.some(
    (entry) =>
      entry.modelId === modelId &&
      (!providerId || entry.providerId === providerId)
  );
}
