import type { WorkloadItem } from "@/types/workload";

export interface IntakePreset {
  id: string;
  label: string;
  promptText: string;
  extractedWorkloads: Omit<WorkloadItem, "id">[];
}

export const INTAKE_PRESETS: IntakePreset[] = [
  {
    id: "saas-support-suite",
    label: "SaaS Support + Nightly Digests",
    promptText:
      "We run a customer support chatbot using GPT-4o with around 180,000 requests per month. Most prompts share a 1,400-token knowledge base preamble. We also generate 60,000 nightly account summary emails asynchronously using Claude Sonnet.",
    extractedWorkloads: [
      {
        name: "Support Chatbot (Extracted)",
        provider: "openai",
        modelId: "gpt-4o",
        monthlyRequests: 180000,
        avgInputTokens: 2100,
        avgOutputTokens: 350,
        taskType: "customer-support",
        qualityRequirement: "high",
        repeatedPrefixPct: 65,
        batchEligiblePct: 5,
        source: "ai-extracted",
        inferredFields: [
          "avgInputTokens",
          "avgOutputTokens",
          "qualityRequirement",
          "batchEligiblePct",
        ],
        notes: "Simulated extraction from support volume & shared system prompt.",
      },
      {
        name: "Nightly Summary Emails (Extracted)",
        provider: "anthropic",
        modelId: "claude-sonnet-4",
        monthlyRequests: 60000,
        avgInputTokens: 3600,
        avgOutputTokens: 520,
        taskType: "summarization",
        qualityRequirement: "standard",
        repeatedPrefixPct: 30,
        batchEligiblePct: 90,
        source: "ai-extracted",
        inferredFields: [
          "avgInputTokens",
          "avgOutputTokens",
          "qualityRequirement",
          "repeatedPrefixPct",
        ],
        notes: "Identified as asynchronous batch-friendly nightly workflow.",
      },
    ],
  },
  {
    id: "devtools-copilot",
    label: "DevTools Code Review + Docs RAG",
    promptText:
      "Our engineering platform handles 75,000 PR code reviews per month on Claude Sonnet (long repo context) plus 300,000 documentation Q&A queries per month on GPT-4o with a static system prompt.",
    extractedWorkloads: [
      {
        name: "PR Code Review Pipeline (Extracted)",
        provider: "anthropic",
        modelId: "claude-sonnet-4",
        monthlyRequests: 75000,
        avgInputTokens: 5200,
        avgOutputTokens: 850,
        taskType: "code-generation",
        qualityRequirement: "critical",
        repeatedPrefixPct: 40,
        batchEligiblePct: 15,
        source: "ai-extracted",
        inferredFields: [
          "avgInputTokens",
          "avgOutputTokens",
          "repeatedPrefixPct",
          "batchEligiblePct",
        ],
      },
      {
        name: "Documentation RAG Q&A (Extracted)",
        provider: "openai",
        modelId: "gpt-4o",
        monthlyRequests: 300000,
        avgInputTokens: 2800,
        avgOutputTokens: 420,
        taskType: "rag-qa",
        qualityRequirement: "high",
        repeatedPrefixPct: 60,
        batchEligiblePct: 0,
        source: "ai-extracted",
        inferredFields: [
          "avgInputTokens",
          "avgOutputTokens",
          "qualityRequirement",
          "repeatedPrefixPct",
        ],
      },
    ],
  },
];

/**
 * Deterministic client-side mock parser for free-form plain-English descriptions.
 * Explicitly a frontend simulation—no real LLM API call is made.
 */
export function simulatePlainEnglishExtraction(
  rawText: string
): Omit<WorkloadItem, "id">[] {
  const lower = rawText.toLowerCase();

  // Check if user selected or pasted near-matching preset
  const exactPreset = INTAKE_PRESETS.find(
    (p) => p.promptText.trim().toLowerCase() === lower.trim()
  );
  if (exactPreset) {
    return exactPreset.extractedWorkloads;
  }

  // Parse approximate request number if provided (e.g., "40,000", "40k", "120000")
  const volumeMatch = lower.match(/(\d[\d,]*)\s*(k|m)?\s*(requests|calls|queries|req)/i);
  let monthlyRequests = 45000;
  if (volumeMatch) {
    const baseNum = Number(volumeMatch[1].replace(/,/g, ""));
    const unit = volumeMatch[2]?.toLowerCase();
    if (!Number.isNaN(baseNum) && baseNum > 0) {
      monthlyRequests =
        unit === "m" ? baseNum * 1_000_000 : unit === "k" ? baseNum * 1000 : baseNum;
    }
  }

  const provider = lower.includes("claude") || lower.includes("anthropic")
    ? "anthropic"
    : lower.includes("gemini") || lower.includes("google")
      ? "google"
      : lower.includes("mistral")
        ? "mistral"
        : lower.includes("deepseek")
          ? "deepseek"
          : lower.includes("llama") || lower.includes("groq")
            ? "groq"
            : "openai";

  const modelMap = {
    openai: lower.includes("mini") ? "gpt-4o-mini" : "gpt-4o",
    anthropic: lower.includes("haiku") ? "claude-haiku-3-5" : "claude-sonnet-4",
    google: lower.includes("flash") ? "gemini-2-5-flash" : "gemini-2-5-pro",
    mistral: lower.includes("small") ? "mistral-small" : "mistral-large",
    deepseek: "deepseek-chat",
    groq: lower.includes("8b") ? "llama-3-1-8b-groq" : "llama-3-3-70b-groq",
  } as const;

  const taskType = lower.includes("code") || lower.includes("pr")
    ? "code-generation"
    : lower.includes("summar") || lower.includes("digest")
      ? "summarization"
      : lower.includes("extract") || lower.includes("json") || lower.includes("invoice")
        ? "data-extraction"
        : lower.includes("classif") || lower.includes("tag") || lower.includes("intent")
          ? "classification"
          : lower.includes("rag") || lower.includes("doc") || lower.includes("search")
            ? "rag-qa"
            : "customer-support";

  const isBatchy =
    lower.includes("nightly") ||
    lower.includes("batch") ||
    lower.includes("async") ||
    lower.includes("offline") ||
    lower.includes("digest");

  return [
    {
      name:
        taskType === "code-generation"
          ? "Code Assistant Workload (Simulated)"
          : taskType === "summarization"
            ? "Summarization Pipeline (Simulated)"
            : taskType === "data-extraction"
              ? "Structured Extraction Pipeline (Simulated)"
              : taskType === "rag-qa"
                ? "RAG Knowledge Assistant (Simulated)"
                : "Support & Chat Workload (Simulated)",
      provider,
      modelId: modelMap[provider],
      monthlyRequests: Math.min(Math.max(monthlyRequests, 1000), 10_000_000),
      avgInputTokens: taskType === "code-generation" ? 4200 : 1900,
      avgOutputTokens: taskType === "classification" ? 80 : 380,
      taskType,
      qualityRequirement:
        taskType === "code-generation"
          ? "critical"
          : taskType === "classification" || taskType === "summarization"
            ? "standard"
            : "high",
      repeatedPrefixPct: lower.includes("system prompt") || lower.includes("context") ? 65 : 40,
      batchEligiblePct: isBatchy ? 80 : 15,
      source: "ai-extracted",
      inferredFields: [
        "avgInputTokens",
        "avgOutputTokens",
        "qualityRequirement",
        "repeatedPrefixPct",
        "batchEligiblePct",
      ],
      notes: "Extracted via client-side pattern simulation. Review and adjust before relying on estimates.",
    },
  ];
}
