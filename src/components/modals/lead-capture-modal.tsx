"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Lock, Mail, AlertCircle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { Badge } from "@/components/ui/badge";
import { useWorkloads } from "@/context/workload-context";
import { leadCaptureSchema, type LeadCaptureFormValues } from "@/lib/schemas";
import { saveLeadCaptureLocal } from "@/lib/storage";
import { formatCost } from "@/lib/cost-engine";

export function LeadCaptureModal() {
  const { leadModalOpen, setLeadModalOpen, downgradeSummary, cloudStatus } =
    useWorkloads();
  const [status, setStatus] = React.useState<
    "idle" | "loading" | "success" | "local-fallback" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = React.useState<string>("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LeadCaptureFormValues>({
    resolver: zodResolver(leadCaptureSchema),
    defaultValues: {
      email: "",
      companyName: "",
      role: "",
      monthlySpendBand: "$2,000 - $10,000",
      consentAccepted: false,
      marketingConsent: false,
    },
  });

  const handleClose = (open: boolean) => {
    setLeadModalOpen(open);
    if (!open) {
      window.setTimeout(() => {
        setStatus("idle");
        setErrorMessage("");
      }, 200);
    }
  };

  const onSubmit = async (values: LeadCaptureFormValues) => {
    setStatus("loading");
    setErrorMessage("");

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: values.email,
          companyName: values.companyName || null,
          role: values.role || null,
          monthlySpendBand: values.monthlySpendBand || null,
          consentAccepted: true,
          marketingConsent: Boolean(values.marketingConsent),
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        code?: string;
        error?: string;
      };

      if (response.ok && payload.ok) {
        setStatus("success");
        reset();
        return;
      }

      if (response.status === 503 && payload.code === "SUPABASE_NOT_CONFIGURED") {
        // Explicit local fallback when Supabase backend isn't configured
        saveLeadCaptureLocal({
          email: values.email,
          companyName: values.companyName,
          role: values.role,
          monthlySpendBand: values.monthlySpendBand,
          submittedAt: new Date().toISOString(),
        });
        setStatus("local-fallback");
        reset();
        return;
      }

      setStatus("error");
      setErrorMessage(
        payload.error ?? `Unable to submit request (HTTP ${response.status}).`
      );
    } catch {
      setStatus("error");
      setErrorMessage("Network error submitting your request. Please retry.");
    }
  };

  return (
    <Dialog open={leadModalOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
              <Mail className="h-4 w-4" />
            </span>
            <Badge variant={cloudStatus === "connected" ? "success" : "default"}>
              {cloudStatus === "connected"
                ? "Secure Supabase Storage"
                : "Local Fallback Mode"}
            </Badge>
          </div>
          <DialogTitle>Save Your AI Cost Analysis</DialogTitle>
          <DialogDescription>
            Record your contact details and consent alongside your{" "}
            <span className="font-medium text-[#111827] tabular-nums">
              {formatCost(downgradeSummary.totalMonthlySavings)}/mo
            </span>{" "}
            estimated optimization benchmark.
          </DialogDescription>
        </DialogHeader>

        {status === "success" || status === "local-fallback" ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  {status === "success"
                    ? "Saved Securely to Supabase"
                    : "Saved Locally (Database Not Configured)"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {status === "success"
                    ? "Your consent timestamp and request details were persisted securely via POST /api/leads. No unsolicited marketing emails will be sent."
                    : "Supabase environment variables are not configured on the server, so this snapshot was stored in localStorage only."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => handleClose(false)}
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {status === "error" && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <FormField
              id="lead-email"
              label="Work or personal email"
              required
              error={errors.email?.message}
            >
              <Input
                id="lead-email"
                type="email"
                placeholder="alex@company.com"
                autoComplete="email"
                {...register("email")}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                id="lead-company"
                label="Company name"
                badge={<span className="text-[10px] text-[#94A3B8]">Optional</span>}
                error={errors.companyName?.message}
              >
                <Input
                  id="lead-company"
                  placeholder="Acme AI"
                  {...register("companyName")}
                />
              </FormField>

              <FormField
                id="lead-role"
                label="Role"
                badge={<span className="text-[10px] text-[#94A3B8]">Optional</span>}
                error={errors.role?.message}
              >
                <Input
                  id="lead-role"
                  placeholder="VP Engineering / Founder"
                  {...register("role")}
                />
              </FormField>
            </div>

            <FormField
              id="lead-spend-band"
              label="Monthly LLM spend band"
              badge={<span className="text-[10px] text-[#94A3B8]">Optional</span>}
            >
              <Select id="lead-spend-band" {...register("monthlySpendBand")}>
                <option value="Under $500">Under $500 / mo</option>
                <option value="$500 - $2,000">$500 – $2,000 / mo</option>
                <option value="$2,000 - $10,000">$2,000 – $10,000 / mo</option>
                <option value="$10,000 - $50,000">$10,000 – $50,000 / mo</option>
                <option value="$50,000+">$50,000+ / mo</option>
              </Select>
            </FormField>

            <div className="space-y-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#0F766E] focus:ring-[#0F766E]"
                  {...register("consentAccepted")}
                />
                <span className="text-[#111827] leading-relaxed">
                  I consent to storing my email and workload spend band for this
                  saved cost analysis.{" "}
                  <span className="text-[#DC2626]">*</span>
                </span>
              </label>
              {errors.consentAccepted && (
                <p role="alert" className="text-[11px] font-medium text-[#DC2626]">
                  {errors.consentAccepted.message}
                </p>
              )}

              <label className="flex items-start gap-2 cursor-pointer text-[#64748B]">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#0F766E] focus:ring-[#0F766E]"
                  {...register("marketingConsent")}
                />
                <span className="leading-relaxed">
                  Optional: notify me of major pricing catalog updates.
                </span>
              </label>
            </div>

            <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#64748B]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
              <span>
                Privacy promise: We never send unsolicited marketing emails or
                expose your email on public report links.
              </span>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={status === "loading"}>
                {status === "loading" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Analysis Snapshot"
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
