# LLM Cost Optimizer

**LLM Cost Optimizer** is a FinOps analytics and optimization SaaS application built with Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Recharts, Supabase, Google Gemini, and Resend. It helps engineering teams, founders, and startups quantify monthly LLM API spend across six major providers and uncover deterministic cost-saving opportunities across model right-sizing, prompt caching, batch processing, and smart routing.

---

## Product Overview

LLM teams routinely overpay for inference by defaulting high-volume endpoints to frontier models, re-sending uncached system/RAG prefixes, and hitting synchronous APIs for asynchronous workloads. LLM Cost Optimizer lets teams configure workloads manually or parse plain-English descriptions using Google Gemini, then evaluates spend strictly using verified official pricing metadata and deterministic pure TypeScript financial engines.

### Key Features

- **Verified Multi-Provider Pricing Catalog** ([src/data/pricing/catalog.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/data/pricing/catalog.ts)): Supports OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq across 19 verified models and 3 explicitly separated unverified/unavailable entries. Unverified pricing is stored as `null` and never silently used in math.
- **Deterministic Base Cost Engine** ([src/lib/cost-engine](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/cost-engine/base-cost.ts)): Exact monthly token and USD input/output calculations per workload and combined multi-workload totals with strict `NaN`/`Infinity`/negative rejection.
- **Four FinOps Optimization Engines**:
  - **Model Downgrade Recommendations** ([src/lib/downgrade-engine](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/downgrade-engine/engine.ts)): Ranks top 3 verified cheaper models per workload while respecting `standard`, `high`, and `critical` quality constraints.
  - **Prompt Caching Optimization** ([src/lib/caching-engine](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/caching-engine/caching.ts)): Models provider-specific cache reads, cache write multipliers (e.g., Anthropic 5m/1h TTL), minimum cacheable token thresholds, and unsupported-model exclusions (e.g., `mistral-small-latest`).
  - **Batch Processing Optimization** ([src/lib/batch-engine](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/batch-engine/batch.ts)): Uses verified per-model batch input/output rates, excludes DeepSeek (which uses Off-Peak pricing instead of Batch API), and avoids generic 50% assumptions.
  - **Smart Model Routing** ([src/lib/routing-engine](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/routing-engine/router.ts)): Deterministic complexity classification and direct/tiered-split routing across context-compatible verified models.
- **Gemini AI Workload Extractor** ([src/lib/gemini-analyzer](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/gemini-analyzer/route-handler.ts)): Converts plain-English descriptions into Zod-validated draft workloads on the server with `explicit` / `inferred` / `missing` field provenance, prompt-injection delimiters, IP rate limiting, and a configurable `$5/day` spend cap.
- **Supabase Persistence & RLS** ([001_initial_schema.sql](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/supabase/migrations/001_initial_schema.sql), [002_sharing_and_leads.sql](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/supabase/migrations/002_sharing_and_leads.sql)): UUID-keyed Postgres tables with Row Level Security, HMAC-signed guest workspace sessions, and trusted server-side report recomputation.
- **Shareable Public Reports & Resend Email** ([src/lib/email](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/email/send-report-email.ts)): PII-free public report URLs (`/report/[id]`) with disable/revoke/expiration support, Open Graph metadata, CRLF-safe transactional HTML emails via Resend, and explicit-consent lead capture (`/api/leads`).

---

## Screenshots & Demo

- **Screenshots**: `[Pending capture before final submission — UI verified locally at http://localhost:3000]`
- **Demo Video Link**: `[Pending recording — add video URL before final submission]`
- **Live Deployment URL**: `[Pending Vercel deployment — see Vercel Deployment Guide below]`

---

## Local Setup Instructions

### Prerequisites

- **Node.js**: 24.x (matching `.github/workflows/ci.yml`; Node 24 native TypeScript stripping runs the test suite without extra test runners)
- **npm**: Included with Node.js

### Installation & Local Development

1. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and configure values as needed (the frontend works out of the box in demo/localStorage mode even without external API keys):

   ```bash
   cp .env.example .env.local
   ```

3. Run the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser (`/` landing preview, `/analyze` workload intake, `/dashboard` cost analytics, `/optimizations` optimization breakdown, `/docs` pricing reference, `/report/demo-123` public report preview).

### Database Migrations (Optional for Local UI; Required for Supabase Persistence)

Apply the SQL migrations in order inside your Supabase SQL Editor or CLI:

1. `supabase/migrations/001_initial_schema.sql` — creates `workloads`, `analysis_reports`, `optimization_recommendations`, `report_metadata`, triggers, indexes, and RLS policies.
2. `supabase/migrations/002_sharing_and_leads.sql` — adds `expires_at` / `revoked_at` on `analysis_reports` plus `leads` and `email_deliveries` tables and RLS policies.

---

## Environment Variables

All environment variables are documented in [.env.example](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/.env.example). Server secrets **must never** be prefixed with `NEXT_PUBLIC_`:

| Variable | Required For | Scope | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | AI workload extractor | Server-only | Google Gemini API key (`x-goog-api-key` header) |
| `GEMINI_MODEL` | AI workload extractor | Server-only | Defaults to `gemini-2.5-flash` |
| `AI_DAILY_BUDGET_USD` | Daily AI spend cap | Server-only | Configurable daily ceiling in USD (defaults to `5`) |
| `SUPABASE_URL` | Persistence & sharing | Server-only | Supabase project URL |
| `SUPABASE_ANON_KEY` | Auth verification | Server-only | Supabase public anon key for verifying user JWTs |
| `SUPABASE_SERVICE_ROLE_KEY` | Trusted server writes | Server-only | Supabase service role key (never exposed to browser) |
| `WORKSPACE_SESSION_SECRET` | Guest workspace auth | Server-only | High-entropy secret (>=32 random chars) for HMAC cookies |
| `RESEND_API_KEY` | Report email delivery | Server-only | Resend transactional API key |
| `RESEND_FROM_EMAIL` | Report email delivery | Server-only | Verified sender identity (e.g. `LLM Cost Optimizer <reports@yourdomain.com>`) |
| `NEXT_PUBLIC_APP_URL` | Share URLs & OG tags | Public | Canonical deployed URL (e.g. `https://your-app.vercel.app`) |

---

## Verification & Quality Checks

```bash
npm test            # Run all 10 automated test suites (73 tests)
npx tsc --noEmit    # Strict TypeScript check
npm run lint        # ESLint (Next.js + React 19 rules)
npm run build       # Production Next.js Turbopack build
```

---

## Vercel Deployment Guide

1. **Import Project**: Connect the GitHub repository in the Vercel dashboard (Framework Preset: `Next.js`, Node.js Version: `24.x`).
2. **Configure Database**: Run `001_initial_schema.sql` and `002_sharing_and_leads.sql` in your production Supabase project.
3. **Set Environment Variables in Vercel** (Production & Preview):
   - Set all server-only keys (`GEMINI_API_KEY`, `AI_DAILY_BUDGET_USD=5`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `WORKSPACE_SESSION_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`).
   - Set `NEXT_PUBLIC_APP_URL` to your production Vercel domain.
4. **Verify Security & Headers**: `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
5. **Deploy & Smoke Test**: Trigger deployment, verify `/`, `/dashboard`, `/analyze`, and test `POST /api/leads` validation and `/report/demo-123`.

---

## Five Important Technical Decisions and Reasons

1. **Strict Separation of Verified vs. Unverified Pricing (`null` instead of guesses)**:
   Verified entries live in [verified-models.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/data/pricing/verified-models.ts) while retired/contact-sales entries (e.g., Groq Llama 3.1/3.3 and retired `deepseek-chat`) live in [unverified-models.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/data/pricing/unverified-models.ts) with `null` rates and Zod enforcement so unverified models can never produce misleading financial totals.
2. **Pure Deterministic FinOps Engines Isolated from UI & LLMs**:
   Cost, downgrade, caching, batch, and smart-routing engines live as pure TypeScript modules under `src/lib/*` with zero React/browser/LLM coupling. Every calculation is reproducible, auditable, and strictly partitioned to avoid double counting across optimization levers.
3. **Untrusted Data Boundary & Provenance Tracking for Gemini Extraction**:
   Plain-English workload text is wrapped inside `<untrusted_workload_description>` delimiters with explicit injection-neutralization, strict `responseSchema` + Zod validation, mandatory `null` for missing numbers, and a pre-flight `$5/day` spend cap (`DailyAiUsageTracker`) so untrusted user text cannot inflate costs or fabricate token math.
4. **Server-Side Trusted Recalculation & Ownership Scoping**:
   Even when workloads arrive from a client session, `POST /api/reports` recomputes base costs and all optimization recommendations server-side rather than trusting client-submitted totals, backed by Supabase RLS and HMAC-signed guest workspace cookies.
5. **Zero-Overhead Native TypeScript Test Suite (`node --test`)**:
   Using Node.js 24's built-in type-stripping test runner (`node --test tests/*.test.ts`) keeps dependency bloat low, guarantees fast CI feedback (<3s for 73 tests), and enforces strict module boundaries (e.g., standard Web `Response` in testable route handlers).

---

## Additional Documentation

- [ARCHITECTURE.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/ARCHITECTURE.md) — System architecture, DB schema, API flows, and 10K daily report scaling plan
- [PRICING_SOURCES.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/PRICING_SOURCES.md) — Official provider pricing URLs, verified rates, caching, and batch tables
- [MODEL_TIERS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/MODEL_TIERS.md) — Quality tier classification rules and benchmark/documentation boundaries
- [PROMPTS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/PROMPTS.md) — Gemini extraction prompts, JSON schema, and iteration history
- [TESTS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/TESTS.md) — Automated test suite inventory, commands, and observed results
- [BUILD_LOG.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/BUILD_LOG.md) & [RETRO.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/RETRO.md) — Daily engineering log and project retrospective
- [GTM.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/GTM.md), [UNIT_ECONOMICS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/UNIT_ECONOMICS.md), [METRICS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/METRICS.md), [LANDING_COPY.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/LANDING_COPY.md), and [CUSTOMER_CONVERSATIONS.md](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/CUSTOMER_CONVERSATIONS.md) — Product strategy, metrics, copy, and customer research template
