"use client";

import * as React from "react";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  HelpCircle,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  MODEL_CATEGORY_LABELS,
  VERIFIED_PROVIDERS,
  VERIFIED_PROVIDER_LIST,
  getCatalogModelsByProvider,
} from "@/data/pricing/catalog";
import { TASK_TYPE_LABELS, QUALITY_REQUIREMENT_LABELS } from "@/data/models";
import {
  MAX_WORKLOAD_DESCRIPTION_LENGTH,
  MIN_WORKLOAD_DESCRIPTION_LENGTH,
} from "@/lib/gemini-analyzer/schemas";
import type {
  AnalyzeWorkloadResult,
  ExtractedFieldKey,
  ExtractedWorkloadDraft,
  FieldProvenance,
} from "@/lib/gemini-analyzer/types";
import { workloadSchema, type WorkloadFormValues } from "@/lib/schemas";
import { useWorkloads } from "@/context/workload-context";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { LoadingState } from "@/components/ui/loading-state";
import { formatCompactNumber } from "@/lib/format";
import type { ProviderId } from "@/types/workload";

const SAMPLE_PROMPTS = [
  {
    label: "Support Chatbot (Explicit Metrics)",
    text: "We run a customer support chatbot using OpenAI GPT-6.2 Sol with around 120,000 requests per month, averaging 2,200 input tokens and 380 output tokens. Roughly 65% of each prompt is a static policy prefix, and only 10% can run asynchronously.",
  },
  {
    label: "Partial Info (Triggers Clarification)",
    text: "We are building an internal PR code review assistant using Anthropic Claude Opus 5.5 for critical engineering checks.",
  },
] as const;

function ProvenanceBadge({ status }: { status: FieldProvenance }) {
  if (status === "explicit") {
    return <Badge variant="success">Explicit</Badge>;
  }
  if (status === "inferred") {
    return <Badge variant="warning">Inferred</Badge>;
  }
  return <Badge variant="danger">Missing — Required</Badge>;
}

const EMPTY_MANUAL_PROVENANCE: Record<ExtractedFieldKey, FieldProvenance> = {
  name: "explicit",
  taskType: "explicit",
  provider: "explicit",
  modelId: "explicit",
  monthlyRequests: "missing",
  avgInputTokens: "missing",
  avgOutputTokens: "missing",
  qualityRequirement: "explicit",
  repeatedPrefixPct: "missing",
  batchEligiblePct: "missing",
};

export function PlainEnglishAnalyzer() {
  const { workloads, addWorkload, duplicateWorkload, deleteWorkload } =
    useWorkloads();
  const { toast } = useToast();

  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<
    "idle" | "loading" | "error" | "review"
  >("idle");
  const [apiError, setApiError] = React.useState<{
    message: string;
    code?: string;
    retryable: boolean;
  } | null>(null);
  const [draftMeta, setDraftMeta] = React.useState<{
    mode: "gemini" | "manual";
    modelUsed?: string;
    summary: string;
    clarificationQuestions: string[];
    provenance: Record<ExtractedFieldKey, FieldProvenance>;
  } | null>(null);

  const form = useForm<WorkloadFormValues>({
    resolver: zodResolver(workloadSchema) as Resolver<WorkloadFormValues>,
    defaultValues: {
      name: "",
      provider: "openai",
      modelId: "gpt-6.2-sol",
      monthlyRequests: undefined as unknown as number,
      avgInputTokens: undefined as unknown as number,
      avgOutputTokens: undefined as unknown as number,
      taskType: "customer-support",
      qualityRequirement: "high",
      repeatedPrefixPct: undefined as unknown as number,
      batchEligiblePct: undefined as unknown as number,
      notes: "",
    },
  });

  const [selectedProvider, setSelectedProvider] =
    React.useState<ProviderId>("openai");
  const providerModels = React.useMemo(
    () => getCatalogModelsByProvider(selectedProvider),
    [selectedProvider]
  );

  const handleProviderChange = (nextProvider: ProviderId) => {
    setSelectedProvider(nextProvider);
    form.setValue("provider", nextProvider, { shouldValidate: true });
    const models = getCatalogModelsByProvider(nextProvider, {
      verifiedOnly: true,
    });
    const fallback = getCatalogModelsByProvider(nextProvider);
    const nextModelId = models[0]?.modelId ?? fallback[0]?.modelId ?? "";
    form.setValue("modelId", nextModelId, { shouldValidate: true });
  };

  const populateReviewFromDraft = (
    draft: ExtractedWorkloadDraft,
    modelUsed: string
  ) => {
    const provider: ProviderId = draft.provider ?? "openai";
    setSelectedProvider(provider);
    const validProviderModels = getCatalogModelsByProvider(provider);
    const resolvedModelId =
      draft.modelId && validProviderModels.some((m) => m.modelId === draft.modelId)
        ? draft.modelId
        : validProviderModels[0]?.modelId ?? "";

    form.reset({
      name: draft.name,
      provider,
      modelId: resolvedModelId,
      monthlyRequests:
        draft.monthlyRequests !== null
          ? draft.monthlyRequests
          : ("" as unknown as number),
      avgInputTokens:
        draft.avgInputTokens !== null
          ? draft.avgInputTokens
          : ("" as unknown as number),
      avgOutputTokens:
        draft.avgOutputTokens !== null
          ? draft.avgOutputTokens
          : ("" as unknown as number),
      taskType: draft.taskType ?? "customer-support",
      qualityRequirement: draft.qualityRequirement ?? "high",
      repeatedPrefixPct:
        draft.repeatedPrefixPct !== null
          ? draft.repeatedPrefixPct
          : ("" as unknown as number),
      batchEligiblePct:
        draft.batchEligiblePct !== null
          ? draft.batchEligiblePct
          : ("" as unknown as number),
      notes: draft.extractionSummary,
    });

    setDraftMeta({
      mode: "gemini",
      modelUsed,
      summary: draft.extractionSummary,
      clarificationQuestions: draft.clarificationQuestions,
      provenance: draft.fieldProvenance,
    });
    setStatus("review");
  };

  const handleOpenManualFallback = () => {
    setApiError(null);
    setSelectedProvider("openai");
    form.reset({
      name: "",
      provider: "openai",
      modelId: "gpt-6.2-sol",
      monthlyRequests: "" as unknown as number,
      avgInputTokens: "" as unknown as number,
      avgOutputTokens: "" as unknown as number,
      taskType: "customer-support",
      qualityRequirement: "high",
      repeatedPrefixPct: 0,
      batchEligiblePct: 0,
      notes: "",
    });
    setDraftMeta({
      mode: "manual",
      summary:
        "Manual workload configuration fallback. Enter your verified workload metrics below and approve to include in cost calculations.",
      clarificationQuestions: [],
      provenance: EMPTY_MANUAL_PROVENANCE,
    });
    setStatus("review");
  };

  const handleAnalyze = async () => {
    const trimmed = description.trim();
    if (trimmed.length < MIN_WORKLOAD_DESCRIPTION_LENGTH) {
      setApiError({
        message: `Please enter at least ${MIN_WORKLOAD_DESCRIPTION_LENGTH} characters describing your AI workload.`,
        code: "INVALID_REQUEST",
        retryable: false,
      });
      setStatus("error");
      return;
    }

    setStatus("loading");
    setApiError(null);

    try {
      const response = await fetch("/api/analyze-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: trimmed }),
      });

      const payload = (await response.json()) as AnalyzeWorkloadResult;

      if (!response.ok || !payload.ok) {
        setApiError({
          message:
            !payload.ok
              ? payload.error
              : `Analysis failed with HTTP ${response.status}.`,
          code: !payload.ok ? payload.code : "UPSTREAM_API_ERROR",
          retryable: !payload.ok ? payload.retryable : true,
        });
        setStatus("error");
        return;
      }

      populateReviewFromDraft(payload.data, payload.modelUsed);
    } catch {
      setApiError({
        message:
          "Network error reaching /api/analyze-workload. Retry or switch to manual entry.",
        code: "UPSTREAM_API_ERROR",
        retryable: true,
      });
      setStatus("error");
    }
  };

  const handleApproveSubmit = (values: WorkloadFormValues) => {
    if (!draftMeta) return;

    const inferredFields = (
      Object.entries(draftMeta.provenance) as Array<
        [ExtractedFieldKey, FieldProvenance]
      >
    )
      .filter(([, prov]) => prov === "inferred")
      .map(([key]) => key);

    addWorkload({
      name: values.name,
      provider: values.provider,
      modelId: values.modelId,
      monthlyRequests: values.monthlyRequests,
      avgInputTokens: values.avgInputTokens,
      avgOutputTokens: values.avgOutputTokens,
      taskType: values.taskType,
      qualityRequirement: values.qualityRequirement,
      repeatedPrefixPct: values.repeatedPrefixPct,
      batchEligiblePct: values.batchEligiblePct,
      source: draftMeta.mode === "gemini" ? "ai-extracted" : "manual",
      inferredFields,
      notes: values.notes,
    });

    toast({
      title: "Workload approved and saved",
      description: `"${values.name}" is now included in your cost and optimization analysis.`,
      variant: "success",
    });

    setDraftMeta(null);
    setStatus("idle");
    if (draftMeta.mode === "gemini") {
      setDescription("");
    }
  };

  const charsUsed = description.length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Plain-English AI Workload Analyzer</CardTitle>
              <CardDescription>
                Describe how your team uses AI in plain English. Server-side Gemini
                extracts structured fields without inventing missing numbers, and
                you must review and approve values before cost calculations run.
              </CardDescription>
            </div>
            <Badge variant="accent">
              <Sparkles className="h-3 w-3" />
              Server-Side Gemini API
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#64748B]">
              Try sample:
            </span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setDescription(sample.text);
                  setApiError(null);
                }}
                className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#111827] transition-colors hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <FormField
            id="ai-workload-description"
            label="Workload description"
            badge={
              <span className="text-[11px] tabular-nums text-[#64748B]">
                {charsUsed.toLocaleString()} /{" "}
                {MAX_WORKLOAD_DESCRIPTION_LENGTH.toLocaleString()}
              </span>
            }
          >
            <Textarea
              id="ai-workload-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_WORKLOAD_DESCRIPTION_LENGTH}
              placeholder="Describe how your team uses AI. Example: We run a customer support chatbot using GPT-6.2 Sol with around 40,000 requests per month, averaging 2,000 input tokens and 500 output tokens..."
              className="min-h-[130px]"
            />
          </FormField>

          <div className="flex items-start gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#64748B]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            <span>
              Security & privacy: API keys stay strictly on the server, input is
              isolated as untrusted data, and you should omit personal data,
              credentials, or proprietary secrets.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenManualFallback}
            >
              <PenLine className="h-3.5 w-3.5" />
              Use Manual Entry Fallback
            </Button>

            <Button
              type="button"
              onClick={handleAnalyze}
              disabled={status === "loading"}
            >
              <Sparkles className="h-4 w-4" />
              {status === "loading" ? "Analyzing..." : "Analyze Workload"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {status === "loading" && (
        <LoadingState
          label="Extracting structured workload parameters via Gemini API..."
          rows={4}
        />
      )}

      {status === "error" && apiError && (
        <Card className="border-[#FECACA] bg-[#FEF2F2]/40">
          <CardContent className="pt-5 space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#111827]">
                  Unable to complete AI extraction
                  {apiError.code ? ` (${apiError.code})` : ""}
                </p>
                <p className="text-xs leading-relaxed text-[#64748B]">
                  {apiError.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {apiError.retryable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAnalyze}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Analysis
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={handleOpenManualFallback}
              >
                <PenLine className="h-3.5 w-3.5" />
                Continue with Manual Fallback
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {status === "review" && draftMeta && (
        <Card className="border-[#99F6E4]">
          <CardHeader className="border-b border-[#E5E7EB] pb-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>
                  {draftMeta.mode === "gemini"
                    ? "Review & Approve Extracted Workload"
                    : "Manual Workload Entry"}
                </CardTitle>
                <CardDescription className="mt-1">
                  {draftMeta.summary}
                </CardDescription>
              </div>
              {draftMeta.mode === "gemini" ? (
                <Badge variant="accent">
                  Extracted via {draftMeta.modelUsed} · Approval Required
                </Badge>
              ) : (
                <Badge variant="default">Manual Fallback</Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {draftMeta.clarificationQuestions.length > 0 && (
              <div
                role="status"
                className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                  <HelpCircle className="h-4 w-4 text-[#D97706]" />
                  Clarification Needed — Essential Values Were Not Stated
                </div>
                <p className="text-xs text-[#64748B]">
                  Missing numeric fields were left blank (never invented). Please
                  fill in the missing values below before approving:
                </p>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[#111827]">
                  {draftMeta.clarificationQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}

            <form
              onSubmit={form.handleSubmit(handleApproveSubmit)}
              className="space-y-4"
              noValidate
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  id="review-name"
                  label="Workload Name"
                  required
                  badge={<ProvenanceBadge status={draftMeta.provenance.name} />}
                  error={form.formState.errors.name?.message}
                >
                  <Input
                    id="review-name"
                    placeholder="e.g., Customer Support Chatbot"
                    {...form.register("name")}
                  />
                </FormField>

                <FormField
                  id="review-taskType"
                  label="Task Type"
                  required
                  badge={
                    <ProvenanceBadge status={draftMeta.provenance.taskType} />
                  }
                  error={form.formState.errors.taskType?.message}
                >
                  <Select id="review-taskType" {...form.register("taskType")}>
                    {Object.entries(TASK_TYPE_LABELS).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  id="review-provider"
                  label="Provider"
                  required
                  badge={
                    <ProvenanceBadge status={draftMeta.provenance.provider} />
                  }
                  error={form.formState.errors.provider?.message}
                >
                  <Select
                    id="review-provider"
                    value={selectedProvider}
                    onChange={(e) =>
                      handleProviderChange(e.target.value as ProviderId)
                    }
                  >
                    {VERIFIED_PROVIDER_LIST.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  id="review-modelId"
                  label="Model"
                  required
                  badge={
                    <ProvenanceBadge status={draftMeta.provenance.modelId} />
                  }
                  error={form.formState.errors.modelId?.message}
                >
                  <Select id="review-modelId" {...form.register("modelId")}>
                    {providerModels.map((m) => (
                      <option key={m.modelId} value={m.modelId}>
                        {m.displayName} ({MODEL_CATEGORY_LABELS[m.category]})
                        {m.pricingStatus !== "verified"
                          ? ` — ${m.pricingStatus}`
                          : ""}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  id="review-monthlyRequests"
                  label="Monthly Requests"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.monthlyRequests}
                    />
                  }
                  error={form.formState.errors.monthlyRequests?.message}
                >
                  <Input
                    id="review-monthlyRequests"
                    type="number"
                    min={100}
                    placeholder="Required — e.g., 40000"
                    {...form.register("monthlyRequests")}
                  />
                </FormField>

                <FormField
                  id="review-qualityRequirement"
                  label="Quality Requirement"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.qualityRequirement}
                    />
                  }
                  error={form.formState.errors.qualityRequirement?.message}
                >
                  <Select
                    id="review-qualityRequirement"
                    {...form.register("qualityRequirement")}
                  >
                    {Object.entries(QUALITY_REQUIREMENT_LABELS).map(
                      ([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label} — {meta.description}
                        </option>
                      )
                    )}
                  </Select>
                </FormField>

                <FormField
                  id="review-avgInputTokens"
                  label="Average Input Tokens / Request"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.avgInputTokens}
                    />
                  }
                  error={form.formState.errors.avgInputTokens?.message}
                >
                  <Input
                    id="review-avgInputTokens"
                    type="number"
                    min={10}
                    placeholder="Required — e.g., 2000"
                    {...form.register("avgInputTokens")}
                  />
                </FormField>

                <FormField
                  id="review-avgOutputTokens"
                  label="Average Output Tokens / Request"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.avgOutputTokens}
                    />
                  }
                  error={form.formState.errors.avgOutputTokens?.message}
                >
                  <Input
                    id="review-avgOutputTokens"
                    type="number"
                    min={1}
                    placeholder="Required — e.g., 500"
                    {...form.register("avgOutputTokens")}
                  />
                </FormField>

                <FormField
                  id="review-repeatedPrefixPct"
                  label="Repeated Input Prefix (%)"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.repeatedPrefixPct}
                    />
                  }
                  error={form.formState.errors.repeatedPrefixPct?.message}
                >
                  <Input
                    id="review-repeatedPrefixPct"
                    type="number"
                    min={0}
                    max={100}
                    placeholder="0 - 100 (e.g., 60)"
                    {...form.register("repeatedPrefixPct")}
                  />
                </FormField>

                <FormField
                  id="review-batchEligiblePct"
                  label="Batch-Eligible Requests (%)"
                  required
                  badge={
                    <ProvenanceBadge
                      status={draftMeta.provenance.batchEligiblePct}
                    />
                  }
                  error={form.formState.errors.batchEligiblePct?.message}
                >
                  <Input
                    id="review-batchEligiblePct"
                    type="number"
                    min={0}
                    max={100}
                    placeholder="0 - 100 (e.g., 25)"
                    {...form.register("batchEligiblePct")}
                  />
                </FormField>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDraftMeta(null);
                    setStatus("idle");
                  }}
                >
                  Discard Draft
                </Button>
                <Button type="submit" variant="primary">
                  <CheckCircle2 className="h-4 w-4" />
                  Approve & Add to Cost Analysis
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Active Workloads ({workloads.length})</CardTitle>
              <CardDescription>
                Approved and demo workloads stored locally in your browser.
              </CardDescription>
            </div>
            <Button size="sm" asChild>
              <Link href="/dashboard">
                View Cost & Optimization Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-[#E5E7EB]">
            {workloads.map((w) => (
              <div
                key={w.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#111827]">
                      {w.name}
                    </span>
                    <Badge variant="default">
                      {VERIFIED_PROVIDERS[w.provider].shortName} · {w.modelId}
                    </Badge>
                    {w.source === "ai-extracted" && (
                      <Badge variant="accent">Gemini Extracted</Badge>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {formatCompactNumber(w.monthlyRequests)} req/mo ·{" "}
                    {w.avgInputTokens.toLocaleString()} in /{" "}
                    {w.avgOutputTokens.toLocaleString()} out ·{" "}
                    {w.qualityRequirement} quality · {w.repeatedPrefixPct}% cached ·{" "}
                    {w.batchEligiblePct}% batch
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => duplicateWorkload(w.id)}
                    aria-label={`Duplicate ${w.name}`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate
                  </Button>
                  <Button
                    type="button"
                    variant="dangerOutline"
                    size="sm"
                    onClick={() => deleteWorkload(w.id)}
                    aria-label={`Delete ${w.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
