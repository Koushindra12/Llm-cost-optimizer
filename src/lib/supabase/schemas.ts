import { z } from "zod";
import { ALL_CATALOG_MODELS } from "../../data/pricing/catalog.ts";

export const uuidSchema = z
  .string()
  .uuid("Invalid record ID format (expected UUID).");

export const providerEnum = z.enum([
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
]);

export const taskTypeEnum = z.enum([
  "customer-support",
  "code-generation",
  "summarization",
  "classification",
  "rag-qa",
  "data-extraction",
  "agent-reasoning",
]);

export const qualityRequirementEnum = z.enum(["standard", "high", "critical"]);

export const workloadWriteSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workload name must be at least 2 characters.")
      .max(80, "Workload name must be under 80 characters."),
    provider: providerEnum,
    modelId: z.string().trim().min(1).max(100),
    monthlyRequests: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 1_000_000_000, {
        message: "monthlyRequests must be a finite number between 0 and 1,000,000,000.",
      }),
    avgInputTokens: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 2_000_000, {
        message: "avgInputTokens must be a finite number between 0 and 2,000,000.",
      }),
    avgOutputTokens: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 500_000, {
        message: "avgOutputTokens must be a finite number between 0 and 500,000.",
      }),
    taskType: taskTypeEnum,
    qualityRequirement: qualityRequirementEnum,
    repeatedPrefixPct: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 100, {
        message: "repeatedPrefixPct must be between 0 and 100.",
      }),
    batchEligiblePct: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 100, {
        message: "batchEligiblePct must be between 0 and 100.",
      }),
    source: z.enum(["manual", "ai-extracted", "demo"]).default("manual"),
    inferredFields: z.array(z.string().max(40)).max(12).default([]),
    notes: z.string().trim().max(240).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    const match = ALL_CATALOG_MODELS.find(
      (m) => m.modelId === val.modelId && m.providerId === val.provider
    );
    if (!match) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["modelId"],
        message: `Model "${val.modelId}" is not registered under provider "${val.provider}" in the centralized catalog.`,
      });
    }
  });

export const workloadPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    provider: providerEnum.optional(),
    modelId: z.string().trim().min(1).max(100).optional(),
    monthlyRequests: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 1_000_000_000)
      .optional(),
    avgInputTokens: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 2_000_000)
      .optional(),
    avgOutputTokens: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 500_000)
      .optional(),
    taskType: taskTypeEnum.optional(),
    qualityRequirement: qualityRequirementEnum.optional(),
    repeatedPrefixPct: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 100)
      .optional(),
    batchEligiblePct: z
      .number()
      .refine((n) => Number.isFinite(n) && n >= 0 && n <= 100)
      .optional(),
    notes: z.string().trim().max(240).optional().nullable(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one updatable field must be provided.",
  });

/**
 * Notice: client-submitted cost totals or savings are intentionally NOT accepted here.
 * `.strict()` rejects any tampered/untrusted savings fields from the client!
 */
export const createAnalysisReportSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Report title must be at least 2 characters.")
      .max(120, "Report title must be under 120 characters.")
      .default("LLM Cost & Optimization Analysis"),
    isPublic: z.boolean().default(false),
    expiresInDays: z
      .number()
      .int()
      .min(1)
      .max(365)
      .nullable()
      .optional(),
    workloadIds: z.array(uuidSchema).min(1).max(50).optional(),
    workloads: z.array(workloadWriteSchema).min(1).max(50).optional(),
  })
  .strict();

export const updateReportSharingSchema = z
  .object({
    isPublic: z.boolean().optional(),
    revoke: z.boolean().optional(),
    expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Provide isPublic, revoke, or expiresInDays.",
  });

export const createLeadSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254),
    companyName: z.string().trim().max(80).optional().nullable(),
    role: z.string().trim().max(60).optional().nullable(),
    monthlySpendBand: z.string().trim().max(40).optional().nullable(),
    reportId: uuidSchema.optional().nullable(),
    consentAccepted: z.literal(true, {
      errorMap: () => ({
        message: "Consent is required to store your analysis snapshot.",
      }),
    }),
    marketingConsent: z.boolean().default(false),
  })
  .strict();

export type WorkloadWriteInput = z.infer<typeof workloadWriteSchema>;
export type WorkloadPatchInput = z.infer<typeof workloadPatchSchema>;
export type CreateAnalysisReportInput = z.infer<typeof createAnalysisReportSchema>;
export type UpdateReportSharingInput = z.infer<typeof updateReportSharingSchema>;
export type CreateLeadInput = z.infer<typeof createLeadSchema>;
