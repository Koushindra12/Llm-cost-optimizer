# Go-To-Market (GTM) Strategy

## 1. Target Customer Profile (ICP)

### Primary ICP: AI-Native Startups & Scale-Ups (Seed to Series B)
- **Buyers & Champions**: CTOs, VP Engineering, Founding Engineers, AI Platform / Infrastructure Leads.
- **Spend Band**: `$1,500 – $35,000 / month` across 2+ LLM providers (typically OpenAI + Anthropic, experimenting with Gemini, DeepSeek, or Groq).
- **Trigger Pain**: Monthly LLM bill jumps abruptly after shipping an agentic loop, RAG pipeline, or high-volume support bot; finance asks why gross margins dropped.

### Secondary ICP: AI Agencies & Consultancies
- Building bespoke client workflows (support, document extraction, code assistants) and needing clean, PII-free ROI/cost-projection reports (`/report/[slug]`) to justify model architecture choices to clients.

---

## 2. First 100 Users Strategy

The product's core wedge is **zero-friction instant value without requiring production API keys or billing credentials**:

1. **Users 1–20 — Direct Founder & Engineering Network Teardowns**:
   - Run 20 hands-on 15-minute cost audits using the Plain-English Gemini Extractor + deterministic breakdown.
   - Deliver a shareable PII-free `/report/[slug]` URL showing exact caching/batch/downgrade levers that engineers can paste directly into Slack or Notion for approval.
2. **Users 21–60 — Public "LLM FinOps Teardown" Content + Product Hunt Launch**:
   - Publish reproducible cost breakdown case studies comparing Frontier vs. Balanced vs. Open-Weight routing (e.g., *"Why 70% repeated RAG prefixes cost more than your model choice"*).
   - Launch on Product Hunt with an open sandbox at `/analyze` and `/dashboard` preloaded with realistic workloads so visitors experience interactive ROI in <30 seconds.
3. **Users 61–100 — Open-Source Pricing Verification & Developer Community**:
   - Maintain `PRICING_SOURCES.md` and the verified catalog schema publicly on GitHub so developers bookmark the project as a transparent, anti-hallucination LLM cost benchmark (no hidden affiliate bias, no "magic 80% off" claims).

---

## 3. Acquisition Channels

| Channel | Motion | Why It Fits | Consent & Trust Guardrail |
| --- | --- | --- | --- |
| **Product-Led Growth (Shareable Reports)** | Users email or copy `/report/[slug]` links to teammates/CTOs; recipients click through to run their own audit | Every generated optimization report acts as a B2B referral artifact with zero PII leaked | Public URLs strip personal data; explicit revocation & expiry (`revoked_at`, `expires_at`) |
| **Developer Communities (GitHub, HN, X/Twitter, Discord)** | Technical teardowns on provider caching pitfalls (Anthropic write multipliers, Mistral unsupported models, DeepSeek Off-Peak) | Engineers actively distrust vague AI calculators; transparent pure-TS math earns trust | Clearly separate verified provider docs from illustrative quality tiers |
| **Technical SEO (`/docs` & Provider Cost Guides)** | Pages targeting *"Anthropic vs OpenAI prompt caching cost calculator"*, *"Gemini batch API vs synchronous calculator"* | High commercial intent from engineers currently configuring production endpoints | Transparent verification dates (`2026-12-21`) and official URL citations |
| **Opt-in Email Follow-up (`/api/leads`)** | Users save their cost analysis via Resend email modal | Captures high-intent leads actively benchmarking LLM bills | Enforces `consentAccepted === true` strictly and keeps `marketingConsent = false` by default unless explicitly opted in |
