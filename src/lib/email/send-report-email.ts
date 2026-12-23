import { Resend } from "resend";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_WORKLOADS } from "../../data/demo-workloads.ts";
import { VERIFIED_PROVIDERS } from "../../data/pricing/catalog.ts";
import { calculateTotalMonthlyCost } from "../cost-engine/base-cost.ts";
import { generateDowngradeRecommendations } from "../downgrade-engine/engine.ts";
import { calculateTotalPromptCachingOptimization } from "../caching-engine/caching.ts";
import { calculateTotalBatchOptimization } from "../batch-engine/batch.ts";
import { generateRoutingRecommendations } from "../routing-engine/router.ts";
import { InMemoryRateLimiter } from "../gemini-analyzer/rate-limit.ts";
import { resolveActorSession } from "../supabase/auth.ts";
import {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  getReportByIdOrSlug,
} from "../supabase/repository.ts";
import { workloadWriteSchema } from "../supabase/schemas.ts";
import {
  createSupabaseAuthClient,
  createSupabaseServiceClient,
} from "../supabase/server.ts";
import { renderReportEmailHtml, renderReportEmailText } from "./template.ts";
import type {
  EmailReportSummary,
  ResendLikeClient,
  SendEmailErrorCode,
} from "./types.ts";

export const sendReportEmailRequestSchema = z
  .object({
    recipientEmail: z
      .string()
      .trim()
      .email("Please enter a valid recipient email address.")
      .max(254),
    reportIdOrSlug: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(2).max(120).optional(),
    idempotencyKey: z.string().trim().min(8).max(120).optional(),
    workloads: z.array(workloadWriteSchema).min(1).max(50).optional(),
  })
  .strict();

const emailRateLimiter = new InMemoryRateLimiter();
const recentSubmissionKeys = new Map<string, number>();
const DEDUP_WINDOW_MS = 60_000;

function jsonResponse(
  body: unknown,
  status: number,
  headers?: HeadersInit
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(headers ?? {}),
    },
  });
}

function buildTrustedSummaryFromWorkloads(
  title: string,
  shareUrl: string | null,
  workloads: Array<{
    id: string;
    name: string;
    provider: "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq";
    modelId: string;
    monthlyRequests: number;
    avgInputTokens: number;
    avgOutputTokens: number;
    taskType:
      | "customer-support"
      | "code-generation"
      | "summarization"
      | "classification"
      | "rag-qa"
      | "data-extraction"
      | "agent-reasoning";
    qualityRequirement: "standard" | "high" | "critical";
    repeatedPrefixPct: number;
    batchEligiblePct: number;
  }>
): EmailReportSummary {
  const base = calculateTotalMonthlyCost(workloads);
  const downgrade = generateDowngradeRecommendations(workloads);
  const caching = calculateTotalPromptCachingOptimization(workloads);
  const batch = calculateTotalBatchOptimization(workloads);
  const routing = generateRoutingRecommendations(workloads);

  const levers = [
    { label: "Model Downgrade", savings: downgrade.totalMonthlySavings },
    { label: "Prompt Caching", savings: caching.totalMonthlyCachingSavings },
    { label: "Batch Processing", savings: batch.totalMonthlyBatchSavings },
    { label: "Smart Routing", savings: routing.totalMonthlyRoutingSavings },
  ].sort((a, b) => b.savings - a.savings);

  const best = levers[0];
  const optimizedMonthlyCost = Math.max(
    base.combinedMonthlyCost - best.savings,
    0
  );

  return {
    title,
    shareUrl,
    pricingCatalogVersion: PRICING_CATALOG_VERSION,
    pricingVerifiedDate: PRICING_VERIFIED_DATE,
    workloadCount: base.totalWorkloadCount,
    currentMonthlyCost: base.combinedMonthlyCost,
    optimizedMonthlyCost,
    bestSingleLeverLabel: best.label,
    bestMonthlySavings: best.savings,
    bestAnnualSavings: best.savings * 12,
    downgradeMonthlySavings: downgrade.totalMonthlySavings,
    cachingMonthlySavings: caching.totalMonthlyCachingSavings,
    batchMonthlySavings: batch.totalMonthlyBatchSavings,
    routingMonthlySavings: routing.totalMonthlyRoutingSavings,
    workloadLines: base.workloadResults.map((w) => ({
      name: w.workloadName,
      providerAndModel: `${VERIFIED_PROVIDERS[w.provider].shortName} · ${w.modelName}`,
      monthlyCost: w.totalMonthlyCost,
    })),
  };
}

export interface SendReportEmailDeps {
  env?: Record<string, string | undefined>;
  resendClient?: ResendLikeClient;
  serviceClient?: SupabaseClient | null;
  authClient?: SupabaseClient | null;
  rateLimiter?: InMemoryRateLimiter;
  dedupMap?: Map<string, number>;
  now?: number;
}

export async function handleSendReportEmailRequest(
  request: Request,
  deps?: SendReportEmailDeps
): Promise<Response> {
  const env = deps?.env ?? process.env;
  const now = deps?.now ?? Date.now();
  const limiter = deps?.rateLimiter ?? emailRateLimiter;
  const dedupMap = deps?.dedupMap ?? recentSubmissionKeys;

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "local-client";
  const rate = limiter.check(clientIp, {
    maxRequests: 5,
    windowMs: 300_000,
    now,
  });
  if (!rate.allowed) {
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "RATE_LIMITED" satisfies SendEmailErrorCode,
        error: `Email rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before sending another report.`,
      },
      429,
      { "Retry-After": String(rate.retryAfterSeconds) }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "INVALID_INPUT" satisfies SendEmailErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = sendReportEmailRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "INVALID_INPUT" satisfies SendEmailErrorCode,
        error:
          parsed.error.issues[0]?.message ?? "Invalid email request payload.",
      },
      400
    );
  }

  const { recipientEmail, reportIdOrSlug, idempotencyKey } = parsed.data;
  const normalizedEmail = recipientEmail.toLowerCase();

  // Prevent duplicate accidental submissions
  const dedupKey = idempotencyKey
    ? `idemp:${idempotencyKey}`
    : `auto:${clientIp}:${normalizedEmail}:${reportIdOrSlug ?? parsed.data.title ?? "default"}`;

  // Prune expired dedup entries
  for (const [key, expiresAt] of dedupMap.entries()) {
    if (expiresAt <= now) {
      dedupMap.delete(key);
    }
  }

  if (dedupMap.has(dedupKey)) {
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "DUPLICATE_SUBMISSION" satisfies SendEmailErrorCode,
        error:
          "Duplicate email submission detected. Wait 60 seconds or refresh before sending again.",
      },
      409
    );
  }

  // Server-only RESEND_API_KEY check
  const resendApiKey = (env.RESEND_API_KEY ?? "").trim();
  if (!resendApiKey && !deps?.resendClient) {
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "EMAIL_NOT_CONFIGURED" satisfies SendEmailErrorCode,
        error:
          "RESEND_API_KEY is not configured on the server. Email delivery is unavailable.",
      },
      503
    );
  }

  const fromAddress =
    (env.RESEND_FROM_EMAIL ?? "").trim() ||
    "LLM Cost Optimizer <onboarding@resend.dev>";
  const appBaseUrl = (env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000")
    .trim()
    .replace(/\/$/, "");

  const serviceClient =
    deps?.serviceClient !== undefined
      ? deps.serviceClient
      : createSupabaseServiceClient(env);
  const authClient =
    deps?.authClient !== undefined
      ? deps.authClient
      : createSupabaseAuthClient(env);
  const actor = await resolveActorSession(request, { authClient, env });

  // Build trusted summary on server
  let summary: EmailReportSummary;
  let resolvedReportId: string | null = null;

  if (reportIdOrSlug && reportIdOrSlug !== "demo-123") {
    if (!serviceClient) {
      return jsonResponse(
        {
          ok: false,
          status: "failed",
          code: "REPORT_NOT_FOUND" satisfies SendEmailErrorCode,
          error: "Saved report lookup requires Supabase configuration.",
        },
        404
      );
    }
    const reportRes = await getReportByIdOrSlug(
      serviceClient,
      reportIdOrSlug,
      actor,
      { now }
    );
    if (!reportRes.ok) {
      return jsonResponse(
        {
          ok: false,
          status: "failed",
          code:
            reportRes.status === 401
              ? ("UNAUTHORIZED" satisfies SendEmailErrorCode)
              : reportRes.status === 403
                ? ("FORBIDDEN" satisfies SendEmailErrorCode)
                : ("REPORT_NOT_FOUND" satisfies SendEmailErrorCode),
          error: reportRes.error,
        },
        reportRes.status
      );
    }

    const { report, metadata } = reportRes.data;
    resolvedReportId = report.id;
    const levers = [
      {
        label: "Model Downgrade",
        savings: Number(report.downgrade_monthly_savings),
      },
      {
        label: "Prompt Caching",
        savings: Number(report.caching_monthly_savings),
      },
      {
        label: "Batch Processing",
        savings: Number(report.batch_monthly_savings),
      },
      {
        label: "Smart Routing",
        savings: Number(report.routing_monthly_savings),
      },
    ].sort((a, b) => b.savings - a.savings);

    const best = levers[0];
    const current = Number(report.total_current_monthly_cost);
    const snapshotBase = (
      report.report_snapshot as {
        baseSummary?: {
          workloadResults?: Array<{
            workloadName: string;
            provider: keyof typeof VERIFIED_PROVIDERS;
            modelName: string;
            totalMonthlyCost: number;
          }>;
        };
      }
    )?.baseSummary?.workloadResults;

    summary = {
      title: report.title,
      shareUrl: report.is_public
        ? `${appBaseUrl}/report/${report.share_slug}`
        : null,
      pricingCatalogVersion:
        metadata?.pricing_catalog_version ?? PRICING_CATALOG_VERSION,
      pricingVerifiedDate:
        metadata?.pricing_verified_date ?? PRICING_VERIFIED_DATE,
      workloadCount: report.workload_count,
      currentMonthlyCost: current,
      optimizedMonthlyCost: Math.max(current - best.savings, 0),
      bestSingleLeverLabel: best.label,
      bestMonthlySavings: best.savings,
      bestAnnualSavings: best.savings * 12,
      downgradeMonthlySavings: Number(report.downgrade_monthly_savings),
      cachingMonthlySavings: Number(report.caching_monthly_savings),
      batchMonthlySavings: Number(report.batch_monthly_savings),
      routingMonthlySavings: Number(report.routing_monthly_savings),
      workloadLines: (snapshotBase ?? []).map((w) => ({
        name: w.workloadName,
        providerAndModel: `${VERIFIED_PROVIDERS[w.provider]?.shortName ?? w.provider} · ${w.modelName}`,
        monthlyCost: w.totalMonthlyCost,
      })),
    };
  } else if (parsed.data.workloads && parsed.data.workloads.length > 0) {
    summary = buildTrustedSummaryFromWorkloads(
      parsed.data.title ?? "LLM Cost & Optimization Analysis",
      null,
      parsed.data.workloads.map((w, idx) => ({ ...w, id: `inline-${idx}` }))
    );
  } else {
    summary = buildTrustedSummaryFromWorkloads(
      parsed.data.title ?? "LLM Cost Analysis (Demo Snapshot)",
      `${appBaseUrl}/report/demo-123`,
      DEMO_WORKLOADS
    );
  }

  // Record dedup lock before external call
  dedupMap.set(dedupKey, now + DEDUP_WINDOW_MS);

  const resend: ResendLikeClient =
    deps?.resendClient ?? (new Resend(resendApiKey) as unknown as ResendLikeClient);

  const safeSubject = `${summary.title} — LLM Cost Analysis`
    .replace(/[\r\n]+/g, " ")
    .trim();

  let sendResult;
  try {
    sendResult = await resend.emails.send(
      {
        from: fromAddress,
        to: [normalizedEmail],
        subject: safeSubject,
        html: renderReportEmailHtml(summary),
        text: renderReportEmailText(summary),
      },
      idempotencyKey ? { idempotencyKey } : undefined
    );
  } catch {
    // Allow retry after provider network failure
    dedupMap.delete(dedupKey);
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: "PROVIDER_ERROR" satisfies SendEmailErrorCode,
        error: "Unable to reach email provider. Please try again shortly.",
      },
      502
    );
  }

  if (sendResult.error || !sendResult.data?.id) {
    dedupMap.delete(dedupKey);
    const isRateLimit = sendResult.error?.statusCode === 429;
    return jsonResponse(
      {
        ok: false,
        status: "failed",
        code: isRateLimit
          ? ("PROVIDER_RATE_LIMIT" satisfies SendEmailErrorCode)
          : ("PROVIDER_ERROR" satisfies SendEmailErrorCode),
        error:
          sendResult.error?.message ??
          "Email provider did not confirm delivery.",
      },
      isRateLimit ? 429 : 502
    );
  }

  // Best-effort audit log in Supabase if configured
  if (serviceClient) {
    try {
      await serviceClient.from("email_deliveries").insert({
        report_id: resolvedReportId,
        owner_id: actor?.ownerId ?? `ip:${clientIp}`,
        recipient_email: normalizedEmail,
        idempotency_key: idempotencyKey ?? dedupKey,
        status: "sent",
        provider_message_id: sendResult.data.id,
      });
    } catch {
      // Non-fatal: email was already confirmed sent by Resend
    }
  }

  return jsonResponse(
    {
      ok: true,
      status: "sent",
      messageId: sendResult.data.id,
      recipientEmail: normalizedEmail,
    },
    200
  );
}
