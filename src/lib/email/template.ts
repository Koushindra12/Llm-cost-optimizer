import type { EmailReportSummary } from "./types.ts";

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function renderReportEmailHtml(summary: EmailReportSummary): string {
  const safeTitle = escapeHtml(summary.title);
  const safeCatalog = escapeHtml(summary.pricingCatalogVersion);
  const safeDate = escapeHtml(summary.pricingVerifiedDate);
  const safeBestLever = escapeHtml(summary.bestSingleLeverLabel);
  const safeShareUrl = summary.shareUrl ? escapeHtml(summary.shareUrl) : null;

  const workloadRowsHtml = summary.workloadLines
    .map(
      (line) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #E5E7EB;color:#111827;font-size:13px;font-weight:500;">${escapeHtml(line.name)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E5E7EB;color:#64748B;font-size:13px;">${escapeHtml(line.providerAndModel)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E5E7EB;color:#111827;font-size:13px;text-align:right;font-variant-numeric:tabular-nums;">${fmtUsd(line.monthlyCost)}</td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid #E5E7EB;background:#FFFFFF;">
                <p style="margin:0 0 6px 0;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#0F766E;">LLM Cost Optimizer</p>
                <h1 style="margin:0;font-size:20px;line-height:1.3;color:#111827;">${safeTitle}</h1>
                <p style="margin:6px 0 0 0;font-size:12px;color:#64748B;">Catalog ${safeCatalog} (Verified ${safeDate}) &middot; ${summary.workloadCount} workload(s)</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;border-spacing:8px 0;margin:0 -8px 20px -8px;">
                  <tr>
                    <td style="background:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;padding:12px;width:33%;">
                      <div style="font-size:11px;color:#64748B;">Current Spend</div>
                      <div style="font-size:18px;font-weight:700;color:#111827;margin-top:4px;">${fmtUsd(summary.currentMonthlyCost)}/mo</div>
                    </td>
                    <td style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:8px;padding:12px;width:33%;">
                      <div style="font-size:11px;color:#0F766E;">Optimized (${safeBestLever})</div>
                      <div style="font-size:18px;font-weight:700;color:#0F766E;margin-top:4px;">${fmtUsd(summary.optimizedMonthlyCost)}/mo</div>
                    </td>
                    <td style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;padding:12px;width:33%;">
                      <div style="font-size:11px;color:#16A34A;">Annual Est. Savings</div>
                      <div style="font-size:18px;font-weight:700;color:#16A34A;margin-top:4px;">${fmtUsd(summary.bestAnnualSavings)}/yr</div>
                    </td>
                  </tr>
                </table>

                <h2 style="margin:0 0 10px 0;font-size:14px;color:#111827;">Optimization Levers (Evaluated Independently)</h2>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E5E7EB;border-radius:8px;border-collapse:collapse;margin-bottom:20px;">
                  <tr>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#111827;">Model Downgrade</td>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;font-weight:600;color:#16A34A;text-align:right;">${fmtUsd(summary.downgradeMonthlySavings)}/mo</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#111827;">Prompt Caching</td>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;font-weight:600;color:#16A34A;text-align:right;">${fmtUsd(summary.cachingMonthlySavings)}/mo</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#111827;">Batch Processing</td>
                    <td style="padding:9px 12px;border-bottom:1px solid #E5E7EB;font-size:13px;font-weight:600;color:#16A34A;text-align:right;">${fmtUsd(summary.batchMonthlySavings)}/mo</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 12px;font-size:13px;color:#111827;">Smart Model Routing</td>
                    <td style="padding:9px 12px;font-size:13px;font-weight:600;color:#16A34A;text-align:right;">${fmtUsd(summary.routingMonthlySavings)}/mo</td>
                  </tr>
                </table>

                <h2 style="margin:0 0 10px 0;font-size:14px;color:#111827;">Workload Summary</h2>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E5E7EB;border-radius:8px;border-collapse:collapse;margin-bottom:22px;">
                  <thead>
                    <tr style="background:#F8FAFC;">
                      <th align="left" style="padding:8px 12px;border-bottom:1px solid #E5E7EB;font-size:11px;color:#64748B;">Workload</th>
                      <th align="left" style="padding:8px 12px;border-bottom:1px solid #E5E7EB;font-size:11px;color:#64748B;">Provider / Model</th>
                      <th align="right" style="padding:8px 12px;border-bottom:1px solid #E5E7EB;font-size:11px;color:#64748B;">Base / mo</th>
                    </tr>
                  </thead>
                  <tbody>${workloadRowsHtml}</tbody>
                </table>

                ${
                  safeShareUrl
                    ? `<div style="text-align:center;margin-bottom:18px;">
                        <a href="${safeShareUrl}" style="display:inline-block;background:#0F766E;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 20px;border-radius:8px;">View Shareable Report</a>
                      </div>`
                    : ""
                }

                <p style="margin:0;font-size:11px;line-height:1.5;color:#64748B;">
                  Note: Figures are illustrative estimates calculated deterministically from verified catalog pricing. Each optimization lever is evaluated independently against base spend to prevent double counting. This transactional email was requested directly by you.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderReportEmailText(summary: EmailReportSummary): string {
  const lines = [
    `LLM Cost Optimizer — ${summary.title}`,
    `Catalog ${summary.pricingCatalogVersion} (Verified ${summary.pricingVerifiedDate})`,
    "",
    `Current Monthly Spend: ${fmtUsd(summary.currentMonthlyCost)}/mo`,
    `Optimized Monthly Spend (${summary.bestSingleLeverLabel}): ${fmtUsd(summary.optimizedMonthlyCost)}/mo`,
    `Estimated Monthly Savings: ${fmtUsd(summary.bestMonthlySavings)}/mo (${fmtUsd(summary.bestAnnualSavings)}/yr)`,
    "",
    "Independent Levers:",
    `- Model Downgrade: ${fmtUsd(summary.downgradeMonthlySavings)}/mo`,
    `- Prompt Caching: ${fmtUsd(summary.cachingMonthlySavings)}/mo`,
    `- Batch Processing: ${fmtUsd(summary.batchMonthlySavings)}/mo`,
    `- Smart Model Routing: ${fmtUsd(summary.routingMonthlySavings)}/mo`,
    "",
    ...(summary.shareUrl ? [`Shareable Report URL: ${summary.shareUrl}`, ""] : []),
    "Disclaimer: Figures are deterministic estimates based on verified catalog rates.",
  ];
  return lines.join("\n");
}
