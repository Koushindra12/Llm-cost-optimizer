# Project Retrospective

Five honest reflections based on the real implementation of **LLM Cost Optimizer**.

---

## 1. What went well, and which architectural decisions paid off most?

Separating **verified pricing data** (`src/data/pricing/verified-models.ts`), **pure deterministic calculation engines** (`src/lib/*-engine`), and **AI extraction / database / UI layers** paid off more than anything else. Every time we added a new layer—first base costs, then model downgrades, then caching, batch, smart routing, Gemini extraction, and Supabase trusted report computation—none of the core financial formulas had to be rewritten or duplicated. Running `node --test tests/*.test.ts` gave us instant (<3s) verification across all 73 unit, integration, and static security tests without spinning up heavy mocking frameworks.

---

## 2. What was the hardest technical problem you solved, and how did you solve it?

Designing **multi-lever FinOps math and provider-specific caching/batch semantics without double counting or silent assumptions**. Initially, it is tempting to assume "caching saves 90%" and "batch saves 50%" and multiply discounts together. Inspecting real provider rules showed why that breaks immediately:
- Mistral Small 4 (`mistral-small-latest`) does not support prompt caching.
- DeepSeek does not have a Batch API; instead it has a Peak vs. Off-Peak (50% lower) time window.
- Anthropic charges `1.25x` (5-min TTL) or `2.0x` (1-hr TTL) write premiums, so low-volume workloads can actually *lose* money caching if TTL expires between requests.
- Groq batch discounts do not stack with prompt caching.

We solved this by typing provider capabilities explicitly in `CatalogModelEntry` (`PromptCachingMetadata`, `BatchPricingMetadata`, `TimeWindowPricingMetadata`), tracking minimum cacheable token thresholds and write overhead explicitly, computing each lever cleanly against baseline tokens, and refusing calculations for any model missing verified metadata (`null`).

---

## 3. Where are the sharpest edges or technical debt in the current codebase?

1. **In-memory rate limiters, `$5/day` AI spend tracker, and email deduplication**: `InMemoryRateLimiter`, `DailyAiUsageTracker`, and `recentSubmissionKeys` are process-local `Map` objects. They work reliably in single-node execution and automated tests, but across stateless Vercel Serverless / Edge functions each cold start gets a fresh map. Before serving high real-world traffic, these must move to Redis (Upstash) or Postgres atomic counters.
2. **UI copy alignment across incremental stages**: `src/data/landing.ts` was authored during the early frontend-only milestone and still contains copy referring to frontend-only localStorage mode, whereas later tasks added optional Supabase, Gemini extraction, and Resend email APIs. While everything runs coherently cleanly without errors, landing FAQ wording should be refreshed post-deployment to reflect live API capabilities accurately.
3. **Browser-level E2E automation**: All 73 automated tests run fast against engines, route handlers, schemas, and static files, while responsive UI checks were done via Next.js builds and server checks rather than an automated Playwright E2E suite.

---

## 4. What security or correctness risks did you catch during implementation and audit?

- **Untrusted AI input & spend risk**: Wrapped Gemini plain-English input inside `<untrusted_workload_description>` tags with closing-tag neutralization, forced `null` instead of hallucinated numeric values, bounded `maxOutputTokens: 1024`, and added the configurable `$5/day` (`AI_DAILY_BUDGET_USD=5`) cap that rejects excess requests with HTTP `429 DAILY_BUDGET_EXCEEDED` before calling Google Gemini.
- **Trusting client savings payloads**: Instead of letting `POST /api/reports` store user-submitted savings totals, the server route handler ignores client-submitted calculated costs and recomputes base costs + all 4 optimization engines from verified catalog rates (`tests/supabase-backend.test.ts` explicitly verifies forged client savings are rejected/overridden).
- **Injection & validation gaps caught in audit**: Tightened `idOrSlug` URL parameter validation via regex, reordered `/api/leads` JSON/consent validation before DB availability checks, stripped `\r`/`\n` CRLF characters from email subjects, added standard security headers in `next.config.ts`, and fixed `.gitignore` (`!.env.example`) so `.env.example` isn't excluded from Git.

---

## 5. If you rebuilt this project or took it to v2.0, what would you do differently?

1. **Telemetry CSV / API Usage Ingestion**: Manual token averages and plain-English descriptions are great onboarding wedges, but real engineering teams want to drop an OpenAI/Anthropic billing CSV or OpenTelemetry token log to avoid estimating averages manually.
2. **Unified Multi-Lever Net Optimizer**: Right now the dashboard deliberately isolates levers (downgrade vs. caching vs. batch vs. routing) to prevent double counting. A v2.0 "stacking solver" obeying provider-verified stackability booleans (`stackableWithCaching`) would show combined real-world savings safely.
3. **Distributed Redis Guardrails & Playwright Suite from Day 1**: Wiring Upstash Redis for rate limits / budget caps and Playwright visual regression tests at 375px / 768px / 1280px early would make Vercel production scaling turnkey.
