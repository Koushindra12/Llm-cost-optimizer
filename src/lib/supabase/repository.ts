import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VERIFIED_MODEL_CATALOG } from "../../data/pricing/catalog.ts";
import { calculateTotalMonthlyCost } from "../cost-engine/base-cost.ts";
import { generateDowngradeRecommendations } from "../downgrade-engine/engine.ts";
import { calculateTotalPromptCachingOptimization } from "../caching-engine/caching.ts";
import { calculateTotalBatchOptimization } from "../batch-engine/batch.ts";
import { generateRoutingRecommendations } from "../routing-engine/router.ts";
import { mapDatabaseError } from "./errors.ts";
import type {
  CreateAnalysisReportInput,
  CreateLeadInput,
  UpdateReportSharingInput,
  WorkloadPatchInput,
  WorkloadWriteInput,
} from "./schemas.ts";
import type {
  ActorSession,
  AnalysisReportRow,
  BackendErrorCode,
  FullAnalysisReportBundle,
  LeadRow,
  OptimizationRecommendationRow,
  ReportMetadataRow,
  WorkloadRow,
} from "./types.ts";

export const PRICING_CATALOG_VERSION = "2026-12-21-v1";
export const PRICING_VERIFIED_DATE = "2026-12-21";

export type RepoResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: BackendErrorCode; error: string };

function rowToWorkloadInput(row: WorkloadRow) {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    modelId: row.model_id,
    monthlyRequests: Number(row.monthly_requests),
    avgInputTokens: Number(row.avg_input_tokens),
    avgOutputTokens: Number(row.avg_output_tokens),
    taskType: row.task_type,
    qualityRequirement: row.quality_requirement,
    repeatedPrefixPct: Number(row.repeated_prefix_pct),
    batchEligiblePct: Number(row.batch_eligible_pct),
  };
}

function generateShareSlug(): string {
  return `rep-${crypto.randomBytes(6).toString("hex")}`;
}

export async function listWorkloadsForOwner(
  client: SupabaseClient,
  actor: ActorSession
): Promise<RepoResult<WorkloadRow[]>> {
  const { data, error } = await client
    .from("workloads")
    .select("*")
    .eq("owner_id", actor.ownerId)
    .order("created_at", { ascending: false });

  if (error) {
    const mapped = mapDatabaseError(error);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 200, data: (data ?? []) as WorkloadRow[] };
}

export async function createWorkloadForOwner(
  client: SupabaseClient,
  actor: ActorSession,
  input: WorkloadWriteInput
): Promise<RepoResult<WorkloadRow>> {
  const { data, error } = await client
    .from("workloads")
    .insert({
      owner_id: actor.ownerId,
      user_id: actor.userId,
      name: input.name,
      provider: input.provider,
      model_id: input.modelId,
      monthly_requests: Math.round(input.monthlyRequests),
      avg_input_tokens: Math.round(input.avgInputTokens),
      avg_output_tokens: Math.round(input.avgOutputTokens),
      task_type: input.taskType,
      quality_requirement: input.qualityRequirement,
      repeated_prefix_pct: input.repeatedPrefixPct,
      batch_eligible_pct: input.batchEligiblePct,
      source: input.source,
      inferred_fields: input.inferredFields,
      notes: input.notes ?? null,
    })
    .select("*")
    .single();

  if (error) {
    const mapped = mapDatabaseError(error);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 201, data: data as WorkloadRow };
}

export async function updateWorkloadForOwner(
  client: SupabaseClient,
  actor: ActorSession,
  workloadId: string,
  patch: WorkloadPatchInput
): Promise<RepoResult<WorkloadRow>> {
  const { data: existing, error: fetchError } = await client
    .from("workloads")
    .select("*")
    .eq("id", workloadId)
    .single();

  if (fetchError || !existing) {
    const mapped = fetchError
      ? mapDatabaseError(fetchError)
      : { status: 404, code: "NOT_FOUND" as const, message: "Workload not found." };
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  const row = existing as WorkloadRow;
  if (row.owner_id !== actor.ownerId) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "You do not have permission to update this workload.",
    };
  }

  const nextProvider = patch.provider ?? row.provider;
  const nextModelId = patch.modelId ?? row.model_id;
  if (
    !VERIFIED_MODEL_CATALOG.some(
      (m) => m.modelId === nextModelId && m.providerId === nextProvider
    )
  ) {
    // Allow unverified catalog models only if registered under the catalog
    const { ALL_CATALOG_MODELS } = await import("../../data/pricing/catalog.ts");
    const existsInCatalog = ALL_CATALOG_MODELS.some(
      (m) => m.modelId === nextModelId && m.providerId === nextProvider
    );
    if (!existsInCatalog) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_INPUT",
        error: `Model "${nextModelId}" is not registered under provider "${nextProvider}".`,
      };
    }
  }

  const updatePayload: Record<string, unknown> = {};
  if (patch.name !== undefined) updatePayload.name = patch.name;
  if (patch.provider !== undefined) updatePayload.provider = patch.provider;
  if (patch.modelId !== undefined) updatePayload.model_id = patch.modelId;
  if (patch.monthlyRequests !== undefined)
    updatePayload.monthly_requests = Math.round(patch.monthlyRequests);
  if (patch.avgInputTokens !== undefined)
    updatePayload.avg_input_tokens = Math.round(patch.avgInputTokens);
  if (patch.avgOutputTokens !== undefined)
    updatePayload.avg_output_tokens = Math.round(patch.avgOutputTokens);
  if (patch.taskType !== undefined) updatePayload.task_type = patch.taskType;
  if (patch.qualityRequirement !== undefined)
    updatePayload.quality_requirement = patch.qualityRequirement;
  if (patch.repeatedPrefixPct !== undefined)
    updatePayload.repeated_prefix_pct = patch.repeatedPrefixPct;
  if (patch.batchEligiblePct !== undefined)
    updatePayload.batch_eligible_pct = patch.batchEligiblePct;
  if (patch.notes !== undefined) updatePayload.notes = patch.notes;

  const { data: updated, error: updateError } = await client
    .from("workloads")
    .update(updatePayload)
    .eq("id", workloadId)
    .eq("owner_id", actor.ownerId)
    .select("*")
    .single();

  if (updateError) {
    const mapped = mapDatabaseError(updateError);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 200, data: updated as WorkloadRow };
}

export async function deleteWorkloadForOwner(
  client: SupabaseClient,
  actor: ActorSession,
  workloadId: string
): Promise<RepoResult<{ id: string }>> {
  const { data: existing, error: fetchError } = await client
    .from("workloads")
    .select("id, owner_id")
    .eq("id", workloadId)
    .single();

  if (fetchError || !existing) {
    const mapped = fetchError
      ? mapDatabaseError(fetchError)
      : { status: 404, code: "NOT_FOUND" as const, message: "Workload not found." };
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  if ((existing as { owner_id: string }).owner_id !== actor.ownerId) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "You do not have permission to delete this workload.",
    };
  }

  const { error: deleteError } = await client
    .from("workloads")
    .delete()
    .eq("id", workloadId)
    .eq("owner_id", actor.ownerId);

  if (deleteError) {
    const mapped = mapDatabaseError(deleteError);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 200, data: { id: workloadId } };
}

/**
 * Computes ALL cost and optimization totals exclusively on the server
 * from verified catalog pricing before persisting an analysis report.
 */
export async function createTrustedAnalysisReport(
  client: SupabaseClient,
  actor: ActorSession,
  input: CreateAnalysisReportInput
): Promise<RepoResult<FullAnalysisReportBundle>> {
  let targetWorkloads: Array<ReturnType<typeof rowToWorkloadInput>> = [];
  const workloadIdMap = new Map<string, string>();

  if (input.workloads && input.workloads.length > 0) {
    targetWorkloads = input.workloads.map((w, idx) => ({
      id: `inline-${idx + 1}`,
      name: w.name,
      provider: w.provider,
      modelId: w.modelId,
      monthlyRequests: w.monthlyRequests,
      avgInputTokens: w.avgInputTokens,
      avgOutputTokens: w.avgOutputTokens,
      taskType: w.taskType,
      qualityRequirement: w.qualityRequirement,
      repeatedPrefixPct: w.repeatedPrefixPct,
      batchEligiblePct: w.batchEligiblePct,
    }));
  } else {
    let query = client
      .from("workloads")
      .select("*")
      .eq("owner_id", actor.ownerId);

    if (input.workloadIds && input.workloadIds.length > 0) {
      query = query.in("id", input.workloadIds);
    }

    const { data, error } = await query;
    if (error) {
      const mapped = mapDatabaseError(error);
      return {
        ok: false,
        status: mapped.status,
        code: mapped.code,
        error: mapped.message,
      };
    }

    const rows = (data ?? []) as WorkloadRow[];
    if (input.workloadIds && rows.length !== input.workloadIds.length) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN",
        error:
          "One or more requested workloads do not exist or do not belong to your workspace.",
      };
    }

    targetWorkloads = rows.map((r) => {
      workloadIdMap.set(r.id, r.id);
      return rowToWorkloadInput(r);
    });
  }

  if (targetWorkloads.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error:
        "Save or provide at least one valid workload before generating an analysis report.",
    };
  }

  // Trusted server-side deterministic calculation across all 5 engines
  const baseSummary = calculateTotalMonthlyCost(targetWorkloads);
  const downgradeSummary = generateDowngradeRecommendations(targetWorkloads);
  const cachingSummary = calculateTotalPromptCachingOptimization(targetWorkloads);
  const batchSummary = calculateTotalBatchOptimization(targetWorkloads);
  const routingSummary = generateRoutingRecommendations(targetWorkloads);

  if (baseSummary.totalWorkloadCount === 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error:
        "None of the supplied workloads have verified catalog pricing. Cannot persist verified report totals.",
    };
  }

  const shareSlug = generateShareSlug();
  const expiresAt =
    typeof input.expiresInDays === "number"
      ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString()
      : null;

  const { data: insertedReport, error: reportError } = await client
    .from("analysis_reports")
    .insert({
      owner_id: actor.ownerId,
      user_id: actor.userId,
      share_slug: shareSlug,
      title: input.title,
      is_public: input.isPublic,
      expires_at: expiresAt,
      revoked_at: null,
      currency: "USD",
      workload_count: baseSummary.totalWorkloadCount,
      total_current_monthly_cost: baseSummary.combinedMonthlyCost,
      downgrade_monthly_savings: downgradeSummary.totalMonthlySavings,
      caching_monthly_savings: cachingSummary.totalMonthlyCachingSavings,
      batch_monthly_savings: batchSummary.totalMonthlyBatchSavings,
      routing_monthly_savings: routingSummary.totalMonthlyRoutingSavings,
      report_snapshot: {
        baseSummary,
        downgradeSummary,
        cachingSummary,
        batchSummary,
        routingSummary,
      },
    })
    .select("*")
    .single();

  if (reportError || !insertedReport) {
    const mapped = mapDatabaseError(reportError);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  const reportRow = insertedReport as AnalysisReportRow;

  // Build normalized optimization_recommendations rows from trusted server outputs
  const recInserts: Array<Record<string, unknown>> = [];

  for (const r of downgradeSummary.recommendations) {
    recInserts.push({
      report_id: reportRow.id,
      workload_id: workloadIdMap.get(r.workloadId) ?? null,
      workload_name: r.workloadName,
      method: "model-downgrade",
      status: r.status,
      current_provider: r.currentCost?.provider ?? "unknown",
      current_model_id: r.currentCost?.modelId ?? r.workloadId,
      recommended_provider: r.bestAlternative?.providerId ?? null,
      recommended_model_id: r.bestAlternative?.modelId ?? null,
      current_monthly_cost: r.currentCost?.totalMonthlyCost ?? 0,
      optimized_monthly_cost:
        r.bestAlternative?.alternativeMonthlyCost ??
        r.currentCost?.totalMonthlyCost ??
        0,
      estimated_monthly_savings: r.estimatedMonthlySavings,
      savings_percentage: r.savingsPercentage,
      rationale: r.message,
      trade_offs: r.bestAlternative?.qualityTradeOffs ?? r.message,
    });
  }

  for (const r of cachingSummary.results) {
    recInserts.push({
      report_id: reportRow.id,
      workload_id: workloadIdMap.get(r.workloadId) ?? null,
      workload_name: r.workloadName,
      method: "prompt-caching",
      status: r.status,
      current_provider: r.providerId,
      current_model_id: r.modelId,
      recommended_provider: r.providerId,
      recommended_model_id: r.modelId,
      current_monthly_cost: r.normalTotalMonthlyCost,
      optimized_monthly_cost: r.optimizedTotalMonthlyCost,
      estimated_monthly_savings: r.estimatedMonthlySavings,
      savings_percentage: r.totalWorkloadSavingsPercentage,
      rationale: r.reason,
      trade_offs: r.assumptions.join(" "),
    });
  }

  for (const r of batchSummary.results) {
    recInserts.push({
      report_id: reportRow.id,
      workload_id: workloadIdMap.get(r.workloadId) ?? null,
      workload_name: r.workloadName,
      method: "batch-processing",
      status: r.status,
      current_provider: r.providerId,
      current_model_id: r.modelId,
      recommended_provider: r.providerId,
      recommended_model_id: r.modelId,
      current_monthly_cost: r.normalTotalMonthlyCost,
      optimized_monthly_cost: r.optimizedTotalMonthlyCost,
      estimated_monthly_savings: r.estimatedMonthlySavings,
      savings_percentage: r.savingsPercentage,
      rationale: r.reason,
      trade_offs: r.constraints.join(" "),
    });
  }

  for (const r of routingSummary.results) {
    recInserts.push({
      report_id: reportRow.id,
      workload_id: workloadIdMap.get(r.workloadId) ?? null,
      workload_name: r.workloadName,
      method: "smart-routing",
      status: r.status,
      current_provider: r.currentCost?.provider ?? "unknown",
      current_model_id: r.currentModel?.modelId ?? r.workloadId,
      recommended_provider: r.recommendedCandidate?.providerId ?? null,
      recommended_model_id: r.recommendedCandidate?.modelId ?? null,
      current_monthly_cost: r.currentMonthlyCost,
      optimized_monthly_cost: r.routedMonthlyCost,
      estimated_monthly_savings: r.estimatedMonthlySavings,
      savings_percentage: r.savingsPercentage,
      rationale: r.message,
      trade_offs:
        r.recommendedCandidate?.qualityAndPerformanceTradeOffs ?? r.fallbackPlan,
    });
  }

  let recRows: OptimizationRecommendationRow[] = [];
  if (recInserts.length > 0) {
    const { data: insertedRecs, error: recError } = await client
      .from("optimization_recommendations")
      .insert(recInserts)
      .select("*");

    if (recError) {
      const mapped = mapDatabaseError(recError);
      return {
        ok: false,
        status: mapped.status,
        code: mapped.code,
        error: mapped.message,
      };
    }
    recRows = (insertedRecs ?? []) as OptimizationRecommendationRow[];
  }

  const { data: insertedMeta, error: metaError } = await client
    .from("report_metadata")
    .insert({
      report_id: reportRow.id,
      pricing_catalog_version: PRICING_CATALOG_VERSION,
      pricing_verified_date: PRICING_VERIFIED_DATE,
      pricing_currency: "USD",
      verified_model_count: VERIFIED_MODEL_CATALOG.length,
      unverified_workload_count: baseSummary.invalidWorkloads.length,
      engine_versions: {
        costEngine: "1.0.0",
        downgradeEngine: "1.0.0",
        cachingEngine: "1.0.0",
        batchEngine: "1.0.0",
        routingEngine: "1.0.0",
      },
      calculation_notes:
        "All levers evaluated independently against deterministic verified catalog base cost to prevent double counting.",
    })
    .select("*")
    .single();

  if (metaError) {
    const mapped = mapDatabaseError(metaError);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return {
    ok: true,
    status: 201,
    data: {
      report: reportRow,
      recommendations: recRows,
      metadata: insertedMeta as ReportMetadataRow,
    },
  };
}

export async function listReportsForOwner(
  client: SupabaseClient,
  actor: ActorSession
): Promise<RepoResult<AnalysisReportRow[]>> {
  const { data, error } = await client
    .from("analysis_reports")
    .select("*")
    .eq("owner_id", actor.ownerId)
    .order("created_at", { ascending: false });

  if (error) {
    const mapped = mapDatabaseError(error);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 200, data: (data ?? []) as AnalysisReportRow[] };
}

export async function getReportByIdOrSlug(
  client: SupabaseClient,
  idOrSlug: string,
  actor: ActorSession | null,
  options?: { now?: number }
): Promise<RepoResult<FullAnalysisReportBundle>> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idOrSlug
    );

  const { data: report, error: reportError } = await client
    .from("analysis_reports")
    .select("*")
    .eq(isUuid ? "id" : "share_slug", idOrSlug)
    .single();

  if (reportError || !report) {
    const mapped = reportError
      ? mapDatabaseError(reportError)
      : { status: 404, code: "NOT_FOUND" as const, message: "Report not found." };
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  const reportRow = report as AnalysisReportRow;
  const isOwner = Boolean(actor && reportRow.owner_id === actor.ownerId);
  const nowMs = options?.now ?? Date.now();

  if (!isOwner) {
    if (!reportRow.is_public) {
      if (!actor) {
        return {
          ok: false,
          status: 401,
          code: "UNAUTHORIZED",
          error: "Authentication is required to view this private report.",
        };
      }
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN",
        error: "You do not have permission to view this private report.",
      };
    }

    if (reportRow.revoked_at) {
      return {
        ok: false,
        status: 410,
        code: "REPORT_REVOKED",
        error: "This shared report link has been revoked by its owner.",
      };
    }

    if (
      reportRow.expires_at &&
      new Date(reportRow.expires_at).getTime() <= nowMs
    ) {
      return {
        ok: false,
        status: 410,
        code: "REPORT_EXPIRED",
        error: "This shared report link has expired.",
      };
    }
  }

  const [{ data: recs }, { data: meta }] = await Promise.all([
    client
      .from("optimization_recommendations")
      .select("*")
      .eq("report_id", reportRow.id),
    client
      .from("report_metadata")
      .select("*")
      .eq("report_id", reportRow.id)
      .single(),
  ]);

  // Strip owner/user IDs when returning a public report
  const sanitizedReport: AnalysisReportRow = !isOwner
    ? { ...reportRow, owner_id: "public", user_id: null }
    : reportRow;

  return {
    ok: true,
    status: 200,
    data: {
      report: sanitizedReport,
      recommendations: (recs ?? []) as OptimizationRecommendationRow[],
      metadata: (meta as ReportMetadataRow | null) ?? null,
    },
  };
}

export async function updateReportSharingForOwner(
  client: SupabaseClient,
  actor: ActorSession,
  idOrSlug: string,
  input: UpdateReportSharingInput
): Promise<RepoResult<AnalysisReportRow>> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idOrSlug
    );

  const { data: existing, error: fetchError } = await client
    .from("analysis_reports")
    .select("*")
    .eq(isUuid ? "id" : "share_slug", idOrSlug)
    .single();

  if (fetchError || !existing) {
    const mapped = fetchError
      ? mapDatabaseError(fetchError)
      : { status: 404, code: "NOT_FOUND" as const, message: "Report not found." };
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  const row = existing as AnalysisReportRow;
  if (row.owner_id !== actor.ownerId) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "You do not have permission to modify sharing settings for this report.",
    };
  }

  const patch: Record<string, unknown> = {};
  if (input.revoke === true) {
    patch.is_public = false;
    patch.revoked_at = new Date().toISOString();
  } else if (input.revoke === false) {
    patch.revoked_at = null;
  }

  if (input.isPublic !== undefined) {
    patch.is_public = input.isPublic;
    if (input.isPublic && input.revoke !== true) {
      patch.revoked_at = null;
    }
  }

  if (input.expiresInDays !== undefined) {
    patch.expires_at =
      input.expiresInDays === null
        ? null
        : new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString();
  }

  const { data: updated, error: updateError } = await client
    .from("analysis_reports")
    .update(patch)
    .eq("id", row.id)
    .eq("owner_id", actor.ownerId)
    .select("*")
    .single();

  if (updateError || !updated) {
    const mapped = mapDatabaseError(updateError);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  return { ok: true, status: 200, data: updated as AnalysisReportRow };
}

export async function saveLeadRecord(
  client: SupabaseClient,
  actor: ActorSession | null,
  input: CreateLeadInput
): Promise<RepoResult<{ id: string; consentTimestamp: string }>> {
  const consentTimestamp = new Date().toISOString();
  const { data, error } = await client
    .from("leads")
    .insert({
      owner_id: actor?.ownerId ?? null,
      user_id: actor?.userId ?? null,
      report_id: input.reportId ?? null,
      email: input.email.toLowerCase(),
      company_name: input.companyName ?? null,
      role: input.role ?? null,
      monthly_spend_band: input.monthlySpendBand ?? null,
      consent_accepted: true,
      marketing_consent: input.marketingConsent ?? false,
      consent_timestamp: consentTimestamp,
    })
    .select("id, consent_timestamp")
    .single();

  if (error || !data) {
    const mapped = mapDatabaseError(error);
    return {
      ok: false,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }

  const inserted = data as Pick<LeadRow, "id" | "consent_timestamp">;
  return {
    ok: true,
    status: 201,
    data: {
      id: inserted.id,
      consentTimestamp: inserted.consent_timestamp,
    },
  };
}
