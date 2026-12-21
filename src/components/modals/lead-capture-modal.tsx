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
import { formatCurrency } from "@/lib/format";

export function LeadCaptureModal() {
  const { leadModalOpen, setLeadModalOpen, analysis } = useWorkloads();
  const [status, setStatus] = React.useState<
    "idle" | "loading" | "success" | "error"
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

    await new Promise((r) => setTimeout(r, 650));

    // Demonstrate explicit error handling if user tests with "error@" email
    if (values.email.toLowerCase().startsWith("error@")) {
      setStatus("error");
      setErrorMessage(
        "Simulated submission error triggered for testing. Please use a standard email address."
      );
      return;
    }

    saveLeadCaptureLocal({
      ...values,
      submittedAt: new Date().toISOString(),
    });
    setStatus("success");
    reset();
  };

  return (
    <Dialog open={leadModalOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#CCFBF1] text-[#0F766E]">
              <Mail className="h-4 w-4" />
            </span>
            <Badge variant="default">Frontend Simulation</Badge>
          </div>
          <DialogTitle>Save Your AI Cost Analysis</DialogTitle>
          <DialogDescription>
            Store a local snapshot of your{" "}
            <span className="font-medium text-[#111827] tabular-nums">
              {formatCurrency(analysis.totalMonthlySavings)}/mo
            </span>{" "}
            illustrative savings summary.
          </DialogDescription>
        </DialogHeader>

        {status === "success" ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Analysis Snapshot Saved Locally
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  Your request was recorded in browser{" "}
                  <code className="rounded bg-white px-1 py-0.5 text-[11px]">
                    localStorage
                  </code>
                  . Because this is a frontend-only demo, no real email has been
                  dispatched.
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

            <div className="flex items-start gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-2.5 text-[11px] leading-relaxed text-[#64748B]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
              <span>
                Frontend demo notice: Form submissions stay in local browser
                storage only. Actual email delivery and backend storage are not
                connected.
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
                    Saving locally...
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
