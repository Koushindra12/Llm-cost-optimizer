import type { ModelSpec } from "@/types/pricing";
import type { ProviderId, QualityRequirement, TaskType } from "@/types/workload";
import {
  VERIFIED_MODEL_CATALOG,
  VERIFIED_PROVIDERS,
  VERIFIED_PROVIDER_LIST,
} from "@/data/pricing/catalog";

export const PROVIDERS = VERIFIED_PROVIDERS;
export const PROVIDER_LIST = VERIFIED_PROVIDER_LIST;

export const TASK_TYPE_LABELS: Record<
  TaskType,
  { label: string; description: string }
> = {
  "customer-support": {
    label: "Customer Support & Chat",
    description: "Conversational Q&A, ticket triage, and helpdesk drafting.",
  },
  "code-generation": {
    label: "Code Generation & Review",
    description: "Autocomplete, PR summaries, refactoring, and test authoring.",
  },
  summarization: {
    label: "Summarization & Digests",
    description: "Condensing transcripts, documents, or daily activity feeds.",
  },
  classification: {
    label: "Classification & Routing",
    description: "Intent detection, tagging, moderation, and sentiment labels.",
  },
  "rag-qa": {
    label: "RAG Knowledge Q&A",
    description: "Grounded answers synthesized from retrieved context chunks.",
  },
  "data-extraction": {
    label: "Structured Extraction",
    description: "Parsing invoices, emails, or logs into validated JSON schemas.",
  },
  "agent-reasoning": {
    label: "Multi-step Agent Reasoning",
    description: "Complex planning, tool orchestration, and deep synthesis.",
  },
};

export const QUALITY_REQUIREMENT_LABELS: Record<
  QualityRequirement,
  { label: string; description: string }
> = {
  standard: {
    label: "Standard",
    description: "Routine tasks where speed and unit economics matter most.",
  },
  high: {
    label: "High",
    description: "Customer-facing output requiring strong instruction following.",
  },
  critical: {
    label: "Critical",
    description: "High-stakes reasoning, complex code, or strict accuracy needs.",
  },
};

/**
 * ILLUSTRATIVE MOCK PRICING CATALOG
 * Figures below are representative demonstration rates (USD per 1M tokens)
 * for frontend modeling only and do not represent live provider billing quotes.
 */
export const MOCK_MODELS: ModelSpec[] = [
  // OpenAI
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    inputPricePer1M: 2.5,
    outputPricePer1M: 10.0,
    qualityScore: 95,
    qualityTier: "Frontier",
    supportsCaching: true,
    cacheDiscountRatio: 0.5,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["agent-reasoning", "code-generation", "rag-qa"],
    maxRecommendedRequirement: "critical",
    contextWindowLabel: "128K",
    latencyTier: "Moderate",
    tradeOffSummary: "High frontier capability; expensive for high-volume routine tasks.",
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o mini",
    provider: "openai",
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    qualityScore: 84,
    qualityTier: "Fast & Economical",
    supportsCaching: true,
    cacheDiscountRatio: 0.5,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["customer-support", "classification", "data-extraction", "summarization"],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "128K",
    latencyTier: "Low",
    tradeOffSummary: "~90% cheaper than frontier tier; slight drop on deep multi-hop logic.",
  },

  // Anthropic
  {
    id: "claude-sonnet-4",
    name: "Claude Sonnet",
    provider: "anthropic",
    inputPricePer1M: 3.0,
    outputPricePer1M: 15.0,
    qualityScore: 96,
    qualityTier: "Frontier",
    supportsCaching: true,
    cacheDiscountRatio: 0.75,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["code-generation", "agent-reasoning", "rag-qa"],
    maxRecommendedRequirement: "critical",
    contextWindowLabel: "200K",
    latencyTier: "Moderate",
    tradeOffSummary: "Top-tier coding & nuance; high output token cost without routing.",
  },
  {
    id: "claude-haiku-3-5",
    name: "Claude Haiku",
    provider: "anthropic",
    inputPricePer1M: 0.8,
    outputPricePer1M: 4.0,
    qualityScore: 86,
    qualityTier: "Balanced",
    supportsCaching: true,
    cacheDiscountRatio: 0.75,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["customer-support", "rag-qa", "summarization", "data-extraction"],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "200K",
    latencyTier: "Low",
    tradeOffSummary: "Strong prompt-cache economics and fast responses for structured tasks.",
  },

  // Google Gemini
  {
    id: "gemini-2-5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    inputPricePer1M: 1.25,
    outputPricePer1M: 10.0,
    qualityScore: 95,
    qualityTier: "Frontier",
    supportsCaching: true,
    cacheDiscountRatio: 0.75,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["agent-reasoning", "code-generation", "rag-qa"],
    maxRecommendedRequirement: "critical",
    contextWindowLabel: "1M",
    latencyTier: "Moderate",
    tradeOffSummary: "Strong long-context reasoning; Flash handles simpler tiers much cheaper.",
  },
  {
    id: "gemini-2-5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    qualityScore: 87,
    qualityTier: "Fast & Economical",
    supportsCaching: true,
    cacheDiscountRatio: 0.75,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: [
      "customer-support",
      "summarization",
      "rag-qa",
      "data-extraction",
      "classification",
    ],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "1M",
    latencyTier: "Ultra-Low",
    tradeOffSummary: "Excellent price-to-quality ratio with large context and caching.",
  },

  // Mistral
  {
    id: "mistral-large",
    name: "Mistral Large",
    provider: "mistral",
    inputPricePer1M: 2.0,
    outputPricePer1M: 6.0,
    qualityScore: 90,
    qualityTier: "Balanced",
    supportsCaching: false,
    cacheDiscountRatio: 0,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["code-generation", "rag-qa", "agent-reasoning"],
    maxRecommendedRequirement: "critical",
    contextWindowLabel: "128K",
    latencyTier: "Moderate",
    tradeOffSummary: "Solid multilingual & EU compliance option; lacks native prompt caching.",
  },
  {
    id: "mistral-small",
    name: "Mistral Small",
    provider: "mistral",
    inputPricePer1M: 0.2,
    outputPricePer1M: 0.6,
    qualityScore: 81,
    qualityTier: "Fast & Economical",
    supportsCaching: false,
    cacheDiscountRatio: 0,
    supportsBatch: true,
    batchDiscountRatio: 0.5,
    strengths: ["classification", "summarization", "data-extraction"],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "32K",
    latencyTier: "Low",
    tradeOffSummary: "Compact cost profile for classification and extraction pipelines.",
  },

  // DeepSeek
  {
    id: "deepseek-chat",
    name: "DeepSeek V3",
    provider: "deepseek",
    inputPricePer1M: 0.27,
    outputPricePer1M: 1.1,
    qualityScore: 89,
    qualityTier: "Balanced",
    supportsCaching: true,
    cacheDiscountRatio: 0.75,
    supportsBatch: false,
    batchDiscountRatio: 0,
    strengths: ["code-generation", "data-extraction", "rag-qa", "summarization"],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "64K",
    latencyTier: "Moderate",
    tradeOffSummary: "Strong coding/reasoning economics; verify data residency requirements.",
  },

  // Groq / Llama
  {
    id: "llama-3-3-70b-groq",
    name: "Llama 3.3 70B (Groq)",
    provider: "groq",
    inputPricePer1M: 0.59,
    outputPricePer1M: 0.79,
    qualityScore: 85,
    qualityTier: "Balanced",
    supportsCaching: false,
    cacheDiscountRatio: 0,
    supportsBatch: false,
    batchDiscountRatio: 0,
    strengths: ["customer-support", "classification", "summarization"],
    maxRecommendedRequirement: "high",
    contextWindowLabel: "128K",
    latencyTier: "Ultra-Low",
    tradeOffSummary: "Ultra-fast inference speed; no built-in batch or cache discounts.",
  },
  {
    id: "llama-3-1-8b-groq",
    name: "Llama 3.1 8B (Groq)",
    provider: "groq",
    inputPricePer1M: 0.05,
    outputPricePer1M: 0.08,
    qualityScore: 74,
    qualityTier: "Fast & Economical",
    supportsCaching: false,
    cacheDiscountRatio: 0,
    supportsBatch: false,
    batchDiscountRatio: 0,
    strengths: ["classification", "summarization", "data-extraction"],
    maxRecommendedRequirement: "standard",
    contextWindowLabel: "128K",
    latencyTier: "Ultra-Low",
    tradeOffSummary: "Lowest token cost for narrow classification; unsuitable for complex synthesis.",
  },
];

export function getModelById(modelId: string): ModelSpec {
  const verified = VERIFIED_MODEL_CATALOG.find((m) => m.modelId === modelId);
  if (
    verified &&
    verified.inputPricePer1M !== null &&
    verified.outputPricePer1M !== null
  ) {
    return {
      id: verified.modelId,
      name: verified.displayName,
      provider: verified.providerId,
      inputPricePer1M: verified.inputPricePer1M,
      outputPricePer1M: verified.outputPricePer1M,
      qualityScore:
        verified.estimatedQualityTier === "Frontier"
          ? 95
          : verified.estimatedQualityTier === "Balanced"
            ? 88
            : 82,
      qualityTier: verified.estimatedQualityTier,
      supportsCaching: verified.promptCaching.supported,
      cacheDiscountRatio:
        verified.promptCaching.supported &&
        verified.promptCaching.cacheReadMultiplier !== undefined
          ? 1 - verified.promptCaching.cacheReadMultiplier
          : 0,
      supportsBatch: verified.batchPricing.supported,
      batchDiscountRatio:
        verified.batchPricing.supported &&
        verified.batchPricing.discountPercentage !== null
          ? verified.batchPricing.discountPercentage / 100
          : 0,
      strengths: ["customer-support", "rag-qa", "code-generation", "summarization"],
      maxRecommendedRequirement:
        verified.category === "flagship"
          ? "critical"
          : verified.category === "mid-tier"
            ? "high"
            : "standard",
      contextWindowLabel: verified.contextWindowTokens
        ? `${Math.round(verified.contextWindowTokens / 1000)}K`
        : "128K",
      latencyTier: verified.category === "smallest" ? "Ultra-Low" : "Moderate",
      tradeOffSummary: verified.contextPricingNote ?? "Verified catalog rate.",
    };
  }
  return MOCK_MODELS.find((m) => m.id === modelId) ?? MOCK_MODELS[0];
}

export function getModelsByProvider(provider: ProviderId): ModelSpec[] {
  return MOCK_MODELS.filter((m) => m.provider === provider);
}
