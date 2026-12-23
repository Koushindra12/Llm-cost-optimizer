import { z } from "zod";

export const workloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workload name must be at least 2 characters.")
    .max(80, "Keep workload name under 80 characters."),
  provider: z.enum([
    "openai",
    "anthropic",
    "google",
    "mistral",
    "deepseek",
    "groq",
  ]),
  modelId: z.string().min(1, "Please select a model."),
  monthlyRequests: z.coerce
    .number({ invalid_type_error: "Enter a valid number." })
    .min(100, "Minimum 100 monthly requests.")
    .max(100_000_000, "Maximum 100M monthly requests."),
  avgInputTokens: z.coerce
    .number({ invalid_type_error: "Enter a valid number." })
    .min(10, "Minimum 10 input tokens.")
    .max(500_000, "Maximum 500,000 input tokens."),
  avgOutputTokens: z.coerce
    .number({ invalid_type_error: "Enter a valid number." })
    .min(1, "Minimum 1 output token.")
    .max(100_000, "Maximum 100,000 output tokens."),
  taskType: z.enum([
    "customer-support",
    "code-generation",
    "summarization",
    "classification",
    "rag-qa",
    "data-extraction",
    "agent-reasoning",
  ]),
  qualityRequirement: z.enum(["standard", "high", "critical"]),
  repeatedPrefixPct: z.coerce
    .number({ invalid_type_error: "Enter a percentage between 0 and 100." })
    .min(0, "Must be 0% or higher.")
    .max(100, "Cannot exceed 100%."),
  batchEligiblePct: z.coerce
    .number({ invalid_type_error: "Enter a percentage between 0 and 100." })
    .min(0, "Must be 0% or higher.")
    .max(100, "Cannot exceed 100%."),
  notes: z.string().max(240, "Notes must be under 240 characters.").optional(),
});

export type WorkloadFormValues = z.infer<typeof workloadSchema>;

export const leadCaptureSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid work or personal email address."),
  companyName: z
    .string()
    .trim()
    .max(80, "Company name must be under 80 characters.")
    .optional(),
  role: z.string().trim().max(60).optional(),
  monthlySpendBand: z.string().optional(),
  consentAccepted: z.boolean().refine((v) => v === true, {
    message: "Please confirm consent before submitting.",
  }),
  marketingConsent: z.boolean().optional(),
});

export type LeadCaptureFormValues = z.infer<typeof leadCaptureSchema>;
