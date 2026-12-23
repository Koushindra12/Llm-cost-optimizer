# Landing Page Copy & Messaging Guide

This document records the marketing copy implemented in [src/app/page.tsx](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/app/page.tsx) and [src/data/landing.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/data/landing.ts), along with clearly labeled illustrative social proof and FAQs.

---

## 1. Hero Copy

- **Headline**:
  > Stop Overpaying for AI.
- **Subheadline** *(from `src/data/landing.ts` / product brief)*:
  > Analyze your LLM workload, discover smarter model choices, and uncover opportunities to reduce your AI API spending.
- **Primary CTA**:
  - `"Enter Cost Analysis Workspace"` (`src/app/page.tsx`, routes to `/dashboard`) / `"Analyze My AI Costs"` (`/analyze`)
- **Secondary CTA**:
  - `"Test Save Analysis Modal"` (`src/app/page.tsx`) / `"Configure Workloads"` (`/analyze`)

---

## 2. Core Problem & How-It-Works Messaging (`src/data/landing.ts`)

### The Hidden Cost Problem
1. **Frontier models on routine traffic** (`60–80% over-provisioned`): *"Teams default every endpoint to flagship reasoning models even when classification, triage, and extraction perform reliably on fast-tier models."*
2. **Uncached system & RAG prefixes** (`40–70% repeated input tokens`): *"Re-sending identical policy prompts, tool schemas, and few-shot examples on every request inflates input token spend unnecessarily."*
3. **Synchronous billing for async jobs** (`Up to 50% batch discount missed`): *"Nightly digests, bulk enrichment, and evaluation runs often hit real-time endpoints instead of asynchronous batch queues."*

### How It Works (3 Steps)
1. **01 — Describe or configure your workloads**: Enter provider, model, token averages, and request volume manually—or paste a plain-English summary to auto-populate editable fields.
2. **02 — Model routing & token economics analysis**: Evaluates model tier fit, prompt prefix repetition, batch eligibility, and tiered request routing across 6 providers.
3. **03 — Inspect trade-offs & share the report**: Compare top 3 model alternatives side-by-side, inspect quality trade-offs per optimization lever, and export a clean PII-free summary link.

---

## 3. Illustrative Social Proof *(Fictional Demo Labels Only)*

> **Transparency Notice**: The brand badges in `DEMO_BRANDS` ([src/data/landing.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/data/landing.ts)) are **strictly fictional placeholder demo brands** created for UI preview purposes. Zero real customer logos, testimonials, or partnerships are claimed.

| Fictional Demo Brand Label | Category Tag | Status |
| --- | --- | --- |
| Northstar Ops | Demo SaaS | Illustrative placeholder only |
| CinderStack | Demo DevTools | Illustrative placeholder only |
| Kestrel Health | Demo AI | Illustrative placeholder only |
| VerveLedger | Demo Fintech | Illustrative placeholder only |
| LatticeFlow | Demo Cloud | Illustrative placeholder only |

---

## 4. Five Frequently Asked Questions (FAQs)

*(FAQs 1–4 are currently stored in `LANDING_FAQS` inside `src/data/landing.ts`; FAQ 5 documents the server-side AI extractor & cost guardrails added in Tasks 7–10.)*

1. **Are the pricing figures and savings calculations real-time provider quotes?**
   *(Implemented in `src/data/landing.ts`)* Cost calculations use centralized pricing tables audited against official provider documentation on **2026-12-21** (`PRICING_SOURCES.md`), with unverified prices excluded (`null`). Always validate current provider pricing and run quality evaluations on your own prompts before switching production traffic.
2. **Does LLM Cost Optimizer require my OpenAI or Anthropic API keys?**
   No. You never enter OpenAI, Anthropic, Mistral, DeepSeek, or Groq production keys. In local mode, workloads persist in browser `localStorage`; when backend services are configured, workloads sync to your isolated workspace session.
3. **What optimization levers are modeled in the analysis?**
   *(Implemented in `src/data/landing.ts`)* The analyzer models four distinct FinOps levers without double counting: right-sized model downgrade (respecting quality tier), provider-specific prompt prefix caching, asynchronous batch processing, and rule-based smart tiered routing.
4. **Can I share an analysis without exposing company or personal info?**
   *(Implemented in `src/data/landing.ts`)* Yes. The shareable report route (`/report/[id]` and `/report/demo-123`) strips owner identifiers and personal contact fields, presenting only aggregated spend, workload shapes, optimization levers, and model comparisons—with instant revocation and expiration support.
5. **How does the Plain-English Workload Extractor protect privacy and prevent runaway AI costs?**
   *(Tasks 7 & 10 server safeguard copy)* Plain-English workload descriptions are processed strictly server-side with untrusted-input XML delimiters, validated by Zod, capped at `4,000` characters, rate-limited per IP (`10 req/min`), and bounded by a server-enforced **`$5/day` AI budget cap** (`AI_DAILY_BUDGET_USD=5`). Missing numeric inputs are never guessed (`null` + clarification questions).
