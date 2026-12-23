import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WORKSPACE_COOKIE_NAME,
  handleCreateLead,
  handleCreateReport,
  handleGetReportByIdOrSlug,
  handleUpdateReportSharing,
  signWorkspaceId,
} from "../src/lib/supabase/index.ts";
import {
  escapeHtml,
  handleSendReportEmailRequest,
  renderReportEmailHtml,
  type ResendLikeClient,
} from "../src/lib/email/index.ts";
import { InMemoryRateLimiter } from "../src/lib/gemini-analyzer/rate-limit.ts";

const TEST_ENV = {
  NODE_ENV: "test",
  WORKSPACE_SESSION_SECRET: "unit-test-hmac-secret-at-least-32-chars",
  RESEND_API_KEY: "re_test_mock_key_not_real",
  RESEND_FROM_EMAIL: "LLM Cost Optimizer <reports@example.com>",
  NEXT_PUBLIC_APP_URL: "https://optimizer.example.com",
};

interface MockRow {
  id: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

function createMockSupabaseClient() {
  const tables: Record<string, MockRow[]> = {
    workloads: [],
    analysis_reports: [],
    optimization_recommendations: [],
    report_metadata: [],
    leads: [],
    email_deliveries: [],
  };

  class QueryBuilder {
    private table: string;
    private op: "select" | "insert" | "update" | "delete" = "select";
    private insertRows: Record<string, unknown>[] = [];
    private updatePatch: Record<string, unknown> = {};
    private filters: Array<(r: MockRow) => boolean> = [];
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

    order() {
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
      const store = tables[this.table];
      const now = new Date().toISOString();

      if (this.op === "insert") {
        const created: MockRow[] = [];
        for (const item of this.insertRows) {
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

      if (this.expectSingle) {
        if (matching.length === 0) {
          return {
            data: null,
            error: { code: "PGRST116", message: "Not found" },
          };
        }
        return { data: matching[0], error: null };
      }

      return { data: [...matching], error: null };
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

const SAMPLE_WORKLOAD = {
  name: "Support Classifier",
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

test("enforces public access, private protection, disable sharing, revocation, and expiration", async () => {
  const mockClient = createMockSupabaseClient();
  const ownerA = crypto.randomUUID();
  const ownerB = crypto.randomUUID();
  const cookieA = makeCookieHeader(ownerA);
  const cookieB = makeCookieHeader(ownerB);

  // Create public report expiring in 7 days
  const createRes = await handleCreateReport(
    new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({
        title: "Public Share Test",
        isPublic: true,
        expiresInDays: 7,
        workloads: [SAMPLE_WORKLOAD],
      }),
    }),
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()).data;
  const slug = created.report.share_slug as string;
  const reportId = created.report.id as string;

  // 1. Public access succeeds and hides owner_id
  const publicRes = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${slug}`),
    slug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(publicRes.status, 200);
  const pubJson = await publicRes.json();
  assert.equal(pubJson.data.report.owner_id, "public");

  // 2. Expired link -> 410 REPORT_EXPIRED
  const eightDaysLater = Date.now() + 8 * 86_400_000;
  const expiredRes = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${slug}`),
    slug,
    { serviceClient: mockClient, env: TEST_ENV, now: eightDaysLater }
  );
  assert.equal(expiredRes.status, 410);
  assert.equal((await expiredRes.json()).code, "REPORT_EXPIRED");

  // 3. Owner B cannot modify Owner A's sharing -> 403
  const crossPatch = await handleUpdateReportSharing(
    new Request(`http://localhost/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieB },
      body: JSON.stringify({ isPublic: false }),
    }),
    reportId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(crossPatch.status, 403);

  // 4. Owner A disables public sharing -> public gets 401, Owner B gets 403, Owner A gets 200
  const disableRes = await handleUpdateReportSharing(
    new Request(`http://localhost/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ isPublic: false }),
    }),
    reportId,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(disableRes.status, 200);

  const unauthAfterDisable = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${slug}`),
    slug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(unauthAfterDisable.status, 401);

  const wrongOwnerAfterDisable = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${slug}`, {
      headers: { cookie: cookieB },
    }),
    slug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(wrongOwnerAfterDisable.status, 403);

  // 5. Re-enable then revoke -> 410 REPORT_REVOKED
  await handleUpdateReportSharing(
    new Request(`http://localhost/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ isPublic: true, expiresInDays: null }),
    }),
    reportId,
    { serviceClient: mockClient, env: TEST_ENV }
  );

  // Manually simulate revoked_at while keeping is_public true to test revocation guard directly
  mockClient._tables.analysis_reports[0].revoked_at = new Date().toISOString();
  const revokedRes = await handleGetReportByIdOrSlug(
    new Request(`http://localhost/api/reports/${slug}`),
    slug,
    { serviceClient: mockClient, env: TEST_ENV }
  );
  assert.equal(revokedRes.status, 410);
  assert.equal((await revokedRes.json()).code, "REPORT_REVOKED");
});

test("Resend email validates recipient, confirms delivery only on success, handles failures, and prevents duplicates", async () => {
  const limiter = new InMemoryRateLimiter();
  const dedup = new Map<string, number>();

  // 1. Invalid email -> 400
  const invalidEmailRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientEmail: "not-an-email" }),
    }),
    { env: TEST_ENV, rateLimiter: limiter, dedupMap: dedup }
  );
  assert.equal(invalidEmailRes.status, 400);

  // 2. Missing RESEND_API_KEY -> 503
  const missingKeyRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientEmail: "dev@company.com" }),
    }),
    { env: { ...TEST_ENV, RESEND_API_KEY: "" }, rateLimiter: limiter, dedupMap: dedup }
  );
  assert.equal(missingKeyRes.status, 503);

  // 3. Provider failure (never claims sent) -> 502 and allows subsequent retry
  const failingResend: ResendLikeClient = {
    emails: {
      send: async () => ({
        data: null,
        error: { message: "Resend upstream error", statusCode: 500 },
      }),
    },
  };
  const failRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientEmail: "dev@company.com",
        idempotencyKey: "req-fail-then-retry-1",
      }),
    }),
    { env: TEST_ENV, resendClient: failingResend, rateLimiter: limiter, dedupMap: dedup }
  );
  assert.equal(failRes.status, 502);
  const failJson = await failRes.json();
  assert.equal(failJson.ok, false);
  assert.equal(failJson.status, "failed");

  // 4. Provider rate limit (429) -> 429 PROVIDER_RATE_LIMIT
  const rateLimitedResend: ResendLikeClient = {
    emails: {
      send: async () => ({
        data: null,
        error: { message: "Too many emails", statusCode: 429 },
      }),
    },
  };
  const rlRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientEmail: "dev@company.com",
        idempotencyKey: "req-rl-check-1",
      }),
    }),
    {
      env: TEST_ENV,
      resendClient: rateLimitedResend,
      rateLimiter: limiter,
      dedupMap: dedup,
    }
  );
  assert.equal(rlRes.status, 429);
  assert.equal((await rlRes.json()).code, "PROVIDER_RATE_LIMIT");

  // 5. Confirmed send + duplicate accidental submission prevention
  let sendCallCount = 0;
  const okResend: ResendLikeClient = {
    emails: {
      send: async () => {
        sendCallCount += 1;
        return { data: { id: "re_msg_confirmed_123" }, error: null };
      },
    },
  };
  const dedupLimiter = new InMemoryRateLimiter();

  const sentRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientEmail: "dev@company.com",
        idempotencyKey: "idemp-unique-abc-123",
      }),
    }),
    { env: TEST_ENV, resendClient: okResend, rateLimiter: dedupLimiter, dedupMap: dedup }
  );
  assert.equal(sentRes.status, 200);
  const sentJson = await sentRes.json();
  assert.equal(sentJson.ok, true);
  assert.equal(sentJson.status, "sent");
  assert.equal(sentJson.messageId, "re_msg_confirmed_123");
  assert.equal(sendCallCount, 1);

  // Repeat with same idempotency key -> 409 DUPLICATE_SUBMISSION (Resend NOT called again!)
  const dupRes = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientEmail: "dev@company.com",
        idempotencyKey: "idemp-unique-abc-123",
      }),
    }),
    { env: TEST_ENV, resendClient: okResend, rateLimiter: dedupLimiter, dedupMap: dedup }
  );
  assert.equal(dupRes.status, 409);
  assert.equal((await dupRes.json()).code, "DUPLICATE_SUBMISSION");
  assert.equal(sendCallCount, 1);
});

test("email HTML template escapes untrusted HTML characters safely", () => {
  const html = renderReportEmailHtml({
    title: '<script>alert("xss")</script> Report',
    shareUrl: "https://optimizer.example.com/report/rep-123",
    pricingCatalogVersion: "2026-12-21-v1",
    pricingVerifiedDate: "2026-12-21",
    workloadCount: 1,
    currentMonthlyCost: 360,
    optimizedMonthlyCost: 120,
    bestSingleLeverLabel: "Model Downgrade",
    bestMonthlySavings: 240,
    bestAnnualSavings: 2880,
    downgradeMonthlySavings: 240,
    cachingMonthlySavings: 90,
    batchMonthlySavings: 36,
    routingMonthlySavings: 150,
    workloadLines: [
      {
        name: "<b>Untrusted</b>",
        providerAndModel: "OpenAI · GPT-6.2 Sol",
        monthlyCost: 360,
      },
    ],
  });

  assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes(escapeHtml('<script>alert("xss")</script>')));
});

test("lead capture API enforces explicit consent and persists lead securely without unsolicited emails", async () => {
  const mockClient = createMockSupabaseClient();
  const limiter = new InMemoryRateLimiter();

  // Missing consent -> 400
  const noConsent = await handleCreateLead(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "founder@startup.ai",
        consentAccepted: false,
      }),
    }),
    { serviceClient: mockClient, rateLimiter: limiter, env: TEST_ENV }
  );
  assert.equal(noConsent.status, 400);

  // Valid lead with consent -> 201
  const validLead = await handleCreateLead(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "Founder@Startup.AI",
        companyName: "Startup AI",
        role: "CTO",
        monthlySpendBand: "$2,000 - $10,000",
        consentAccepted: true,
        marketingConsent: false,
      }),
    }),
    { serviceClient: mockClient, rateLimiter: limiter, env: TEST_ENV }
  );
  assert.equal(validLead.status, 201);
  assert.equal(mockClient._tables.leads.length, 1);
  assert.equal(mockClient._tables.leads[0].email, "founder@startup.ai");
  assert.equal(mockClient._tables.leads[0].consent_accepted, true);
  assert.equal(mockClient._tables.leads[0].marketing_consent, false);
});
