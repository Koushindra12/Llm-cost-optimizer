import type { ProviderMeta } from "../../types/pricing";
import type { ProviderId } from "../../types/workload";

export const VERIFIED_PROVIDERS: Record<ProviderId, ProviderMeta> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    badgeColor: "#111827",
    officialPricingUrl: "https://openai.com/api/pricing/",
    officialModelsUrl: "https://platform.openai.com/docs/models",
    notes:
      "Short-context pricing applies up to 272K input tokens; >272K doubles input/cache and applies 1.5x output. Batch API offers a 50% discount.",
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    shortName: "Anthropic",
    badgeColor: "#B45309",
    officialPricingUrl: "https://www.anthropic.com/pricing",
    officialModelsUrl: "https://platform.claude.com/docs/en/about-claude/models/overview",
    notes:
      "Prompt caching uses 1.25x (5m) or 2.0x (1h) write multipliers and discounted cache reads. Message Batches API offers a stackable 50% discount.",
  },
  google: {
    id: "google",
    name: "Google Gemini",
    shortName: "Gemini",
    badgeColor: "#0F766E",
    officialPricingUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    officialModelsUrl: "https://ai.google.dev/gemini-api/docs/models",
    notes:
      "Paid tier unlocks Context Caching (read discounts up to 95% / 0.05x plus hourly storage) and Batch API (50% off interactive rates).",
  },
  mistral: {
    id: "mistral",
    name: "Mistral",
    shortName: "Mistral",
    badgeColor: "#C2410C",
    officialPricingUrl: "https://docs.mistral.ai/getting-started/pricing/",
    officialModelsUrl: "https://docs.mistral.ai/getting-started/models/",
    notes:
      "Not all Mistral models support prompt caching (e.g., Mistral Small 4 does not). Batch API applies 50% off; regional EU endpoints add ~10%.",
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    badgeColor: "#1D4ED8",
    officialPricingUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    officialModelsUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    notes:
      "Uses Peak vs. Off-Peak (50% off) time-window pricing and automatic Cache Hit / Cache Miss billing instead of a separate Batch API.",
  },
  groq: {
    id: "groq",
    name: "Groq (Hosted Open-Weight)",
    shortName: "Groq",
    badgeColor: "#7C3AED",
    officialPricingUrl: "https://groq.com/pricing",
    officialModelsUrl: "https://console.groq.com/docs/models",
    notes:
      "OpenAI GPT-OSS and Qwen preview models publish public per-token rates; Meta Llama 3.1/3.3 variants have moved to Enterprise / Contact Sales.",
  },
};

export const VERIFIED_PROVIDER_LIST: ProviderMeta[] =
  Object.values(VERIFIED_PROVIDERS);
