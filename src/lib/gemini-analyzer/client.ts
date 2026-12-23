import {
  GEMINI_ANALYZER_SYSTEM_INSTRUCTION,
  GEMINI_RESPONSE_JSON_SCHEMA,
  buildUntrustedUserContent,
} from "./prompt.ts";
import {
  geminiExtractedResponseSchema,
  isKnownCatalogModel,
} from "./schemas.ts";
import type {
  AnalyzeWorkloadResult,
  ExtractedFieldKey,
  ExtractedWorkloadDraft,
} from "./types.ts";

import { calculateTokenSpendUsd } from "./usage-cap.ts";

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_OUTPUT_TOKENS = 1024;

export interface GeminiClientOptions {
  description: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

function stripMarkdownJsonFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function reconcileExtractedDraft(
  raw: ExtractedWorkloadDraft
): ExtractedWorkloadDraft {
  const next: ExtractedWorkloadDraft = {
    ...raw,
    fieldProvenance: { ...raw.fieldProvenance },
    clarificationQuestions: [...raw.clarificationQuestions],
  };

  // Validate catalog modelId if Gemini returned one
  if (next.modelId !== null && !isKnownCatalogModel(next.modelId, next.provider)) {
    next.modelId = null;
    next.fieldProvenance.modelId = "missing";
  }

  const allKeys: ExtractedFieldKey[] = [
    "name",
    "taskType",
    "provider",
    "modelId",
    "monthlyRequests",
    "avgInputTokens",
    "avgOutputTokens",
    "qualityRequirement",
    "repeatedPrefixPct",
    "batchEligiblePct",
  ];

  // Enforce consistency: any null value MUST be marked "missing"
  for (const key of allKeys) {
    if (next[key] === null) {
      next.fieldProvenance[key] = "missing";
    }
  }

  // Ensure essential missing fields surface a clarification question
  const essentialMissingChecks: Array<{
    key: ExtractedFieldKey;
    question: string;
  }> = [
    {
      key: "monthlyRequests",
      question: "Approximately how many requests per month does this workload handle?",
    },
    {
      key: "avgInputTokens",
      question:
        "What is the average input prompt length (in tokens) per request?",
    },
    {
      key: "avgOutputTokens",
      question:
        "What is the average output response length (in tokens) per request?",
    },
    {
      key: "provider",
      question:
        "Which AI provider (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, or Groq) are you currently using?",
    },
    {
      key: "modelId",
      question:
        "Which specific model ID are you currently running for this workload?",
    },
  ];

  for (const item of essentialMissingChecks) {
    if (next[item.key] === null) {
      const alreadyMentioned = next.clarificationQuestions.some((q) =>
        q.toLowerCase().includes(item.key.replace(/[A-Z]/g, " $&").toLowerCase().split(" ")[0])
      );
      if (!alreadyMentioned && next.clarificationQuestions.length < 6) {
        next.clarificationQuestions.push(item.question);
      }
    }
  }

  return next;
}

/**
 * Calls the official Google Gemini REST API using server-only credentials
 * and validates the returned structured JSON against strict Zod schemas.
 */
export async function analyzeWorkloadWithGemini(
  options: GeminiClientOptions
): Promise<AnalyzeWorkloadResult> {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      code: "API_KEY_MISSING",
      error:
        "GEMINI_API_KEY is not configured on the server. Configure it in .env.local or use the manual workload form below.",
      retryable: false,
    };
  }

  const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchFn ?? fetch;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Pass API key via header so it never appears in URLs or access logs
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: GEMINI_ANALYZER_SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: buildUntrustedUserContent(options.description) }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_JSON_SCHEMA,
        },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        code: "TIMEOUT",
        error: `Gemini analysis timed out after ${Math.round(timeoutMs / 1000)}s. Please retry or use manual entry.`,
        retryable: true,
      };
    }
    return {
      ok: false,
      code: "UPSTREAM_API_ERROR",
      error:
        "Unable to reach the Gemini API service. Please retry or use manual entry.",
      retryable: true,
    };
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 429) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      error:
        "Gemini API rate limit reached. Please wait a moment and retry, or enter your workload manually.",
      retryable: true,
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      code: "API_AUTH_ERROR",
      error:
        "Server Gemini API credentials were rejected by Google Gemini API. Verify GEMINI_API_KEY on the server or use manual entry.",
      retryable: false,
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      code: "UPSTREAM_API_ERROR",
      error: `Gemini API returned HTTP ${response.status}. Please retry or use manual entry.`,
      retryable: response.status >= 500,
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      code: "MALFORMED_JSON",
      error: "Gemini API returned an invalid JSON envelope.",
      retryable: true,
    };
  }

  const envelope = payload as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const rawText = envelope?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return {
      ok: false,
      code: "MALFORMED_JSON",
      error: "Gemini API returned an empty response payload.",
      retryable: true,
    };
  }

  let parsedContent: unknown;
  try {
    parsedContent = JSON.parse(stripMarkdownJsonFences(rawText));
  } catch {
    return {
      ok: false,
      code: "MALFORMED_JSON",
      error: "Gemini response could not be parsed as valid JSON.",
      retryable: true,
    };
  }

  const validated = geminiExtractedResponseSchema.safeParse(parsedContent);
  if (!validated.success) {
    return {
      ok: false,
      code: "SCHEMA_VALIDATION_ERROR",
      error:
        "Gemini response failed structured schema validation (invalid field types or numeric bounds).",
      retryable: true,
    };
  }

  const inputTokens = envelope?.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = envelope?.usageMetadata?.candidatesTokenCount ?? 0;

  return {
    ok: true,
    data: reconcileExtractedDraft(validated.data),
    modelUsed: model,
    usage: {
      inputTokens,
      outputTokens,
      estimatedCostUsd: calculateTokenSpendUsd(inputTokens, outputTokens),
    },
  };
}
