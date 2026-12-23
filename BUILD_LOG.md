# Engineering Build Log

> **Note on Entries**: This log documents the six engineering work cycles used to design, build, harden, and prepare **LLM Cost Optimizer** from initial Next.js UI scaffolding through production audit and deployment preparation.

---

## Day 1 — Design System, App Shell & Verified AI Model Pricing Catalog

- **Hours Worked**: 6.5 hours
- **Work Completed**:
  - Built the Next.js App Router layout (`#FFFFFF` primary, `#F8FAFC` surface, `#0F766E` teal accent, `#E5E7EB` borders), collapsible desktop/mobile `AppShell`, UI primitives, `WorkloadContext` localStorage state, and initial `/`, `/analyze`, `/dashboard`, `/optimizations`, `/docs`, and `/report/demo-123` views.
  - Implemented Task 1 centralized pricing catalog (`src/data/pricing/providers.ts`, `verified-models.ts`, `unverified-models.ts`, `catalog.ts`) covering 6 providers (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq) and 19 verified models + 3 unverified/unavailable entries.
  - Documented official rates, caching, and batch tables in `PRICING_SOURCES.md` and added `tests/pricing-catalog.test.ts` (7 tests).
- **Learnings**:
  - Keeping unverified entries (e.g., Groq Llama 3.1/3.3 Contact Sales and retired `deepseek-chat`) isolated with `null` prices prevents accidental silent zeroing or misleading spend totals.
- **Blockers**:
  - Initial model IDs in early Stage 1 stubs didn't match current provider docs (`gemini-helium`, `mistral-5-nano`, `deepseek-flash`, etc.); resolved by standardizing the catalog and wiring dropdowns cleanly.
- **Next-Day Plan**:
  - Build the deterministic Base Monthly Cost Engine and Model Downgrade Recommendation Engine with pure TypeScript tests.

---

## Day 2 — Deterministic Base Cost Engine & Model Downgrade Engine

- **Hours Worked**: 6.0 hours
- **Work Completed**:
  - Implemented Task 2 `src/lib/cost-engine/` (`base-cost.ts`, `validation.ts`, `types.ts`) with exact token and USD calculations, strict non-negative finite validation (`NaN`/`Infinity` rejection), currency lock (`USD`), and `formatCost()`.
  - Added `tests/cost-engine.test.ts` (11 tests, including the 40K-request worked example -> `$160` in / `$160` out / `$320` total).
  - Implemented Task 3 `src/lib/downgrade-engine/` (`engine.ts`, `quality.ts`) enforcing `standard`/`high`/`critical` quality gates, excluding unverified models, ranking top 3 alternatives by savings, and connecting results to `/dashboard`.
  - Added `tests/downgrade-engine.test.ts` (9 tests).
- **Learnings**:
  - Using Node.js 24 native TypeScript test execution (`node --test tests/*.test.ts`) removes Jest/Vitest config overhead, provided relative imports inside `src/lib/*` use explicit `.ts` extensions and pure code avoids `next/*` server wrappers.
- **Blockers**:
  - Mixed valid/invalid workload batches initially risked halting the whole summary; solved by returning per-workload errors while aggregating only valid rows.
- **Next-Day Plan**:
  - Implement provider-specific Prompt Caching, Batch Processing, and Smart Model Routing engines.

---

## Day 3 — Prompt Caching, Batch Processing & Smart Routing Engines

- **Hours Worked**: 7.0 hours
- **Work Completed**:
  - Implemented Task 4 `src/lib/caching-engine/caching.ts`: modeled provider-specific cache reads vs. write overhead multipliers (Anthropic 5m `1.25x` / 1h `2.0x`), minimum cacheable token thresholds (DeepSeek `64`, Anthropic `512`, OpenAI `1024`, Gemini `4096`), break-even TTL detection, and unsupported model exclusion (`mistral-small-latest`). Added 9 tests in `tests/caching-engine.test.ts`.
  - Implemented Task 5 `src/lib/batch-engine/batch.ts`: partitioned synchronous vs. batch tokens using verified asymmetric input/output batch rates (without hardcoding a fake 50% discount) and excluded DeepSeek (which uses Off-Peak pricing). Added 8 tests in `tests/batch-engine.test.ts`.
  - Implemented Task 6 `src/lib/routing-engine/` (`classifier.ts`, `router.ts`): deterministic rule-based task profiling (`direct-route` vs. `tiered-split`), context-window checks, and quality trade-off warnings. Added 8 tests in `tests/routing-engine.test.ts`.
- **Learnings**:
  - Combining caching, batch, and downgrade percentages naively double-counts savings; keeping each lever itemized cleanly on baseline tokens eliminates overlapping claims.
- **Blockers**:
  - Needed explicit stackability metadata per provider/model because Anthropic & Gemini stack batch + caching whereas Groq batch does not stack with prompt caching.
- **Next-Day Plan**:
  - Implement server-side Google Gemini natural-language workload extraction (`/api/analyze-workload`).

---

## Day 4 — Gemini AI Workload Analyzer & Prompt Hardening

- **Hours Worked**: 5.5 hours
- **Work Completed**:
  - Implemented Task 7 `src/lib/gemini-analyzer/` (`prompt.ts`, `schemas.ts`, `client.ts`, `rate-limit.ts`, `route-handler.ts`) and `src/app/api/analyze-workload/route.ts`.
  - Added `<untrusted_workload_description>` delimiter wrapping with closing-tag neutralization, Zod schema bounds, `explicit`/`inferred`/`missing` provenance badges, `null` enforcement for unstated numbers, and `16KB` / `4000-char` / `10 req/min` IP limits.
  - Integrated editable draft review and user approval flow in `/analyze` before running calculations, plus 7 automated tests in `tests/gemini-analyzer.test.ts`.
- **Learnings**:
  - Keeping the Gemini API key strictly in the server `x-goog-api-key` header (never URL query strings and never `NEXT_PUBLIC_`) prevents accidental secret leakage in error traces or browser bundles.
- **Blockers**:
  - Prompt injection tests initially escaped XML tags if closing tags were verbatim in user text; solved cleanly via `sanitizeUntrustedDescription()`.
- **Next-Day Plan**:
  - Build the Supabase PostgreSQL schema, RLS policies, guest HMAC session cookies, and server-recomputed CRUD APIs.

---

## Day 5 — Supabase Backend, Shareable Reports & Resend Email Integration

- **Hours Worked**: 7.5 hours
- **Work Completed**:
  - Created `supabase/migrations/001_initial_schema.sql` and `002_sharing_and_leads.sql` (`workloads`, `analysis_reports`, `optimization_recommendations`, `report_metadata`, `leads`, `email_deliveries`) with UUID keys, timestamps, indexes, and RLS policies.
  - Implemented `src/lib/supabase/` (`auth.ts`, `repository.ts`, `route-handlers.ts`, `schemas.ts`) with HMAC-signed guest workspace sessions, JWT verification, and trusted server-side report recalculation. Added 5 tests in `tests/supabase-backend.test.ts`.
  - Implemented Task 9 `src/app/report/[id]/page.tsx`, PII-free public snapshots with disable/revoke/expiration support, Resend transactional HTML email delivery (`src/lib/email/`) with idempotency deduplication and XSS escaping, and `/api/leads` explicit consent capture. Added 4 tests in `tests/sharing-email.test.ts`.
- **Learnings**:
  - Validating React 19 / Next.js 16 lint rules (`eslint-config-next`) caught compiler sensitivity around `setState` inside effects early, keeping client modals clean.
- **Blockers**:
  - Needed strict separation between `user_id` ownership (RLS `auth.uid()`) and HMAC guest `owner_id` scoping inside Next.js Route Handlers so demo users can persist reports without mandatory login while remaining isolated from cross-workspace access.
- **Next-Day Plan**:
  - Run full security & test audit (Task 10), implement `$5/day` AI spend cap, set up GitHub Actions CI, and complete final docs + Vercel prep (Task 11).

---

## Day 6 — Security Audit, $5/Day AI Cap, GitHub Actions CI & Final Docs

- **Hours Worked**: 5.5 hours
- **Work Completed**:
  - Audited entire repository (`process.env`, `NEXT_PUBLIC_`, `dangerouslySetInnerHTML`, `console.*` secret logs, auth/RLS boundaries).
  - Implemented configurable `$5/day` AI usage cap (`src/lib/gemini-analyzer/usage-cap.ts`, `AI_DAILY_BUDGET_USD=5`) with `maxOutputTokens: 1024`, pre-flight `429 DAILY_BUDGET_EXCEEDED` + `Retry-After`, and `usageMetadata` reconciliation.
  - Hardened `idOrSlug` regex checks, moved `/api/leads` consent validation prior to DB checks, added email subject CRLF stripping, and configured security HTTP headers in `next.config.ts`.
  - Created `.github/workflows/ci.yml`, `tests/security-audit.test.ts` (bringing suite to **73/73 passing**), updated `.gitignore` (`!.env.example`) for Vercel/Git hygiene, and authored all 13 submission documentation files.
- **Learnings**:
  - Checking `git status --short` revealed `.env*` in `.gitignore` was masking `.env.example`; adding `!.env.example` ensures teams cloning the repo or setting up Vercel see the template immediately.
- **Blockers**:
  - Live external Gemini/Supabase/Resend cloud keys were unavailable in this sandboxed dev environment, so end-to-end validation relies on deterministic mock clients locally while live API route validation (`POST /api/leads` returning `400` and `/` security headers) was verified on the local Next.js server.
- **Next-Day Plan**:
  - Configure production secrets in Vercel & Supabase, run migrations against live Supabase Postgres, capture UI screenshots, record walkthrough video, and complete the 3 customer discovery interviews.
