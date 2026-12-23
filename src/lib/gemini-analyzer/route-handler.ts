import { analyzeWorkloadWithGemini, type GeminiClientOptions } from "./client.ts";
import {
  analyzerRateLimiter,
  type InMemoryRateLimiter,
} from "./rate-limit.ts";
import {
  MAX_REQUEST_BODY_BYTES,
  analyzeWorkloadRequestSchema,
} from "./schemas.ts";
import {
  DEFAULT_ESTIMATED_CALL_COST_USD,
  aiDailyUsageTracker,
  resolveDailyBudgetUsd,
  type DailyAiUsageTracker,
} from "./usage-cap.ts";
import type { AnalyzeWorkloadErrorCode } from "./types.ts";

export interface RouteHandlerDeps {
  apiKey?: string;
  model?: string;
  rateLimiter?: InMemoryRateLimiter;
  usageTracker?: DailyAiUsageTracker;
  dailyBudgetUsd?: number;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  now?: number;
}

function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  const realIp = request.headers.get("x-real-ip");
  return realIp?.trim() || "local-client";
}

function statusForErrorCode(code: AnalyzeWorkloadErrorCode): number {
  switch (code) {
    case "INVALID_REQUEST":
      return 400;
    case "PAYLOAD_TOO_LARGE":
      return 413;
    case "RATE_LIMITED":
    case "DAILY_BUDGET_EXCEEDED":
      return 429;
    case "API_KEY_MISSING":
      return 503;
    case "API_AUTH_ERROR":
      return 502;
    case "TIMEOUT":
      return 504;
    case "MALFORMED_JSON":
    case "SCHEMA_VALIDATION_ERROR":
    case "UPSTREAM_API_ERROR":
    default:
      return 502;
  }
}

function jsonResponse(
  body: unknown,
  init: { status: number; headers?: HeadersInit }
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

export async function handleAnalyzeWorkloadRequest(
  request: Request,
  deps?: RouteHandlerDeps
): Promise<Response> {
  // 1. Check declared Content-Length before reading body
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
      return jsonResponse(
        {
          ok: false,
          code: "PAYLOAD_TOO_LARGE" satisfies AnalyzeWorkloadErrorCode,
          error: `Request payload exceeds the ${MAX_REQUEST_BODY_BYTES} byte limit.`,
          retryable: false,
        },
        { status: 413 }
      );
    }
  }

  // 2. Enforce basic sliding-window rate limiting
  const rateLimiter = deps?.rateLimiter ?? analyzerRateLimiter;
  const clientKey = getClientIdentifier(request);
  const rateCheck = rateLimiter.check(clientKey, { now: deps?.now });
  if (!rateCheck.allowed) {
    return jsonResponse(
      {
        ok: false,
        code: "RATE_LIMITED" satisfies AnalyzeWorkloadErrorCode,
        error: `Too many analysis requests. Please retry in ${rateCheck.retryAfterSeconds}s or use manual workload entry.`,
        retryable: true,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateCheck.retryAfterSeconds),
        },
      }
    );
  }

  // 3. Read raw body and enforce exact byte limit
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_REQUEST" satisfies AnalyzeWorkloadErrorCode,
        error: "Unable to read request body.",
        retryable: false,
      },
      { status: 400 }
    );
  }

  if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse(
      {
        ok: false,
        code: "PAYLOAD_TOO_LARGE" satisfies AnalyzeWorkloadErrorCode,
        error: `Request payload exceeds the ${MAX_REQUEST_BODY_BYTES} byte limit.`,
        retryable: false,
      },
      { status: 413 }
    );
  }

  // 4. Parse JSON & validate schema
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_REQUEST" satisfies AnalyzeWorkloadErrorCode,
        error: "Request body must be valid JSON.",
        retryable: false,
      },
      { status: 400 }
    );
  }

  const reqValidation = analyzeWorkloadRequestSchema.safeParse(parsedJson);
  if (!reqValidation.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_REQUEST" satisfies AnalyzeWorkloadErrorCode,
        error:
          reqValidation.error.issues[0]?.message ??
          "Invalid workload description.",
        retryable: false,
      },
      { status: 400 }
    );
  }

  // 5. Enforce configurable daily AI spend cap ($5/day default)
  const usageTracker = deps?.usageTracker ?? aiDailyUsageTracker;
  const budgetUsd =
    deps?.dailyBudgetUsd !== undefined
      ? deps.dailyBudgetUsd
      : resolveDailyBudgetUsd(process.env);
  const now = deps?.now ?? Date.now();
  const budgetCheck = usageTracker.reserve({
    estimatedCostUsd: DEFAULT_ESTIMATED_CALL_COST_USD,
    budgetUsd,
    now,
  });
  if (!budgetCheck.allowed) {
    return jsonResponse(
      {
        ok: false,
        code: "DAILY_BUDGET_EXCEEDED" satisfies AnalyzeWorkloadErrorCode,
        error: `Daily AI analysis budget ($${budgetCheck.budgetUsd.toFixed(2)}/day) has been reached. Try again after UTC reset or use the Manual Entry Fallback.`,
        retryable: false,
        retryAfterSeconds: budgetCheck.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(budgetCheck.retryAfterSeconds),
        },
      }
    );
  }

  // 6. Call Gemini exclusively on server using server env var
  const geminiOptions: GeminiClientOptions = {
    description: reqValidation.data.description,
    apiKey: deps?.apiKey !== undefined ? deps.apiKey : process.env.GEMINI_API_KEY,
    model: deps?.model !== undefined ? deps.model : process.env.GEMINI_MODEL,
    fetchFn: deps?.fetchFn,
    timeoutMs: deps?.timeoutMs,
  };

  const result = await analyzeWorkloadWithGemini(geminiOptions);

  if (!result.ok) {
    if (result.code === "API_KEY_MISSING") {
      usageTracker.reconcile({
        dayKey: budgetCheck.dayKey,
        reservedUsd: DEFAULT_ESTIMATED_CALL_COST_USD,
        actualUsd: 0,
      });
    }
    return jsonResponse(result, {
      status: statusForErrorCode(result.code),
    });
  }

  if (result.usage && (result.usage.inputTokens > 0 || result.usage.outputTokens > 0)) {
    usageTracker.reconcile({
      dayKey: budgetCheck.dayKey,
      reservedUsd: DEFAULT_ESTIMATED_CALL_COST_USD,
      actualUsd: result.usage.estimatedCostUsd,
    });
  }

  return jsonResponse(result, { status: 200 });
}
