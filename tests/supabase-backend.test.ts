import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PRICING_CATALOG_VERSION,
  WORKSPACE_COOKIE_NAME,
  createSupabaseServiceClient,
  handleCreateReport,
  handleCreateWorkload,
  handleCreateWorkspaceSession,
  handleDeleteWorkload,
  handleGetReportByIdOrSlug,
  handleGetReports,
  handleGetWorkloads,
  handleUpdateWorkload,
  mapDatabaseError,
  signWorkspaceId,
} from "../src/lib/supabase/index.ts";

const TEST_ENV = {
  NODE_ENV: "test",
  WORKSPACE_SESSION_SECRET: "unit-test-hmac-secret-at-least-32-chars",
};

interface MockRow {
  id: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

/**
 * Lightweight in-memory Supabase query builder mock for deterministic CRUD,
 * authorization, uniqueness constraint (23505), and DB error testing.
 */
function createMockSupabaseClient(options?: { failTable?: string }) {
  const tables: Record<string, MockRow[]> = {
    workloads: [],
    analysis_reports: [],
    optimization_recommendations: [],
    report_metadata: [],
  };

  class QueryBuilder {
    private table: string;
    private op: "select" | "insert" | "update" | "delete" = "select";
    private insertRows: Record<string, unknown>[] = [];
    private updatePatch: Record<string, unknown> = {};
    private filters: Array<(r: MockRow) => boolean> = [];
    private orderCol: string | null = null;
    private orderAsc = true;
    private expectSingle = false;

    constructor(table: string) {
      this.table = table;
    }

    select() {
      return this;
    }

    insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
      this.op = "insert";
      this.insertRows = Array.isArray(payload) ? payload : [payload];
      return this;
    }

    update(patch: Record<string, unknown>) {
      this.op = "update";
      this.updatePatch = patch;
      return this;
    }

    delete() {
      this.op = "delete";
      return this;
    }

    eq(col: string, val: unknown) {
      this.filters.push((r) => r[col] === val);
      return this;
    }

    in(col: string, vals: unknown[]) {
      this.filters.push((r) => vals.includes(r[col]));
      return this;
    }

    order(col: string, opts?: { ascending?: boolean }) {
      this.orderCol = col;
      this.orderAsc = opts?.ascending ?? true;
      return this;
    }

    single() {
      this.expectSingle = true;
      return this.execute();
    }

    then<TResult1 = unknown, TResult2 = never>(
      onfulfilled?:
        | ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>)
        | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return this.execute().then(onfulfilled, onrejected);
    }

    private async execute(): Promise<{ data: unknown; error: unknown }> {
      if (options?.failTable === this.table) {
        return {
          data: null,
          error: {
            code: "XX000",
            message: "Simulated internal postgres connection failure",
          },
        };
      }

      const store = tables[this.table];
      const now = new Date().toISOString();

      if (this.op === "insert") {
        const created: MockRow[] = [];
        for (const item of this.insertRows) {
          if (
            this.table === "workloads" &&
            store.some(
              (r) => r.owner_id === item.owner_id && r.name === item.name
            )
          ) {
            return {
              data: null,
              error: { code: "23505", message: "duplicate key value" },
            };
          }
          const row: MockRow = {
            id: crypto.randomUUID(),
            created_at: now,
            updated_at: now,
            ...item,
          };
          store.push(row);
          created.push(row);
        }
        return {
          data: this.expectSingle ? created[0] : created,
          error: null,
        };
      }

      const matching = store.filter((r) => this.filters.every((fn) => fn(r)));

      if (this.op === "update") {
        const updated: MockRow[] = [];
        for (const row of matching) {
          Object.assign(row, this.updatePatch, { updated_at: now });
          updated.push({ ...row });
        }
        if (this.expectSingle && updated.length === 0) {
          return {
            data: null,
            error: { code: "PGRST116", message: "Row not found" },
          };
        }
        return {
          data: this.expectSingle ? updated[0] : updated,
          error: null,
        };
      }

      if (this.op === "delete") {
        tables[this.table] = store.filter(
          (r) => !this.filters.every((fn) => fn(r))
        );
        return { data: null, error: null };
      }

      // select
      const rows = [...matching];
      if (this.orderCol) {
        const col = this.orderCol;
        rows.sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          return this.orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }

      if (this.expectSingle) {
        if (rows.length === 0) {
          return {
            data: null,
            error: { code: "PGRST116", message: "No rows returned" },
          };
        }
        return { data: rows[0], error: null };
      }

      return { data: rows, error: null };
    }
  }

  return {
    from(table: string) {
      return new QueryBuilder(table);
    },
    _tables: tables,
  } as unknown as SupabaseClient & { _tables: Record<string, MockRow[]> };
}

function makeCookieHeader(workspaceUuid: string): string {
  const signed = signWorkspaceId(workspaceUuid, TEST_ENV);
  return `${WORKSPACE_COOKIE_NAME}=${encodeURIComponent(signed)}`;
}

const VALID_WORKLOAD_PAYLOAD = {
  name: "Support Bot API",
  provider: "openai",
  modelId: "gpt-6.2-sol",
  monthlyRequests: 40000,
  avgInputTokens: 2000,
  avgOutputTokens: 500,
  taskType: "customer-support",
  qualityRequirement: "high",
  repeatedPrefixPct: 60,
  batchEligiblePct: 20,
};

test("supports full workload CRUD lifecycle with owner scoping and duplicate prevention", async () => {
  const mockClient = createMockSupabaseClient();
  const ownerA = crypto.randomUUID();
  const cookieA = makeCookieHeader(ownerA);

  // Create
  const createRes = await handleCreateWorkload(
    new Request("http://localhost/api/workloads", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify(VALID_WORKLOAD_PAYLOAD),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(createRes.status, 201);
  const createdJson = await createRes.json();
  assert.equal(createdJson.ok, true);
  const createdId = createdJson.data.id as string;

  // Duplicate name in same workspace -> 409
  const dupRes = await handleCreateWorkload(
    new Request("http://localhost/api/workloads", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify(VALID_WORKLOAD_PAYLOAD),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(dupRes.status, 409);

  // Read
  const listRes = await handleGetWorkloads(
    new Request("http://localhost/api/workloads", {
      headers: { cookie: cookieA },
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.data.length, 1);

  // Update
  const patchRes = await handleUpdateWorkload(
    new Request(`http://localhost/api/workloads/${createdId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ monthlyRequests: 80000 }),
    }),
    createdId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(patchRes.status, 200);
  const patchJson = await patchRes.json();
  assert.equal(patchJson.data.monthly_requests, 80000);

  // Delete
  const delRes = await handleDeleteWorkload(
    new Request(`http://localhost/api/workloads/${createdId}`, {
      method: "DELETE",
      headers: { cookie: cookieA },
    }),
    createdId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(delRes.status, 200);

  // Missing after delete -> 404
  const delMissingRes = await handleDeleteWorkload(
    new Request(`http://localhost/api/workloads/${createdId}`, {
      method: "DELETE",
      headers: { cookie: cookieA },
    }),
    createdId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(delMissingRes.status, 404);
});

test("rejects invalid inputs and unknown models cleanly", async () => {
  const mockClient = createMockSupabaseClient();
  const cookie = makeCookieHeader(crypto.randomUUID());

  const badModelRes = await handleCreateWorkload(
    new Request("http://localhost/api/workloads", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        ...VALID_WORKLOAD_PAYLOAD,
        modelId: "invented-fake-model",
      }),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(badModelRes.status, 400);

  const badUuidRes = await handleUpdateWorkload(
    new Request("http://localhost/api/workloads/not-a-uuid", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ monthlyRequests: 5000 }),
    }),
    "not-a-uuid",
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(badUuidRes.status, 400);
});

test("enforces authorization: blocks unauthenticated, forged tokens, and cross-workspace access", async () => {
  const mockClient = createMockSupabaseClient();
  const ownerA = crypto.randomUUID();
  const ownerB = crypto.randomUUID();
  const cookieA = makeCookieHeader(ownerA);
  const cookieB = makeCookieHeader(ownerB);

  // Unauthenticated -> 401
  const unauthRes = await handleGetWorkloads(
    new Request("http://localhost/api/workloads"),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(unauthRes.status, 401);

  // Forged cookie -> 401
  const forgedRes = await handleGetWorkloads(
    new Request("http://localhost/api/workloads", {
      headers: { cookie: `${WORKSPACE_COOKIE_NAME}=${ownerA}.forgedsig` },
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(forgedRes.status, 401);

  // Invalid Bearer token -> 401
  const mockAuthClient = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { message: "Invalid JWT" },
      }),
    },
  } as unknown as SupabaseClient;

  const badBearerRes = await handleGetWorkloads(
    new Request("http://localhost/api/workloads", {
      headers: { authorization: "Bearer invalid.jwt.token" },
    }),
    { serviceClient: mockClient, authClient: mockAuthClient, env: TEST_ENV }
  );
  assert.equal(badBearerRes.status, 401);

  // Create under ownerA
  const createRes = await handleCreateWorkload(
    new Request("http://localhost/api/workloads", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify(VALID_WORKLOAD_PAYLOAD),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  const workloadId = (await createRes.json()).data.id as string;

  // Owner B cannot update or delete Owner A's workload -> 403
  const crossUpdateRes = await handleUpdateWorkload(
    new Request(`http://localhost/api/workloads/${workloadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieB },
      body: JSON.stringify({ monthlyRequests: 999 }),
    }),
    workloadId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(crossUpdateRes.status, 403);

  const crossDeleteRes = await handleDeleteWorkload(
    new Request(`http://localhost/api/workloads/${workloadId}`, {
      method: "DELETE",
      headers: { cookie: cookieB },
    }),
    workloadId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(crossDeleteRes.status, 403);
});

test("computes trusted server-side analysis reports, rejects client-supplied totals, and enforces report privacy", async () => {
  const mockClient = createMockSupabaseClient();
  const ownerA = crypto.randomUUID();
  const ownerB = crypto.randomUUID();
  const cookieA = makeCookieHeader(ownerA);
  const cookieB = makeCookieHeader(ownerB);

  // Reject client-tampered calculated totals via strict Zod schema
  const tamperedReportRes = await handleCreateReport(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({
        title: "Tampered Report",
        isPublic: false,
        total_current_monthly_cost: 999999,
        workloads: [VALID_WORKLOAD_PAYLOAD],
      }),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(tamperedReportRes.status, 400);

  // Valid private report creation computes exact trusted totals from verified catalog
  // gpt-6.2-sol ($2/$10): 40k * 2k = 80M in ($160) + 40k * 500 = 20M out ($200) = $360
  const createPrivateRes = await handleCreateReport(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({
        title: "Private Server Report",
        isPublic: false,
        workloads: [VALID_WORKLOAD_PAYLOAD],
      }),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(createPrivateRes.status, 201);
  const repJson = await createPrivateRes.json();
  assert.equal(repJson.data.report.total_current_monthly_cost, 360);
  assert.equal(
    repJson.data.metadata.pricing_catalog_version,
    PRICING_CATALOG_VERSION
  );
  assert.equal(repJson.data.recommendations.length, 4); // 4 levers for 1 workload

  const privateSlug = repJson.data.report.share_slug as string;

  // Unauthenticated caller cannot view private report -> 401
  const unauthPrivate = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${privateSlug}`),
    privateSlug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(unauthPrivate.status, 401);

  // Owner B cannot view Owner A's private report -> 403
  const crossPrivate = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${privateSlug}`, {
      headers: { cookie: cookieB },
    }),
    privateSlug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(crossPrivate.status, 403);

  // Owner A lists reports -> sees 1
  const listA = await handleGetReports(
    new Request("http://localhost/api/reports", {
      headers: { cookie: cookieA },
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(listA.status, 200);
  assert.equal((await listA.json()).data.length, 1);

  // Public report is readable without auth and strips owner_id
  const createPublicRes = await handleCreateReport(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({
        title: "Public Share Report",
        isPublic: true,
        workloads: [VALID_WORKLOAD_PAYLOAD],
      }),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  const publicSlug = (await createPublicRes.json()).data.report
    .share_slug as string;

  const publicFetch = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${publicSlug}`),
    publicSlug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(publicFetch.status, 200);
  const publicJson = await publicFetch.json();
  assert.equal(publicJson.data.report.owner_id, "public");
});

test("handles database errors, missing configuration, and workspace session issuance safely", async () => {
  // Missing Supabase env -> 503
  const notConfigured = await handleGetWorkloads(
    new Request("http://localhost/api/workloads"),
    { serviceClient: null, env: TEST_ENV }
  );
  assert.equal(notConfigured.status, 503);

  // Simulated Postgres failure -> 500 safe error without leaking internal message
  const failingClient = createMockSupabaseClient({ failTable: "workloads" });
  const cookie = makeCookieHeader(crypto.randomUUID());
  const dbFailRes = await handleGetWorkloads(
    new Request("http://localhost/api/workloads", { headers: { cookie } }),
    { serviceClient: failingClient, env: TEST_ENV }
  );
  assert.equal(dbFailRes.status, 500);
  const dbFailJson = await dbFailRes.json();
  assert.equal(dbFailJson.code, "DATABASE_ERROR");
  assert.equal(dbFailJson.error.includes("postgres"), false);

  // Error mapper checks
  assert.equal(mapDatabaseError({ code: "23505" }).status, 409);
  assert.equal(mapDatabaseError({ code: "42501" }).status, 403);
  assert.equal(mapDatabaseError({ code: "PGRST116" }).status, 404);

  // Session route issues HttpOnly signed cookie when configured
  const sessionRes = await handleCreateWorkspaceSession(
    new Request("http://localhost/api/workspace-session", { method: "POST" }),
    { serviceClient: createMockSupabaseClient(), env: TEST_ENV }
  );
  assert.equal(sessionRes.status, 200);
  const setCookie = sessionRes.headers.get("set-cookie") ?? "";
  assert.ok(setCookie.includes(WORKSPACE_COOKIE_NAME));
  assert.ok(setCookie.includes("HttpOnly"));

  // Server helper returns null when env vars are missing
  assert.equal(createSupabaseServiceClient({}), null);
});
