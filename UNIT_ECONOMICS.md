# Unit Economics & Financial Model (Illustrative Scenario)

> **Modeling Disclaimer**: All CAC, conversion, ARPU, and ARR projections below are structured **illustrative planning assumptions** to evaluate SaaS viability and $1M ARR feasibility over 18 months. The application currently does not run paid billing.

---

## 1. Core Assumptions

### Revenue Model (Proposed Tiers)
- **Free / Explorer Tier ($0/mo)**: Interactive calculator, verified pricing catalog, 3 saved workloads, public/shareable demo reports, limited Gemini plain-English extractions.
- **Pro Team Tier ($49/mo)**: Unlimited saved workloads, private/expiring shareable reports, CSV/JSON usage import, team workspace sync, and scheduled pricing-drift email alerts.
- **Growth / FinOps Tier ($199/mo)**: Multi-environment spend monitoring, custom enterprise rate overrides (DeepSeek off-peak / Groq enterprise / committed discounts), and Slack/webhook budget alerts.
- **Blended Paid ARPU Assumption**: **$79 / month** ($948 ARR per paying customer; assumes ~80% Pro at `$49` + ~20% Growth at `$199`).

### Cost of Goods Sold (COGS) per Customer
- **Hosting & Database (Vercel + Supabase)**: ~`$1.20 / paying org / month` amortized at scale (compute mostly deterministic TS CPU + indexed Postgres reads).
- **Transactional Email (Resend)**: ~`$0.15 / paying org / month` (`<$0.001`/email).
- **Gemini AI Extraction API**: Enforced by hard app-level `AI_DAILY_BUDGET_USD=5` guardrail during early growth; average extraction call consumes ~1K–2K input + ~300–500 output tokens (`~$0.003–$0.008` actual on `gemini-2.5-flash`, capped pre-flight at `$0.025`). Even at 25 extractions/org/month, AI COGS is ~`$0.20 / org / month`.
- **Total Variable COGS**: **~$2.00 / paying customer / month** -> **~97.5% Gross Margin** (`~$77/mo` gross profit per paying customer).

### Acquisition & Conversion Assumptions
- **Free Top-of-Funnel Signups / Analyses**: Driven by PLG shareable reports, developer content, and SEO.
- **Free-to-Paid Conversion Rate**: **4.5%** of active monthly workspaces with `>= $1,000/mo` estimated LLM spend.
- **Monthly Logo Churn**: **3.5%** (~$77 gross profit / 0.035 = **~$2,200 Gross LTV**).
- **Blended Customer Acquisition Cost (CAC)**:
  - Organic / PLG Share Links / Developer Content: ~$60–$120 blended CAC
  - Targeted Paid Sponsorships / Search (scaled months 6–18): ~$350–$450 blended CAC
  - **Blended Target CAC**: **$260** -> **LTV : CAC = 8.5x**, **CAC Payback = ~3.4 months**.

---

## 2. 18-Month Path to $1M ARR Scenario

Target at **Month 18**: **$1,000,000 ARR** = **$83,333 MRR** = **~1,055 active paying customers** at `$79` blended ARPU.

| Quarter | Focus | Active Free Workspaces / Mo | Net New Paid Customers | Total Active Paid Customers | Ending MRR | Annualized Run Rate (ARR) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **M1–M3** | Launch, founder audits, Product Hunt | 1,200 | 45 | 45 | $3,555 | $42,660 |
| **M4–M6** | Shareable report loop + caching guides | 3,000 | 105 | 150 | $11,850 | $142,200 |
| **M7–M9** | Launch Pro ($49) + Growth ($199) telemetry sync | 5,500 | 190 | 340 | $26,860 | $322,320 |
| **M10–M12** | Agency partner program + SEO scale | 8,500 | 240 | 580 | $45,820 | $549,840 |
| **M13–M15** | Paid FinOps sponsorships + team expansion | 11,500 | 245 | 825 | $65,175 | $782,100 |
| **M16–M18** | Enterprise pricing overrides + annual plans | 14,000 | 235 | **1,060** | **$83,740** | **$1,004,880** |

### Key Economic Sensitivity Check
- At 14,000 free monthly analyses, a **~4.5% conversion rate** requires scaling PLG sharing and developer trust steadily; if Gemini AI usage scales alongside free users, raising `AI_DAILY_BUDGET_USD` intentionally (e.g., to `$50/day` = `$1,500/mo`) remains under **2% of MRR** at Month 18 (`$1,500 / $83,740 = 1.79%`), preserving >95% gross margins.
