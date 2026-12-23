import type { ProviderId, QualityRequirement, TaskType } from "../../types/workload";

export type FieldProvenance = "explicit" | "inferred" | "missing";

export type ExtractedFieldKey =
  | "name"
  | "taskType"
  | "provider"
  | "modelId"
  | "monthlyRequests"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "qualityRequirement"
  | "repeatedPrefixPct"
  | "batchEligiblePct";

export type FieldProvenanceMap = Record<ExtractedFieldKey, FieldProvenance>;

export interface ExtractedWorkloadDraft {
  name: string;
  taskType: TaskType | null;
  provider: ProviderId | null;
  modelId: string | null;
  monthlyRequests: number | null;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
  qualityRequirement: QualityRequirement | null;
  repeatedPrefixPct: number | null;
  batchEligiblePct: number | null;
  fieldProvenance: FieldProvenanceMap;
  clarificationQuestions: string[];
  extractionSummary: string;
}

export type AnalyzeWorkloadErrorCode =
  | "INVALID_REQUEST"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "DAILY_BUDGET_EXCEEDED"
  | "API_KEY_MISSING"
  | "API_AUTH_ERROR"
  | "TIMEOUT"
  | "MALFORMED_JSON"
  | "SCHEMA_VALIDATION_ERROR"
  | "UPSTREAM_API_ERROR";

export type AnalyzeWorkloadResult =
  | {
      ok: true;
      data: ExtractedWorkloadDraft;
      modelUsed: string;
      usage?: {
        inputTokens: number;
        outputTokens: number;
        estimatedCostUsd: number;
      };
    }
  | {
      ok: false;
      code: AnalyzeWorkloadErrorCode;
      error: string;
      retryable: boolean;
      retryAfterSeconds?: number;
    };
