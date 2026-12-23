# System Architecture

**LLM Cost Optimizer** is structured as a modular Next.js App Router application where deterministic financial math, centralized pricing metadata, untrusted AI extraction, and database persistence live in isolated TypeScript packages under `src/lib/` and `src/data/`.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    User["Developer / Founder Browser"] -->|Page Navigation| Pages["Next.js App Router UI\n(/, /analyze, /dashboard, /optimizations, /docs, /report/[id])"]
    Pages -->|React Context + localStorage| State["WorkloadContext & Client Validation"]
    Pages -->|POST /api/analyze-workload| GeminiRoute["Gemini Route Handler\n(Size Limit, IP Rate Limit, $5/day Cap)"]
    GeminiRoute -->|Sanitized Delimited Prompt| GeminiAPI["Google Gemini API\n(Structured JSON Output)"]
    Pages -->|POST /api/workloads & /api/reports| SupabaseRoutes["Supabase Route Handlers\n(HMAC Cookie / JWT Auth + Zod)"]
    Pages -->|POST /api/reports/send-email & /api/leads| EmailLeadRoutes["Email & Lead Route Handlers\n(Idempotency, Consent, CRLF Guard)"]

    SupabaseRoutes --> Engines
    State --> Engines

    subgraph Engines["Deterministic Pure TypeScript FinOps Engines"]
        Catalog["Centralized Pricing Catalog\n(19 Verified, 3 Unverified)"]
        Base["base-cost.ts"]
        Downgrade["downgrade-engine"]
        Caching["caching-engine"]
        Batch["batch-engine"]
        Routing["routing-engine"]
        Catalog --> Base
        Catalog --> Downgrade
        Catalog --> Caching
        Catalog --> Batch
        Catalog --> Routing
    end

    SupabaseRoutes --> DB[("Supabase PostgreSQL + RLS\nworkloads, analysis_reports,\noptimization_recommendations,\nreport_metadata, leads, email_deliveries")]
    EmailLeadRoutes --> DB
    EmailLeadRoutes --> ResendAPI["Resend Transactional Email API"]
```

---

## 2. Frontend & Backend Folder Structure

### Frontend (`src/app`, `src/components`, `src/context`)

- `src/app/page.tsx` — Marketing landing page with live metrics summary and save-analysis modal trigger.
- `src/app/(app)/` — Shared authenticated-workspace-style `AppShell` (`layout.tsx`), hosting:
  - `analyze/page.tsx` — Multi-step manual workload configurator and Gemini natural-language intake preview/approval UI.
  - `dashboard/page.tsx` — Financial analytics KPI cards, Recharts visualizations, model comparison, and workload breakdown.
  - `optimizations/page.tsx` — Detailed per-lever optimization inspection (Model Downgrade, Prompt Caching, Batch Processing, Smart Routing).
  - `docs/page.tsx` — Interactive reference for model pricing catalog and assumptions.
- `src/app/report/[id]/page.tsx` — Server-rendered shareable report page with dynamic Open Graph `generateMetadata` and PII-free public snapshots.
- `src/components/` — Reusable UI primitives (`ui/`), shell navigation (`layout/`), modals (`modals/lead-capture-modal.tsx`), share actions (`report/`), and workload builders (`workload/`).
- `src/context/workload-context.tsx` — Unified client state managing localStorage persistence, engine recalculation, and optional server sync.

### Backend Route Handlers (`src/app/api/*`) & Libraries (`src/lib/*`)

All Next.js API Route Handlers are thin wrappers delegating to pure, unit-testable Web `Request`/`Response` handlers under `src/lib/`:

- `src/lib/cost-engine/` — `calculateWorkloadCost`, `calculateTotalMonthlyCost`, `validateWorkload`, `formatCost`.
- `src/lib/downgrade-engine/` — `findAlternativeModels`, `calculateModelSavings`, `rankModelAlternatives`, `generateDowngradeRecommendations`.
- `src/lib/caching-engine/` — Provider-specific prompt caching token partitioning, TTL/write-overhead checks, minimum token thresholds.
- `src/lib/batch-engine/` — Verified asynchronous batch rate calculation with constraint and stackability modeling.
- `src/lib/routing-engine/` — Rule-based workload classification (`routine`, `mixed`, `complex`) and context-aware candidate ranking.
- `src/lib/gemini-analyzer/` — `prompt.ts`, `schemas.ts`, `client.ts`, `rate-limit.ts`, `usage-cap.ts` (`DailyAiUsageTracker`), and `route-handler.ts`.
- `src/lib/supabase/` — `server.ts`, `auth.ts` (HMAC guest cookies + Supabase Auth Bearer JWT), `schemas.ts`, `repository.ts`, and `route-handlers.ts`.
- `src/lib/email/` — `template.ts` (XSS-escaped HTML + plain text), `send-report-email.ts` (Resend SDK integration, idempotency, CRLF protection).

---

## 3. Database Design

Defined in [001_initial_schema.sql](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/supabase/migrations/001_initial_schema.sql) and [002_sharing_and_leads.sql](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/supabase/migrations/002_sharing_and_leads.sql):

| Table | Purpose | Key Constraints & Indexes | RLS Policy Summary |
| --- | --- | --- | --- |
| `public.workloads` | Saved user/guest LLM workloads | UUID PK, `uq_workloads_owner_name (owner_id, name)`, check constraints on providers & non-negative bounds | `user_id = auth.uid()` for authenticated direct access; server handlers enforce `owner_id` scoping for HMAC guest workspaces |
| `public.analysis_reports` | Saved financial analysis snapshots | UUID PK, unique `share_slug`, `is_public`, `expires_at`, `revoked_at`, `report_snapshot` JSONB, partial index on active public slugs | Public `SELECT` allowed only when `is_public = true AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`; owner CRUD |
| `public.optimization_recommendations` | Normalized per-workload recommendations | UUID PK, FK `report_id` (`ON DELETE CASCADE`), `uq_report_workload_method`, `method` enum check | Inherits parent `analysis_reports` public/owner visibility |
| `public.report_metadata` | Pricing catalog version & audit trail | UUID PK, unique FK `report_id` (`ON DELETE CASCADE`), stores `pricing_catalog_version` & `pricing_verified_date` | Inherits parent `analysis_reports` visibility |
| `public.leads` | Lead capture submissions | UUID PK, optional `report_id` FK, `consent_accepted CHECK (consent_accepted = true)`, `marketing_consent` boolean | Private `SELECT` (`user_id = auth.uid()`); writes go via validated server route using service role |
| `public.email_deliveries` | Email send audit & idempotency log | UUID PK, unique `idempotency_key`, `status IN ('pending','sent','failed')`, `provider_message_id` | Owner `SELECT` via parent report |

All tables share the `public.set_updated_at()` Postgres trigger to maintain `updated_at` timestamps automatically.

---

## 4. Core API Request Flows

1. **AI Workload Extraction (`POST /api/analyze-workload`)**:
   Read body (<= `16,384` bytes) -> validate `description` (`15–4000` chars) via Zod -> check `InMemoryRateLimiter` (`10 req / 60s / IP`) -> check `DailyAiUsageTracker` (`$0.025` reserve against `AI_DAILY_BUDGET_USD=5`) -> verify `GEMINI_API_KEY` -> call Gemini with delimited `<untrusted_workload_description>` + `maxOutputTokens: 1024` -> Zod-validate response -> reconcile actual `usageMetadata` spend -> return structured draft + provenance.
2. **Trusted Report Creation (`POST /api/reports`)**:
   Resolve actor (`workspace-session` HMAC cookie or Bearer JWT) -> validate workload array (`workloadWriteSchema`) -> reject unknown/unverified model prices -> **recompute all costs & savings server-side** using `calculateTotalMonthlyCost` and the 4 optimization engines -> insert `analysis_reports`, `optimization_recommendations`, and `report_metadata` -> return PII-free report metadata.
3. **Public Share & Revocation (`GET /api/reports/[id]`, `PATCH /api/reports/[id]`)**:
   Validate `idOrSlug` against `/^[a-zA-Z0-9-]{4,120}$/` -> enforce `is_public = true`, `revoked_at === null`, `expires_at > now()` for unauthenticated callers -> strip `ownerId` (`"public"`) and `userId` (`null`) before returning snapshot.
4. **Transactional Report Email (`POST /api/reports/send-email`) & Leads (`POST /api/leads`)**:
   Enforce Zod schemas before DB checks -> verify `idempotencyKey` (`409 DUPLICATE_SUBMISSION` inside `60s` window) -> strip `\r`/`\n` from email subjects -> require `consentAccepted === true` for leads -> return `"sent"` only after Resend confirms a `messageId`.

---

## 5. Scaling Approach for 10,000 Daily Reports

At **10,000 daily reports** (~417/hour average, assuming ~2,000–3,000/hour peak burst), the deterministic calculation engines execute in `<5ms` on CPU, so the primary bottlenecks are stateful coordination and downstream APIs:

1. **Shared Rate Limiting, Daily AI Budget, & Idempotency Store**:
   Replace process-local `Map` stores (`InMemoryRateLimiter`, `DailyAiUsageTracker`, `recentSubmissionKeys`) with **Upstash Redis** (atomic `INCRBYFLOAT` + TTL for daily `$` budget, sliding-window rate limits, and `SET NX` email deduplication across Vercel serverless instances).
2. **Public Report Read Caching**:
   Wrap `GET /api/reports/[id]` and public `/report/[id]` reads in short-TTL edge caching or Next.js `use cache` (`revalidateTag(\`report-\${slug}\`)`), invalidating immediately inside `PATCH /api/reports/[id]` on revoke/disable.
3. **Postgres Connection Pooling & Partitioning**:
   Route Vercel serverless traffic through Supabase's **Supavisor** transaction pooler (`port 6543`) to prevent connection exhaustion at burst concurrency. Keep `analysis_reports.report_snapshot` compressed/bounded and add retention archiving for expired private/guest drafts.
4. **Asynchronous Email & Gemini Fallbacks**:
   Move bulk/heavy email sends to a background queue with Resend webhook verification (`delivered`, `bounced`), and support fallback extraction templates when daily Gemini quota approaches ceiling.
5. **Security Headers & Observability**:
   Maintain `next.config.ts` strict response headers (`X-Frame-Options: DENY`, `nosniff`), structured non-PII latency/error logs, and alert thresholds on `429 DAILY_BUDGET_EXCEEDED` spikes.
