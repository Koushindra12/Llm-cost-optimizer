# Product Metrics & Measurement Plan

This document defines the **North Star Metric**, three supporting **Input Metrics**, and how each is measured against the application's architecture and Supabase schema.

---

## 1. North Star Metric (NSM)

### **Weekly Qualified Cost Reports Generated (`WQR`)**
- **Definition**: The count of distinct workspace sessions per rolling 7-day window that create or compute a complete multi-lever analysis report containing **`>= 1` valid verified workload**, view the results (`/dashboard` or `/optimizations`), and take a downstream action (save report to Postgres, generate a shareable `/report/[slug]` link, email a report, or update workloads after reviewing recommendations).
- **Why This Metric**:
  - Measures genuine FinOps value rather than vanity pageviews or empty demo resets.
  - Naturally links workload setup quality (`/analyze`), optimization discovery (`/dashboard`, `/optimizations`), and team alignment (`/report/[id]`, `/api/reports/send-email`).

---

## 2. Three Input Metrics

1. **Workload Intake Completion Rate (`%`)**
   - *Formula*: `Workloads Approved for Calculation / (Manual Form Starts + Gemini Plain-English Extractions Attempted)`
   - *Goal*: Track friction between starting configuration (`/analyze`), resolving Gemini `clarificationQuestions` on `"missing"` fields, and approving final numbers.
2. **Optimization Actionability & Exploration Rate (`%`)**
   - *Formula*: `Sessions Visiting /optimizations or Comparing >=1 Alternative Model / Total Sessions Viewing /dashboard`
   - *Goal*: Verify users inspect quality trade-offs (`Model Downgrade`, `Prompt Caching`, `Batch Processing`, `Smart Routing`) instead of bouncing after viewing headline savings.
3. **Report Share & Save Conversion Rate (`%`)**
   - *Formula*: `(Saved Reports + Public Share Activations + Confirmed Resend Emails) / Weekly Qualified Cost Reports`
   - *Goal*: Measures the core PLG loop where engineers export PII-free `/report/[slug]` reports for team/CTO review.

---

## 3. Measurement Methodology

### Currently Instrumented in Database Schema (`001_initial_schema.sql` & `002_sharing_and_leads.sql`)
When connected to Supabase, reliable server-side SQL queries directly measure backend outcomes without relying on easily blocked client trackers:
- **Reports & Public Sharing**: Query `public.analysis_reports` (`created_at`, `workload_count`, `is_public`, `revoked_at`, `expires_at`, `owner_id`).
- **Recommendation Method Breakdown**: Aggregate `public.optimization_recommendations` grouped by `method` (`model-downgrade`, `prompt-caching`, `batch-processing`, `smart-routing`) and `status`.
- **Confirmed Email Deliveries**: Query `public.email_deliveries` where `status = 'sent'` and `provider_message_id IS NOT NULL` (never counting failed or deduplicated sends).
- **Consented Lead Funnel**: Query `public.leads` segmented by `monthly_spend_band` and explicit `marketing_consent`.
- **AI Extractor Health & Budget Pressure**: Track HTTP `200`, `400`, `429 RATE_LIMITED`, and `429 DAILY_BUDGET_EXCEEDED` responses plus `usageMetadata` token spend on `POST /api/analyze-workload`.

### Planned Client Product Analytics *(Not Yet Connected)*
- Lightweight privacy-respecting frontend funnel events (e.g., `analyze_mode_selected`, `gemini_draft_edited`, `dashboard_tab_switched`, `report_link_copied`) are currently **not wired to an external analytics SaaS** (like PostHog or Plausible) to keep the assignment minimal and dependency-free. Adding a thin analytics wrapper inside `WorkloadContext` and `ShareReportActions` will close client funnel visibility for Intake Completion and Exploration Rate post-launch.
