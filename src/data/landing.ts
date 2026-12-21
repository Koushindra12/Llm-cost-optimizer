export const DEMO_BRANDS = [
  { name: "Northstar Ops", category: "Demo SaaS" },
  { name: "CinderStack", category: "Demo DevTools" },
  { name: "Kestrel Health", category: "Demo AI" },
  { name: "VerveLedger", category: "Demo Fintech" },
  { name: "LatticeFlow", category: "Demo Cloud" },
] as const;

export const HIDDEN_COST_PROBLEMS = [
  {
    title: "Frontier models on routine traffic",
    metric: "60–80% over-provisioned",
    description:
      "Teams default every endpoint to flagship reasoning models even when classification, triage, and extraction perform reliably on fast-tier models.",
  },
  {
    title: "Uncached system & RAG prefixes",
    metric: "40–70% repeated input tokens",
    description:
      "Re-sending identical policy prompts, tool schemas, and few-shot examples on every request inflates input token spend unnecessarily.",
  },
  {
    title: "Synchronous billing for async jobs",
    metric: "Up to 50% batch discount missed",
    description:
      "Nightly digests, bulk enrichment, and evaluation runs often hit real-time endpoints instead of asynchronous batch queues.",
  },
] as const;

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Describe or configure your workloads",
    description:
      "Enter provider, model, token averages, and request volume manually—or paste a plain-English summary to auto-populate editable fields.",
  },
  {
    step: "02",
    title: "Model routing & token economics analysis",
    description:
      "Our frontend estimator evaluates model tier fit, prompt prefix repetition, batch eligibility, and tiered request routing across 6 providers.",
  },
  {
    step: "03",
    title: "Inspect trade-offs & share the report",
    description:
      "Compare top 3 model alternatives side-by-side, inspect quality trade-offs per optimization lever, and export a clean PII-free summary link.",
  },
] as const;

export const LANDING_FAQS = [
  {
    question: "Are the pricing figures and savings calculations real-time provider quotes?",
    answer:
      "No. This application is a frontend-only product demonstration using illustrative mock pricing and simulated heuristics. Always validate current provider pricing and run quality evaluations on your own prompts before switching production traffic.",
  },
  {
    question: "Does LLM Cost Optimizer connect to my OpenAI or Anthropic API keys?",
    answer:
      "No API keys, backend databases, or external model endpoints are connected. Your workload configurations stay strictly inside your browser's localStorage and can be reset to demo defaults at any time.",
  },
  {
    question: "What optimization levers are modeled in the analysis?",
    answer:
      "The estimator models four common FinOps levers: right-sized model selection (downgrade where quality tier allows), prompt prefix caching, asynchronous batch processing, and smart tiered routing for mixed-complexity traffic.",
  },
  {
    question: "Can I share an analysis without exposing company or personal info?",
    answer:
      "Yes. The shareable report route (/report/demo-123) strips all personal contact fields and presents only aggregated spend, workload shapes, optimization levers, and model comparison tables.",
  },
] as const;
