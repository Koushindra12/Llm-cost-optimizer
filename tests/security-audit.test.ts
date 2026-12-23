import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_AI_DAILY_BUDGET_USD,
  DEFAULT_ESTIMATED_CALL_COST_USD,
  DailyAiUsageTracker,
  InMemoryRateLimiter,
  calculateTokenSpendUsd,
  handleAnalyzeWorkloadRequest,
  resolveDailyBudgetUsd,
  secondsUntilUtcMidnight,
} from "../src/lib/gemini-analyzer/index.ts";
import {
  handleCreateLead,
  handleGetReportByIdOrSlug,
  handleUpdateReportSharing,
} from "../src/lib/supabase/index.ts";
import {
  handleSendReportEmailRequest,
  type ResendLikeClient,
} from "../src/lib/email/index.ts";

const REPO_ROOT = process.cwd();

function collectFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

test("enforces configurable $5/day AI usage cap with UTC day rollover and token reconciliation", () => {
  assert.equal(DEFAULT_AI_DAILY_BUDGET_USD, 5);
  assert.equal(resolveDailyBudgetUsd({}), 5);
  assert.equal(resolveDailyBudgetUsd({ AI_DAILY_BUDGET_USD: "2.5" }), 2.5);
  assert.equal(resolveDailyBudgetUsd({ AI_DAILY_BUDGET_USD: "invalid" }), 5);
  assert.equal(resolveDailyBudgetUsd({ AI_DAILY_BUDGET_USD: "-10" }), 5);

  const tracker = new DailyAiUsageTracker();
  const dayOneMorning = Date.UTC(2026, 11, 23, 10, 0, 0);
  const dayTwoMorning = Date.UTC(2026, 11, 24, 0, 5, 0);

  // Reserve $4.98 against a $5/day budget -> allowed
  const first = tracker.reserve({
    estimatedCostUsd: 4.98,
    budgetUsd: DEFAULT_AI_DAILY_BUDGET_USD,
    now: dayOneMorning,
  });
  assert.equal(first.allowed, true);
  assert.equal(first.dayKey, "2026-12-23");

  // Reconcile down to $4.99 actual token spend
  tracker.reconcile({
    dayKey: first.dayKey,
    reservedUsd: 4.98,
    actualUsd: 4.99,
  });
  assert.ok(Math.abs(tracker.getSpentForDay(dayOneMorning) - 4.99) < 1e-9);

  // Next default call ($0.025) would exceed $5.00 -> blocked
  const blocked = tracker.reserve({
    estimatedCostUsd: DEFAULT_ESTIMATED_CALL_COST_USD,
    budgetUsd: DEFAULT_AI_DAILY_BUDGET_USD,
    now: dayOneMorning,
  });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(blocked.retryAfterSeconds, secondsUntilUtcMidnight(dayOneMorning));

  // New UTC day resets spend bucket cleanly
  const nextDay = tracker.reserve({
    estimatedCostUsd: DEFAULT_ESTIMATED_CALL_COST_USD,
    budgetUsd: DEFAULT_AI_DAILY_BUDGET_USD,
    now: dayTwoMorning,
  });
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.dayKey, "2026-12-24");

  const tokenCost = calculateTokenSpendUsd(1_000_000, 1_000_000);
  assert.ok(tokenCost > 0 && Number.isFinite(tokenCost));
});

test("analyze-workload route handler enforces $5/day cap before upstream call and reconciles actual spend", async () => {
  const tracker = new DailyAiUsageTracker();
  const limiter = new InMemoryRateLimiter();
  let fetchCalls = 0;

  const mockFetch: typeof fetch = async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    name: "Support Chatbot",
                    taskType: "customer-support",
                    provider: "openai",
                    modelId: "gpt-6.2-sol",
                    monthlyRequests: 10000,
                    avgInputTokens: 1000,
                    avgOutputTokens: 200,
                    qualityRequirement: "high",
                    repeatedPrefixPct: 0,
                    batchEligiblePct: 0,
                    fieldProvenance: {
                      name: "inferred",
                      taskType: "explicit",
                      provider: "explicit",
                      modelId: "explicit",
                      monthlyRequests: "explicit",
                      avgInputTokens: "explicit",
                      avgOutputTokens: "explicit",
                      qualityRequirement: "inferred",
                      repeatedPrefixPct: "inferred",
                      batchEligiblePct: "inferred",
                    },
                    clarificationQuestions: [],
                    extractionSummary: "Support bot",
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 1000,
          candidatesTokenCount: 200,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  // Pre-seed today's spend to $4.99 so 1 default reservation ($0.025) would exceed $5.00
  const seed = tracker.reserve({ estimatedCostUsd: 4.99, budgetUsd: 5 });
  assert.equal(seed.allowed, true);

  const blockedRes = await handleAnalyzeWorkloadRequest(
    new Request("http://localhost/api/analyze-workload", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({
        description: "We run 10,000 customer support chats per month on GPT-6.2 Sol.",
      }),
    }),
    {
      apiKey: "mock-test-key",
      rateLimiter: limiter,
      usageTracker: tracker,
      dailyBudgetUsd: 5,
      fetchFn: mockFetch,
    }
  );

  assert.equal(blockedRes.status, 429);
  assert.ok(Number(blockedRes.headers.get("Retry-After")) >= 1);
  const blockedJson = await blockedRes.json();
  assert.equal(blockedJson.code, "DAILY_BUDGET_EXCEEDED");
  assert.equal(fetchCalls, 0);

  // Fresh tracker allows request and reconciles down to real token cost
  const freshTracker = new DailyAiUsageTracker();
  const okRes = await handleAnalyzeWorkloadRequest(
    new Request("http://localhost/api/analyze-workload", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
      body: JSON.stringify({
        description: "We run 10,000 customer support chats per month on GPT-6.2 Sol.",
      }),
    }),
    {
      apiKey: "mock-test-key",
      rateLimiter: limiter,
      usageTracker: freshTracker,
      dailyBudgetUsd: 5,
      fetchFn: mockFetch,
    }
  );

  assert.equal(okRes.status, 200);
  assert.equal(fetchCalls, 1);
  assert.ok(freshTracker.getSpentForDay() < DEFAULT_ESTIMATED_CALL_COST_USD);
});

test("rejects malformed report identifiers and validates lead consent before DB checks", async () => {
  const badSlugGet = await handleGetReportByIdOrSlug(
    new Request("http://localhost/api/reports/bad$slug!"),
    "bad$slug!",
    { env: { NODE_ENV: "test" } }
  );
  assert.equal(badSlugGet.status, 400);
  assert.equal((await badSlugGet.json()).code, "INVALID_INPUT");

  const badSlugPatch = await handleUpdateReportSharing(
    new Request("http://localhost/api/reports/bad$slug!/share", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: true }),
    }),
    "bad$slug!",
    { env: { NODE_ENV: "test" } }
  );
  assert.equal(badSlugPatch.status, 400);
  assert.equal((await badSlugPatch.json()).code, "INVALID_INPUT");

  // Missing consent must fail with 400 even when Supabase service client is unconfigured (null)
  const noConsent = await handleCreateLead(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "founder@example.com",
        consentAccepted: false,
      }),
    }),
    {
      serviceClient: null,
      rateLimiter: new InMemoryRateLimiter(),
      env: { NODE_ENV: "test" },
    }
  );
  assert.equal(noConsent.status, 400);
  assert.equal((await noConsent.json()).code, "INVALID_INPUT");
});

test("sanitizes CRLF characters in email subjects to block header injection", async () => {
  let capturedSubject = "";
  const mockResend: ResendLikeClient = {
    emails: {
      send: async (payload) => {
        capturedSubject = payload.subject;
        return { data: { id: "re_crlf_test_1" }, error: null };
      },
    },
  };

  const res = await handleSendReportEmailRequest(
    new Request("http://localhost/api/reports/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientEmail: "security@example.com",
        title: "Q4 Review\r\nBcc: attacker@evil.com",
        idempotencyKey: "crlf-test-key-1",
      }),
    }),
    {
      env: {
        NODE_ENV: "test",
        RESEND_API_KEY: "re_test_mock_not_real",
        RESEND_FROM_EMAIL: "Reports <reports@example.com>",
      },
      resendClient: mockResend,
      rateLimiter: new InMemoryRateLimiter(),
      dedupMap: new Map(),
    }
  );

  assert.equal(res.status, 200);
  assert.equal(/[\r\n]/.test(capturedSubject), false);
});

test("static security audit: no server secrets in client code, no unsafe HTML injection, safe CI & env templates", () => {
  const clientFiles = [
    ...collectFiles(path.join(REPO_ROOT, "src", "components")),
    ...collectFiles(path.join(REPO_ROOT, "src", "context")),
  ];

  const forbiddenClientIdentifiers = [
    "GEMINI_API_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "RESEND_API_KEY",
    "WORKSPACE_SESSION_SECRET",
    "NEXT_PUBLIC_GEMINI_API_KEY",
    "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_RESEND_API_KEY",
    "dangerouslySetInnerHTML",
  ];

  for (const file of clientFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const token of forbiddenClientIdentifiers) {
      assert.equal(
        content.includes(token),
        false,
        `Forbidden secret/sink '${token}' found in client file ${file}`
      );
    }
  }

  const allSrcFiles = collectFiles(path.join(REPO_ROOT, "src"));
  for (const file of allSrcFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      content.includes("dangerouslySetInnerHTML"),
      false,
      `dangerouslySetInnerHTML found in ${file}`
    );
    assert.equal(
      /NEXT_PUBLIC_(GEMINI|RESEND|SUPABASE_SERVICE_ROLE)/.test(content),
      false,
      `Server secret exposed with NEXT_PUBLIC_ prefix in ${file}`
    );
  }

  const envExample = fs.readFileSync(path.join(REPO_ROOT, ".env.example"), "utf8");
  assert.ok(envExample.includes("AI_DAILY_BUDGET_USD=5"));
  assert.equal(/NEXT_PUBLIC_.*(SECRET|SERVICE_ROLE|RESEND_API_KEY|GEMINI_API_KEY)/.test(envExample), false);

  const ciWorkflow = fs.readFileSync(
    path.join(REPO_ROOT, ".github", "workflows", "ci.yml"),
    "utf8"
  );
  assert.ok(ciWorkflow.includes("npm ci"));
  assert.ok(ciWorkflow.includes("npm run lint"));
  assert.ok(ciWorkflow.includes("tsc --noEmit"));
  assert.ok(ciWorkflow.includes("npm test"));
  assert.ok(ciWorkflow.includes("npm run build"));
  assert.equal(/AIza[0-9A-Za-z_-]{20,}|re_[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}/.test(ciWorkflow), false);
});
