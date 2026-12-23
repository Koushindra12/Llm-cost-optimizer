"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  Loader2,
  Lock,
  Mail,
  Share2,
  ShieldOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import { formatCost } from "@/lib/cost-engine";
import { formatCompactNumber, formatPercent } from "@/lib/format";

export interface PublicReportViewModel {
  reportId: string;
  shareSlug: string;
  title: string;
  isDemo: boolean;
  isOwner: boolean;
  isPublic: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  pricingCatalogVersion: string;
  pricingVerifiedDate: string;
  workloadCount: number;
  currentMonthlyCost: number;
  optimizedMonthlyCost: number;
  bestSingleLeverLabel: string;
  monthlySavings: number;
  annualSavings: number;
  savingsPercentage: number;
  levers: Array<{
    method: string;
    label: string;
    monthlySavings: number;
  }>;
  workloads: Array<{
    name: string;
    providerLabel: string;
    modelName: string;
    monthlyRequests: number;
    avgInputTokens: number;
    avgOutputTokens: number;
    monthlyCost: number;
  }>;
  recommendations: Array<{
    id: string;
    workloadName: string;
    method: string;
    rationale: string;
    estimatedMonthlySavings: number;
  }>;
  shareUrl: string;
}

export function ShareReportView({
  initialReport,
}: {
  initialReport: PublicReportViewModel;
}) {
  const { toast } = useToast();
  const [report, setReport] = React.useState(initialReport);
  const [copied, setCopied] = React.useState(false);

  // Email delivery state
  const [recipientEmail, setRecipientEmail] = React.useState("");
  const [emailStatus, setEmailStatus] = React.useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [emailFeedback, setEmailFeedback] = React.useState("");
  const [emailMessageId, setEmailMessageId] = React.useState<string | null>(
    null
  );
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `email-${crypto.randomUUID()}`
      : `email-${Date.now()}`
  );

  // Sharing controls state
  const [updatingShare, setUpdatingShare] = React.useState(false);
  const [expirySelection, setExpirySelection] = React.useState<string>("never");

  const handleCopyUrl = async () => {
    try {
      const targetUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/report/${report.shareSlug}`
          : report.shareUrl;
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      toast({
        title: "Report link copied",
        description: "PII-free shareable URL copied to your clipboard.",
        variant: "success",
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: "Please copy the URL directly from your browser address bar.",
        variant: "warning",
      });
    }
  };

  const handleSocialShare = (network: "x" | "linkedin") => {
    const shareTarget =
      typeof window !== "undefined"
        ? `${window.location.origin}/report/${report.shareSlug}`
        : report.shareUrl;
    const text = `Estimated LLM cost optimization: ${formatCost(report.monthlySavings)}/mo (${formatCost(report.annualSavings)}/yr) via ${report.bestSingleLeverLabel}.`;

    const url =
      network === "x"
        ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareTarget)}`
        : `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareTarget)}`;

    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailStatus === "sending") return;

    const trimmed = recipientEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailStatus("error");
      setEmailFeedback("Please enter a valid recipient email address.");
      return;
    }

    setEmailStatus("sending");
    setEmailFeedback("");
    setEmailMessageId(null);

    try {
      const res = await fetch("/api/reports/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientEmail: trimmed,
          reportIdOrSlug: report.shareSlug,
          idempotencyKey,
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        status?: string;
        messageId?: string;
        error?: string;
      };

      if (res.ok && json.ok && json.status === "sent" && json.messageId) {
        setEmailStatus("sent");
        setEmailMessageId(json.messageId);
        setEmailFeedback(`Email confirmed delivered to ${trimmed}.`);
        // Rotate idempotency key for any future distinct email send
        setIdempotencyKey(
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? `email-${crypto.randomUUID()}`
            : `email-${Date.now()}`
        );
        return;
      }

      setEmailStatus("error");
      setEmailFeedback(
        json.error ?? `Email provider failed with HTTP ${res.status}.`
      );
    } catch {
      setEmailStatus("error");
      setEmailFeedback("Network error reaching email delivery endpoint.");
    }
  };

  const handleUpdateSharing = async (payload: {
    isPublic?: boolean;
    revoke?: boolean;
    expiresInDays?: number | null;
  }) => {
    if (report.isDemo) return;
    setUpdatingShare(true);
    try {
      const res = await fetch(
        `/api/reports/${encodeURIComponent(report.reportId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          is_public: boolean;
          expires_at: string | null;
          revoked_at: string | null;
        };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        toast({
          title: "Could not update sharing settings",
          description: json.error ?? "Permission denied or database unavailable.",
          variant: "warning",
        });
        return;
      }
      setReport((prev) => ({
        ...prev,
        isPublic: json.data!.is_public,
        expiresAt: json.data!.expires_at,
        revokedAt: json.data!.revoked_at,
      }));
      toast({
        title: "Sharing settings updated",
        description: json.data.revoked_at
          ? "Public link has been revoked."
          : json.data.is_public
            ? "Public sharing enabled."
            : "Report set to private.",
        variant: "success",
      });
    } finally {
      setUpdatingShare(false);
    }
  };

  const canonicalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/report/${report.shareSlug}`
      : report.shareUrl;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="border-b border-[#E5E7EB] pb-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={report.isDemo ? "default" : "accent"}>
                  {report.isDemo ? "Demo Report" : "Verified Report Snapshot"}
                </Badge>
                <Badge variant="success">
                  Catalog {report.pricingCatalogVersion} (Verified{" "}
                  {report.pricingVerifiedDate})
                </Badge>
                {report.revokedAt ? (
                  <Badge variant="danger">Revoked</Badge>
                ) : report.isPublic ? (
                  <Badge variant="success">
                    <Globe className="h-3 w-3" />
                    Public Link Active
                  </Badge>
                ) : (
                  <Badge variant="warning">
                    <Lock className="h-3 w-3" />
                    Private
                  </Badge>
                )}
              </div>
              <CardTitle className="text-xl">{report.title}</CardTitle>
              <CardDescription>
                PII-free cost optimization summary across {report.workloadCount}{" "}
                workload(s). Personal identifiers and confidential notes are omitted.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyUrl}
                disabled={!report.isPublic || Boolean(report.revokedAt)}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy Link"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSocialShare("x")}
                disabled={!report.isPublic || Boolean(report.revokedAt)}
              >
                <Share2 className="h-3.5 w-3.5" />
                Share X
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSocialShare("linkedin")}
                disabled={!report.isPublic || Boolean(report.revokedAt)}
              >
                LinkedIn
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <p className="text-xs text-[#64748B]">Current Monthly Spend</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[#111827]">
              {formatCost(report.currentMonthlyCost)}
            </p>
          </div>
          <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA]/60 p-4">
            <p className="text-xs text-[#0F766E]">
              Optimized ({report.bestSingleLeverLabel})
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[#0F766E]">
              {formatCost(report.optimizedMonthlyCost)}
            </p>
          </div>
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4">
            <p className="text-xs text-[#16A34A]">Estimated Monthly Savings</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[#16A34A]">
              {formatCost(report.monthlySavings)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#16A34A]">
              {formatPercent(report.savingsPercentage)} reduction
            </p>
          </div>
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4">
            <p className="text-xs text-[#16A34A]">Estimated Annual Savings</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[#16A34A]">
              {formatCost(report.annualSavings)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              12× best independent lever
            </p>
          </div>
        </CardContent>
      </Card>

      {report.isOwner && !report.isDemo && (
        <Card className="border-[#E5E7EB]">
          <CardHeader>
            <CardTitle>Owner Sharing & Expiration Controls</CardTitle>
            <CardDescription>
              Disable public sharing, configure automatic link expiration, or revoke
              access immediately.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={updatingShare}
              onClick={() =>
                handleUpdateSharing({ isPublic: !report.isPublic })
              }
            >
              {report.isPublic ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Disable Public Sharing
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5" />
                  Enable Public Sharing
                </>
              )}
            </Button>

            <div className="flex items-end gap-2">
              <FormField id="share-expiry" label="Link Expiration">
                <Select
                  id="share-expiry"
                  value={expirySelection}
                  onChange={(e) => setExpirySelection(e.target.value)}
                >
                  <option value="never">Never expires</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                </Select>
              </FormField>
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={updatingShare}
                onClick={() =>
                  handleUpdateSharing({
                    expiresInDays:
                      expirySelection === "never"
                        ? null
                        : Number(expirySelection),
                  })
                }
              >
                Apply
              </Button>
            </div>

            <Button
              type="button"
              variant="dangerOutline"
              size="sm"
              disabled={updatingShare || Boolean(report.revokedAt)}
              onClick={() => handleUpdateSharing({ revoke: true })}
            >
              <ShieldOff className="h-3.5 w-3.5" />
              {report.revokedAt ? "Link Revoked" : "Revoke Link"}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Optimization Levers (Evaluated Independently)</CardTitle>
            <CardDescription>
              Savings are calculated independently against base spend to prevent
              double counting.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[#E5E7EB]">
            {report.levers.map((lever) => (
              <div
                key={lever.method}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <span className="font-medium text-[#111827]">{lever.label}</span>
                <span className="font-semibold tabular-nums text-[#16A34A]">
                  {formatCost(lever.monthlySavings)}/mo
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Email This Report (Resend)</CardTitle>
            <CardDescription>
              Send a clean HTML summary directly to yourself or a teammate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSendEmail} className="space-y-3" noValidate>
              <FormField
                id="email-report-recipient"
                label="Recipient email"
                required
              >
                <Input
                  id="email-report-recipient"
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="eng-lead@company.com"
                />
              </FormField>

              {emailStatus === "sent" && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-2.5 text-xs text-[#16A34A]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-medium text-[#111827]">{emailFeedback}</p>
                    {emailMessageId && (
                      <p className="text-[11px] text-[#64748B]">
                        Confirmed Provider ID: {emailMessageId}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {emailStatus === "error" && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#DC2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{emailFeedback}</span>
                </div>
              )}

              <Button
                type="submit"
                size="sm"
                disabled={emailStatus === "sending"}
              >
                {emailStatus === "sending" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sending via Resend...
                  </>
                ) : (
                  <>
                    <Mail className="h-3.5 w-3.5" />
                    Send Report Email
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workload Summaries (PII-Free)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2 pr-4 font-medium">Workload</th>
                  <th className="py-2 pr-4 font-medium">Provider / Model</th>
                  <th className="py-2 pr-4 font-medium text-right">Requests</th>
                  <th className="py-2 pr-4 font-medium text-right">Avg Tokens</th>
                  <th className="py-2 font-medium text-right">Monthly Base</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {report.workloads.map((w, idx) => (
                  <tr key={`${w.name}-${idx}`}>
                    <td className="py-2.5 pr-4 font-medium text-[#111827]">
                      {w.name}
                    </td>
                    <td className="py-2.5 pr-4 text-[#64748B]">
                      {w.providerLabel} · {w.modelName}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[#64748B]">
                      {formatCompactNumber(w.monthlyRequests)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[#64748B]">
                      {w.avgInputTokens.toLocaleString()} in /{" "}
                      {w.avgOutputTokens.toLocaleString()} out
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-[#111827]">
                      {formatCost(w.monthlyCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {report.recommendations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Optimization Recommendations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {report.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg border border-[#E5E7EB] p-3 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#111827]">
                    {rec.workloadName} · {rec.method}
                  </span>
                  <span className="font-semibold tabular-nums text-[#16A34A]">
                    {formatCost(rec.estimatedMonthlySavings)}/mo
                  </span>
                </div>
                <p className="text-[#64748B]">{rec.rationale}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Open Graph & Social Preview Mockup</CardTitle>
          <CardDescription>
            How this PII-free report card appears when shared on Slack, LinkedIn,
            or X.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-w-lg overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]">
            <div className="border-b border-[#E5E7EB] bg-[#0F766E] px-4 py-3 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#CCFBF1]">
                LLM Cost Optimizer · Verified Analysis
              </p>
              <p className="mt-0.5 text-sm font-semibold">{report.title}</p>
            </div>
            <div className="space-y-1 bg-white p-4">
              <p className="text-xs font-semibold text-[#111827]">
                Save up to {formatCost(report.monthlySavings)}/mo (
                {formatCost(report.annualSavings)}/yr)
              </p>
              <p className="text-xs text-[#64748B]">
                Current {formatCost(report.currentMonthlyCost)}/mo →{" "}
                {formatCost(report.optimizedMonthlyCost)}/mo via{" "}
                {report.bestSingleLeverLabel} across {report.workloadCount}{" "}
                workload(s).
              </p>
              <p className="pt-1 font-mono text-[10px] text-[#94A3B8] truncate">
                {canonicalUrl}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
