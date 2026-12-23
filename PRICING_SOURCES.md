# AI Model Pricing Sources

All figures below were checked on **2026-12-21** against official provider pricing pages and API documentation.
Currency is **USD per 1,000,000 (1M) tokens** unless explicitly noted otherwise.

> **Accuracy Policy**
> - Verified pricing entries live in `src/data/pricing/verified-models.ts`.
> - Unverified, Enterprise/Contact-Sales, or retired entries live separately in `src/data/pricing/unverified-models.ts` with `null` prices and are never silently used for cost calculations.
> - `estimatedQualityTier` in the catalog is an illustrative grouping only and is **not** an independently verified benchmark.

---

## 1. Standard Base Model Pricing (Verified)

| Provider | Model | Model ID | Category | Input / 1M Tokens | Output / 1M Tokens | Official Pricing URL | Date Checked |
| :--- | :--- | :--- | :--- | ---: | ---: | :--- | :--- |
| OpenAI | GPT-6.3 Astra | `gpt-6.3-astra` | Flagship | $8.00 | $40.00 | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | GPT-6.2 Sol | `gpt-6.2-sol` | Mid-tier | $2.00 | $10.00 | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | GPT-6.1 Terra | `gpt-6.1-terra` | Mid-tier | $1.00 | $5.00 | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | GPT-6 Luna | `gpt-6-luna` | Smallest | $0.10 | $0.50 | https://openai.com/api/pricing/ | 2026-12-21 |
| Anthropic | Claude Opus 5.5 | `claude-opus-5-5` | Flagship | $4.00 | $20.00 | https://www.anthropic.com/pricing | 2026-12-21 |
| Anthropic | Claude Sonnet 5.5 | `claude-sonnet-5-5` | Mid-tier | $2.00 | $10.00 | https://www.anthropic.com/pricing | 2026-12-21 |
| Anthropic | Claude Haiku 5.5 | `claude-haiku-5-5` | Smallest | $0.10 | $0.50 | https://www.anthropic.com/pricing | 2026-12-21 |
| Google Gemini | Gemini 4 Carbon | `gemini-4-carbon` | Flagship | $4.00 | $20.00 | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | Gemini 4 Neon | `gemini-4-neon` | Mid-tier | $3.00 | $15.00 | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | Gemini Helium | `gemini-helium` | Mid-tier | $1.50 | $7.50 | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` | Smallest | $0.30 | $2.50 | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Mistral | Mistral Large 4 | `mistral-large-latest` | Flagship | $0.70 | $2.10 | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| Mistral | Mistral Small 4 | `mistral-small-latest` | Mid-tier | $0.15 | $0.60 | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| Mistral | Mistral 5 Nano (Preview) | `mistral-5-nano` | Smallest | $0.105 | $0.30 | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| DeepSeek | DeepSeek V4 Pro *(Peak)* | `deepseek-v4-pro` | Flagship | $1.32 | $3.96 | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| DeepSeek | DeepSeek V4.1 Flash *(Peak)* | `deepseek-flash` | Mid-tier | $0.30 | $1.20 | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| Groq | Qwen 3.8 27B (Preview) | `qwen/qwen3.8-27b` | Flagship | $0.80 | $4.00 | https://console.groq.com/docs/models | 2026-12-21 |
| Groq | OpenAI GPT-OSS 120B | `openai/gpt-oss-120b` | Mid-tier | $0.15 | $0.60 | https://groq.com/pricing | 2026-12-21 |
| Groq | OpenAI GPT-OSS 20B | `openai/gpt-oss-20b` | Smallest | $0.075 | $0.30 | https://groq.com/pricing | 2026-12-21 |

### Context & Tier Notes
- **OpenAI**: Short-context pricing applies up to 272K input tokens; requests exceeding 272K double input/cached rates and apply a 1.5x multiplier on output.
- **Anthropic**: `claude-haiku-5-5` standard rate (`$0.10 / $0.50`) applies to prompts $\le 100\text{K}$ tokens; prompts $> 100\text{K}$ bill at `$0.50` input / `$2.50` output. US-only residency (`inference_geo: "us"`) adds a 1.1x multiplier.
- **Google Gemini**: Output prices include thinking/reasoning tokens where applicable. Paid tier is required for `gemini-4-carbon`, `gemini-4-neon`, Context Caching, and Batch API.
- **Mistral**: Regional EU endpoints add ~10% over global base rates.
- **DeepSeek**: Peak hours (`Mon–Fri 01:00–04:00 & 06:00–10:00 UTC`, excluding CN holidays) vs. Off-Peak hours (50% lower: `deepseek-v4-pro` `$0.66 / $1.98`; `deepseek-flash` `$0.15 / $0.60`).
- **Groq**: Standard self-serve rates shown for `openai/gpt-oss-120b` (`$0.15 / $0.60`) and `openai/gpt-oss-20b` (`$0.075 / $0.30`); some Groq Console plan-tier views list `$0.33 / $0.71` and `$0.17 / $0.36` respectively.

---

## 2. Unverified / Enterprise / Unavailable Models

| Provider | Model | Model ID | Category | Status | Reason | Official URL | Date Checked |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| DeepSeek | DeepSeek Chat (Legacy Alias) | `deepseek-chat` | Smallest | `unavailable` | Retired in DeepSeek V4 docs; replaced by `deepseek-flash` and `deepseek-v4-pro`. | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| Groq | Llama 3.3 70B Versatile | `llama-3.3-70b-versatile` | Mid-tier | `unverified` | Shifted to Enterprise / Contact Sales on Groq; public per-token rates are not published. | https://groq.com/pricing | 2026-12-21 |
| Groq | Llama 3.1 8B Instant | `llama-3.1-8b-instant` | Smallest | `unverified` | Shifted to Enterprise / Contact Sales on Groq; public per-token rates are not published. | https://groq.com/pricing | 2026-12-21 |

---

## 3. Prompt Caching Pricing (Provider-Specific)

| Provider | Model ID | Supported | Cached Input / 1M | Write / Cache Rules | Status | Source URL | Date Checked |
| :--- | :--- | :--- | ---: | :--- | :--- | :--- | :--- |
| OpenAI | `gpt-6.3-astra` | Yes | $0.40 | Automatic prefix caching (5% of input) | Verified | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | `gpt-6.2-sol` | Yes | $0.10 | Automatic prefix caching (5% of input) | Verified | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | `gpt-6.1-terra` | Yes | $0.05 | Automatic prefix caching (5% of input) | Verified | https://openai.com/api/pricing/ | 2026-12-21 |
| OpenAI | `gpt-6-luna` | Yes | $0.01 | Automatic prefix caching (10% of input) | Verified | https://openai.com/api/pricing/ | 2026-12-21 |
| Anthropic | `claude-opus-5-5` | Yes | $0.20 | 5m write 1.25x ($5.00), 1h write 2.0x ($8.00), read 0.05x | Verified | https://www.anthropic.com/pricing | 2026-12-21 |
| Anthropic | `claude-sonnet-5-5` | Yes | $0.10 | 5m write 1.25x ($2.50), 1h write 2.0x ($4.00), read 0.05x | Verified | https://www.anthropic.com/pricing | 2026-12-21 |
| Anthropic | `claude-haiku-5-5` | Yes | $0.01 | 5m write 1.25x ($0.125), 1h write 2.0x ($0.20), read 0.10x (<=100K) | Verified | https://www.anthropic.com/pricing | 2026-12-21 |
| Google Gemini | `gemini-4-carbon` | Yes | $0.20 | Implicit & explicit caching; read 0.05x; hourly storage by TTL | Verified (read) | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | `gemini-4-neon` | Yes | $0.15 | Implicit & explicit caching; read 0.05x; hourly storage by TTL | Verified (read) | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | `gemini-helium` | Yes | $0.075 | Implicit & explicit caching; read 0.05x; Paid tier required | Verified (read) | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Google Gemini | `gemini-3.5-flash-lite` | Yes | Unverified | Exact per-model cached USD rate not verified in table | Unverified | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| Mistral | `mistral-large-latest` | Yes | $0.07 | 90% discount vs. $0.70 input | Verified | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| Mistral | `mistral-small-latest` | No | — | Prompt caching not listed/supported for Mistral Small 4 | Verified (N/A) | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| Mistral | `mistral-5-nano` | Yes | $0.0125 | Cached input rate for Preview model | Verified | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| DeepSeek | `deepseek-v4-pro` | Yes | $0.044 (Peak) / $0.022 (Off-Peak) | Automatic context cache hit vs. miss | Verified | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| DeepSeek | `deepseek-flash` | Yes | $0.006 (Peak) / $0.003 (Off-Peak) | Automatic context cache hit vs. miss | Verified | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| Groq | `qwen/qwen3.8-27b` | Unverified | Unverified | Caching support/rate not verified for Preview model | Unverified | https://console.groq.com/docs/models | 2026-12-21 |
| Groq | `openai/gpt-oss-120b` | Yes | $0.075 | 50% discount on matched cached inputs | Verified | https://groq.com/pricing | 2026-12-21 |
| Groq | `openai/gpt-oss-20b` | Yes | $0.0375 | 50% discount on matched cached inputs | Verified | https://groq.com/pricing | 2026-12-21 |

### Prompt Caching Minimum Prefix Thresholds & TTLs
- **OpenAI**: Minimum **1,024** tokens; default **30-minute** TTL (`1.25x` write) or optional **12-hour** TTL (`2.5x` write).
- **Anthropic**: Minimum **512** tokens for Claude 5.5 models; **5-minute** ephemeral TTL (`1.25x` write, refreshed on hits) or **1-hour** extended TTL (`2.0x` write).
- **Google Gemini**: Minimum **4,096** tokens on Gemini 4 models; default **5-minute** implicit TTL (`1.0x` base input on write; explicit TTL incurs hourly storage).
- **DeepSeek**: Minimum **64** tokens; automatic disk cache (`hours to days`, no manual TTL, `0` extra write or storage fee).
- **Mistral & Groq**: Provider-managed automatic prefix cache where supported (`mistral-small-latest` does not support prompt caching; exact numeric token floor undocumented).

---

## 4. Batch API Pricing (Provider-Specific)

| Provider | Model ID | Supported | Discount | Batch Input / 1M | Batch Output / 1M | Stackable w/ Cache | Notes | Source URL |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- | :--- |
| OpenAI | `gpt-6.3-astra` | Yes | 50% | $4.00 | $20.00 | Unverified | 24h async completion window | https://openai.com/api/pricing/ |
| OpenAI | `gpt-6.2-sol` | Yes | 50% | $1.00 | $5.00 | Unverified | 24h async completion window | https://openai.com/api/pricing/ |
| OpenAI | `gpt-6.1-terra` | Yes | 50% | $0.50 | $2.50 | Unverified | 24h async completion window | https://openai.com/api/pricing/ |
| OpenAI | `gpt-6-luna` | Yes | 50% | $0.05 | $0.25 | Unverified | 24h async completion window | https://openai.com/api/pricing/ |
| Anthropic | `claude-opus-5-5` | Yes | 50% | $2.00 | $10.00 | Yes | Message Batches API; stacks with caching | https://www.anthropic.com/pricing |
| Anthropic | `claude-sonnet-5-5` | Yes | 50% | $1.00 | $5.00 | Yes | Message Batches API; stacks with caching | https://www.anthropic.com/pricing |
| Anthropic | `claude-haiku-5-5` | Yes | 50% | $0.05 | $0.25 | Yes | <=100K prompt rate; stacks with caching | https://www.anthropic.com/pricing |
| Google Gemini | `gemini-4-carbon` | Yes | 50% | $2.00 | $10.00 | Yes | `batchGenerateContent`; supports `cached_content` | https://ai.google.dev/gemini-api/docs/pricing |
| Google Gemini | `gemini-4-neon` | Yes | 50% | $1.50 | $7.50 | Yes | `batchGenerateContent`; supports `cached_content` | https://ai.google.dev/gemini-api/docs/pricing |
| Google Gemini | `gemini-helium` | Yes | 50% | $0.75 | $3.75 | Yes | Paid tier required | https://ai.google.dev/gemini-api/docs/pricing |
| Google Gemini | `gemini-3.5-flash-lite` | Yes | 50% | $0.15 | $1.25 | Unverified | 24h SLO turnaround | https://ai.google.dev/gemini-api/docs/pricing |
| Mistral | `mistral-large-latest` | Yes | 50% | $0.35 | $1.05 | Unverified | Async batch execution | https://docs.mistral.ai/getting-started/pricing/ |
| Mistral | `mistral-small-latest` | Yes | 50% | $0.075 | $0.30 | No | Caching not supported on this model | https://docs.mistral.ai/getting-started/pricing/ |
| Mistral | `mistral-5-nano` | Yes | 50% | $0.0525 | $0.15 | Unverified | Async batch execution | https://docs.mistral.ai/getting-started/pricing/ |
| DeepSeek | `deepseek-v4-pro` | No | — | — | — | N/A | Uses 50% Off-Peak window instead of Batch API | https://api-docs.deepseek.com/quick_start/pricing |
| DeepSeek | `deepseek-flash` | No | — | — | — | N/A | Uses 50% Off-Peak window instead of Batch API | https://api-docs.deepseek.com/quick_start/pricing |
| Groq | `qwen/qwen3.8-27b` | Yes | 50% | Unverified | Unverified | No | Preview batch pricing not explicitly itemized | https://groq.com/pricing |
| Groq | `openai/gpt-oss-120b` | Yes | 50% | $0.075 | $0.30 | No | Batch does not stack with prompt caching | https://groq.com/pricing |
| Groq | `openai/gpt-oss-20b` | Yes | 50% | $0.0375 | $0.15 | No | Batch does not stack with prompt caching | https://groq.com/pricing |

---

## 5. Committed Capacity & Provisioned Throughput Arrangements

> **Important Disclosure**: Unlike self-serve token and Batch API tables, **none of the six providers publish a uniform flat public 20% committed-capacity percentage discount across all SKUs** on their standard API pricing pages. Committed capacity is sold via custom enterprise reservations, hourly Generative AI Scale Units (GSUs), Model Units (MUs), or LPU capacity bundles. In `committed-capacity-engine`, any default 20% discount scenario is explicitly labeled **`hypothetical-scenario` (not a verified public rate card)** unless a real verified contract rate is supplied.

| Provider | Program / Mechanism | Eligible Catalog Models | Excluded Models | Published Self-Serve % Discount | Commitment Conditions & Idle-Capacity Risk | Official Source URL | Date Checked |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **OpenAI** | Reserved Capacity (`$PM`) / Scale Tier | `gpt-6.3-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna` | — | Custom contract (`null` public %) | 30+ day term; enterprise threshold (~$1,500+/mo ref); unused reserved `$PM` is commit-or-lose; bursts overflow to PAYG | https://openai.com/api/pricing/ | 2026-12-21 |
| **Anthropic** | Enterprise / Hyperscaler PT (AWS Bedrock, Vertex AI) | `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` | — | Custom contract (`null` public %) | Direct API Priority Tier closed to new purchases; Bedrock/Enterprise PT uses 1m/6m non-cancelable terms (~$2,000+/mo ref) | https://www.anthropic.com/pricing | 2026-12-21 |
| **Google Gemini** | Vertex AI Provisioned Throughput (GSUs) & GCP CUDs | `gemini-4-carbon`, `gemini-4-neon`, `gemini-helium`, `gemini-3.5-flash-lite` | Direct AI Studio keys (must use Vertex AI) | Custom hourly GSU terms (`null` public %) | 1w / 1m / 3m / 1y non-refundable GSU terms; idle throughput does not roll over | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-21 |
| **Mistral** | Enterprise Volume / Cloud PT Contract | `mistral-large-latest`, `mistral-small-latest` | `mistral-5-nano` (Preview) | Custom annual contract (`null` public %) | Annual custom volume commitment (~$5,000+/mo ref); Preview models excluded | https://docs.mistral.ai/getting-started/pricing/ | 2026-12-21 |
| **DeepSeek** | None (Not Offered) | **None** | `deepseek-v4-pro`, `deepseek-flash`, `deepseek-chat` | N/A (`supported: false`) | Uses Peak vs. 50% Off-Peak PAYG windows and disk caching instead of committed contracts | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-21 |
| **Groq** | Enterprise Performance Tier LPU Bundles | `openai/gpt-oss-120b`, `openai/gpt-oss-20b` | `qwen/qwen3.8-27b` (Preview), Enterprise Llama (`unverified`) | Custom bundle quote (`null` public %) | Dedicated input/output LPU bundles (~$3,000+/mo ref); unverified & preview models strictly excluded | https://groq.com/pricing | 2026-12-21 |
