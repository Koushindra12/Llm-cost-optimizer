import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WORKSPACE_COOKIE_NAME,
  parseCookieValue,
  resolveActorSession,
  signWorkspaceId,
  verifyWorkspaceToken,
} from "./auth.ts";
import {
  createTrustedAnalysisReport,
  createWorkloadForOwner,
  deleteWorkloadForOwner,
  getReportByIdOrSlug,
  listReportsForOwner,
  listWorkloadsForOwner,
  saveLeadRecord,
  updateReportSharingForOwner,
  updateWorkloadForOwner,
} from "./repository.ts";
import {
  createAnalysisReportSchema,
  createLeadSchema,
  updateReportSharingSchema,
  uuidSchema,
  workloadPatchSchema,
  workloadWriteSchema,
} from "./schemas.ts";
import { InMemoryRateLimiter } from "../gemini-analyzer/rate-limit.ts";
import {
  createSupabaseAuthClient,
  createSupabaseServiceClient,
  getSupabaseServerConfig,
} from "./server.ts";
import type { BackendErrorCode } from "./types.ts";

export interface SupabaseRouteDeps {
  serviceClient?: SupabaseClient | null;
  authClient?: SupabaseClient | null;
  env?: Record<string, string | undefined>;
}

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

function getClients(deps?: SupabaseRouteDeps): {
  serviceClient: SupabaseClient | null;
  authClient: SupabaseClient | null;
} {
  const serviceClient =
    deps?.serviceClient !== undefined
      ? deps.serviceClient
      : createSupabaseServiceClient(deps?.env);
  const authClient =
    deps?.authClient !== undefined
      ? deps.authClient
      : createSupabaseAuthClient(deps?.env);
  return { serviceClient, authClient };
}

function notConfiguredResponse(): Response {
  return jsonResponse(
    {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED" satisfies BackendErrorCode,
      error:
        "Supabase backend is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.",
    },
    503
  );
}

function unauthorizedResponse(): Response {
  return jsonResponse(
    {
      ok: false,
      code: "UNAUTHORIZED" satisfies BackendErrorCode,
      error: "Valid authentication or workspace session is required.",
    },
    401
  );
}

export async function handleCreateWorkspaceSession(
  request: Request,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const env = deps?.env ?? process.env;
  const configured =
    deps?.serviceClient !== undefined
      ? deps.serviceClient !== null
      : getSupabaseServerConfig(env) !== null;

  if (!configured) {
    return jsonResponse(
      {
        ok: true,
        configured: false,
        mode: "local-demo",
      },
      200
    );
  }

  const existingToken = parseCookieValue(
    request.headers.get("cookie"),
    WORKSPACE_COOKIE_NAME
  );
  const verifiedExisting = existingToken
    ? verifyWorkspaceToken(existingToken, env)
    : null;

  if (verifiedExisting) {
    return jsonResponse(
      {
        ok: true,
        configured: true,
        mode: "workspace-cookie",
      },
      200
    );
  }

  let signed: string;
  try {
    const newWorkspaceId = crypto.randomUUID();
    signed = signWorkspaceId(newWorkspaceId, env);
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "SUPABASE_NOT_CONFIGURED" satisfies BackendErrorCode,
        error: "WORKSPACE_SESSION_SECRET must be configured in production.",
      },
      503
    );
  }

  const secureFlag = env.NODE_ENV === "production" ? "; Secure" : "";
  return jsonResponse(
    {
      ok: true,
      configured: true,
      mode: "workspace-cookie",
    },
    200,
    {
      "Set-Cookie": `${WORKSPACE_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secureFlag}`,
    }
  );
}

export async function handleGetWorkloads(
  request: Request,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  const res = await listWorkloadsForOwner(serviceClient, actor);
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleCreateWorkload(
  request: Request,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = workloadWriteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: parsed.error.issues[0]?.message ?? "Invalid workload input.",
      },
      400
    );
  }

  const res = await createWorkloadForOwner(serviceClient, actor, parsed.data);
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleUpdateWorkload(
  request: Request,
  workloadId: string,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  const idCheck = uuidSchema.safeParse(workloadId);
  if (!idCheck.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: idCheck.error.issues[0]?.message ?? "Invalid workload ID.",
      },
      400
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = workloadPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: parsed.error.issues[0]?.message ?? "Invalid workload patch.",
      },
      400
    );
  }

  const res = await updateWorkloadForOwner(
    serviceClient,
    actor,
    idCheck.data,
    parsed.data
  );
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleDeleteWorkload(
  request: Request,
  workloadId: string,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  const idCheck = uuidSchema.safeParse(workloadId);
  if (!idCheck.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: idCheck.error.issues[0]?.message ?? "Invalid workload ID.",
      },
      400
    );
  }

  const res = await deleteWorkloadForOwner(serviceClient, actor, idCheck.data);
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleGetReports(
  request: Request,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  const res = await listReportsForOwner(serviceClient, actor);
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleCreateReport(
  request: Request,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = createAnalysisReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid report creation payload (client-computed totals are not accepted).",
      },
      400
    );
  }

  const res = await createTrustedAnalysisReport(
    serviceClient,
    actor,
    parsed.data
  );
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

const REPORT_ID_OR_SLUG_PATTERN = /^[a-zA-Z0-9-]{4,120}$/;

export async function handleGetReportByIdOrSlug(
  request: Request,
  idOrSlug: string,
  deps?: SupabaseRouteDeps & { now?: number }
): Promise<Response> {
  if (!REPORT_ID_OR_SLUG_PATTERN.test(idOrSlug)) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Invalid report identifier format.",
      },
      400
    );
  }

  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });

  const res = await getReportByIdOrSlug(serviceClient, idOrSlug, actor, {
    now: deps?.now,
  });
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

export async function handleUpdateReportSharing(
  request: Request,
  idOrSlug: string,
  deps?: SupabaseRouteDeps
): Promise<Response> {
  if (!REPORT_ID_OR_SLUG_PATTERN.test(idOrSlug)) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Invalid report identifier format.",
      },
      400
    );
  }

  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });
  if (!actor) return unauthorizedResponse();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = updateReportSharingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid sharing update payload.",
      },
      400
    );
  }

  const res = await updateReportSharingForOwner(
    serviceClient,
    actor,
    idOrSlug,
    parsed.data
  );
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }
  return jsonResponse({ ok: true, data: res.data }, res.status);
}

const leadsRateLimiter = new InMemoryRateLimiter();

export async function handleCreateLead(
  request: Request,
  deps?: SupabaseRouteDeps & {
    rateLimiter?: InMemoryRateLimiter;
    now?: number;
  }
): Promise<Response> {
  const limiter = deps?.rateLimiter ?? leadsRateLimiter;
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "local-client";
  const rate = limiter.check(ip, {
    maxRequests: 10,
    windowMs: 60_000,
    now: deps?.now,
  });
  if (!rate.allowed) {
    return jsonResponse(
      {
        ok: false,
        code: "RATE_LIMITED",
        error: `Too many requests. Retry in ${rate.retryAfterSeconds}s.`,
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
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error: "Request body must be valid JSON.",
      },
      400
    );
  }

  const parsed = createLeadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        code: "INVALID_INPUT" satisfies BackendErrorCode,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid lead submission or missing consent.",
      },
      400
    );
  }

  const { serviceClient, authClient } = getClients(deps);
  if (!serviceClient) return notConfiguredResponse();

  const actor = await resolveActorSession(request, {
    authClient,
    env: deps?.env,
  });

  const res = await saveLeadRecord(serviceClient, actor, parsed.data);
  if (!res.ok) {
    return jsonResponse(
      { ok: false, code: res.code, error: res.error },
      res.status
    );
  }

  return jsonResponse({ ok: true, data: res.data }, res.status);
}
