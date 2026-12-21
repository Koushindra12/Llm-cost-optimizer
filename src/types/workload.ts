export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "groq";

export type TaskType =
  | "customer-support"
  | "code-generation"
  | "summarization"
  | "classification"
  | "rag-qa"
  | "data-extraction"
  | "agent-reasoning";

export type QualityRequirement = "standard" | "high" | "critical";

export interface WorkloadItem {
  id: string;
  name: string;
  provider: ProviderId;
  modelId: string;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPct: number; // 0 - 100
  batchEligiblePct: number; // 0 - 100
  source?: "manual" | "ai-extracted" | "demo";
  inferredFields?: string[];
  notes?: string;
}

export interface LeadCaptureEntry {
  email: string;
  companyName?: string;
  role?: string;
  monthlySpendBand?: string;
  submittedAt: string;
}
