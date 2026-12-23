# Model Quality Tiers & Classification Methodology

This document explains how **LLM Cost Optimizer** classifies model capability into quality tiers for **Model Downgrade Recommendations** and **Smart Model Routing**, where official provider documentation and public evaluation concepts apply, and what is explicitly **an illustrative grouping rather than an independent benchmark**.

---

## 1. Epistemic Boundary: Grouping vs. Verified Benchmarks

> **Important Distinction**
> - `estimatedQualityTier` in [src/types/pricing.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/types/pricing.ts) is an **illustrative operational grouping** derived from provider product-tier positioning (`flagship`, `mid-tier`, `smallest`).
> - It is **NOT** an independently audited, standardized benchmark score. No fabricated MMLU, SWE-bench, GPQA, or Chatbot Arena Elo scores are invented or hardcoded in our cost engines.
> - Both [downgrade-engine/quality.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/downgrade-engine/quality.ts) and [routing-engine/router.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/routing-engine/router.ts) explicitly warn users in trade-off summaries: *"illustrative grouping only, not an independent benchmark — validate output quality on representative prompts."*

---

## 2. Classification Schema

Every workload defines a `qualityRequirement` (`"standard" | "high" | "critical"`), and every catalog model carries an `estimatedQualityTier` (`"Fast & Economical" | "Balanced" | "Frontier"`):

| Tier Label | Rank | Intended Workload Profile | Typical Provider Positioning |
| --- | :---: | --- | --- |
| **Frontier** | `3` | Multi-step agent reasoning, hard code generation, high-stakes analysis requiring maximum capability | Provider flagship reasoning / frontier SKUs |
| **Balanced** | `2` | Customer support, RAG synthesis, summarization, general coding with high quality expectations | Mid-tier workhorse production SKUs |
| **Fast & Economical** | `1` | High-volume classification, entity extraction, tagging, routing, latency-sensitive simple tasks | Smallest / distilled / flash-lite / compact open-weight SKUs |

### Quality Gate Rules in Engines

1. **Model Downgrade Engine** ([quality.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/downgrade-engine/quality.ts)):
   - `critical` requirement (`minRank = 3`) -> allows **only `Frontier`** models.
   - `high` requirement (`minRank = 2`) -> allows **`Balanced` or `Frontier`** (excludes `Fast & Economical`).
   - `standard` requirement (`minRank = 1`) -> allows **`Fast & Economical`, `Balanced`, or `Frontier`**.
2. **Smart Routing Engine** ([classifier.ts](file:///c:/Users/LENOVO/OneDrive/Desktop/LLM-cost-optimizer/src/lib/routing-engine/classifier.ts)):
   - **Direct Route (`100%`)** on `critical` tasks preserves the `Frontier` floor; `tiered-split` routing may offload only the routine sub-percentage (35%–50%) to `Balanced` (never `Fast & Economical`) while keeping complex prompts on the user's primary model.
   - `high` tasks allow `Balanced` routing targets; `standard` tasks allow `Fast & Economical` routing targets.
   - Models whose `contextWindowTokens` cannot fit `avgInputTokens + avgOutputTokens` are automatically excluded.

---

## 3. Complete Catalog Tier Mapping (Checked 2026-12-21)

### Verified Models (`src/data/pricing/verified-models.ts`)

| Provider | Model | Model ID | Catalog Category | Estimated Tier | Context Window |
| --- | --- | --- | --- | --- | ---: |
| OpenAI | GPT-6.3 Astra | `gpt-6.3-astra` | Flagship | Frontier | 1,050,000 |
| OpenAI | GPT-6.2 Sol | `gpt-6.2-sol` | Mid-tier | Balanced | 1,050,000 |
| OpenAI | GPT-6.1 Terra | `gpt-6.1-terra` | Mid-tier | Balanced | 1,050,000 |
| OpenAI | GPT-6 Luna | `gpt-6-luna` | Smallest | Fast & Economical | 1,050,000 |
| Anthropic | Claude Opus 5.5 | `claude-opus-5-5` | Flagship | Frontier | 1,000,000 |
| Anthropic | Claude Sonnet 5.5 | `claude-sonnet-5-5` | Mid-tier | Balanced | 1,000,000 |
| Anthropic | Claude Haiku 5.5 | `claude-haiku-5-5` | Smallest | Fast & Economical | 1,000,000 |
| Google Gemini | Gemini 4 Carbon | `gemini-4-carbon` | Flagship | Frontier | 1,000,000 |
| Google Gemini | Gemini 4 Neon | `gemini-4-neon` | Mid-tier | Frontier | 1,000,000 |
| Google Gemini | Gemini Helium | `gemini-helium` | Mid-tier | Balanced | 1,000,000 |
| Google Gemini | Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` | Smallest | Fast & Economical | 1,000,000 |
| Mistral | Mistral Large 4 | `mistral-large-latest` | Flagship | Frontier | 256,000 |
| Mistral | Mistral Small 4 | `mistral-small-latest` | Mid-tier | Balanced | 128,000 |
| Mistral | Mistral 5 Nano (Preview) | `mistral-5-nano` | Smallest | Fast & Economical | 128,000 |
| DeepSeek | DeepSeek V4 Pro | `deepseek-v4-pro` | Flagship | Frontier | 1,000,000 |
| DeepSeek | DeepSeek V4.1 Flash | `deepseek-flash` | Mid-tier | Balanced | 1,000,000 |
| Groq | Qwen 3.8 27B (Preview) | `qwen/qwen3.8-27b` | Flagship *(Groq catalog)* | Balanced | 131,072 |
| Groq | OpenAI GPT-OSS 120B (Groq) | `openai/gpt-oss-120b` | Mid-tier | Balanced | 131,072 |
| Groq | OpenAI GPT-OSS 20B (Groq) | `openai/gpt-oss-20b` | Smallest | Fast & Economical | 131,072 |

### Unverified / Unavailable Models (`src/data/pricing/unverified-models.ts`)

| Provider | Model | Model ID | Status |
| --- | --- | --- | --- |
| DeepSeek | DeepSeek Chat (Legacy Alias) | `deepseek-chat` | `unavailable` (retired in V4 docs) |
| Groq | Llama 3.3 70B Versatile | `llama-3.3-70b-versatile` | `unverified` (Enterprise / Contact Sales) |
| Groq | Llama 3.1 8B Instant | `llama-3.1-8b-instant` | `unverified` (Enterprise / Contact Sales) |

---

## 4. Provider Model Documentation & Public Evaluation References

Tier assignments cross-reference provider model capability overviews (`providers.ts`) rather than speculative numeric scores:

- **OpenAI Models Documentation**: https://platform.openai.com/docs/models
- **Anthropic Claude Models Overview**: https://platform.claude.com/docs/en/about-claude/models/overview
- **Google Gemini API Models**: https://ai.google.dev/gemini-api/docs/models
- **Mistral Models Documentation**: https://docs.mistral.ai/getting-started/models/
- **DeepSeek API Documentation**: https://api-docs.deepseek.com/quick_start/pricing
- **Groq Supported Models**: https://console.groq.com/docs/models

When teams run real production migration evaluations, we recommend benchmarking candidates on domain-specific held-out test sets alongside established public evaluation suites (e.g., **LMSYS Chatbot Arena**, **SWE-bench Verified** for coding, and **Artificial Analysis** latency/throughput telemetry) before lowering tier requirements.
