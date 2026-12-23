export interface EmailReportSummary {
  title: string;
  shareUrl?: string | null;
  pricingCatalogVersion: string;
  pricingVerifiedDate: string;
  workloadCount: number;
  currentMonthlyCost: number;
  optimizedMonthlyCost: number;
  bestSingleLeverLabel: string;
  bestMonthlySavings: number;
  bestAnnualSavings: number;
  downgradeMonthlySavings: number;
  cachingMonthlySavings: number;
  batchMonthlySavings: number;
  routingMonthlySavings: number;
  workloadLines: Array<{
    name: string;
    providerAndModel: string;
    monthlyCost: number;
  }>;
}

export type SendEmailErrorCode =
  | "EMAIL_NOT_CONFIGURED"
  | "INVALID_INPUT"
  | "RATE_LIMITED"
  | "DUPLICATE_SUBMISSION"
  | "REPORT_NOT_FOUND"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_ERROR";

export interface ResendSendPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

export interface ResendSendResponse {
  data: { id: string } | null;
  error: { message: string; name?: string; statusCode?: number | null } | null;
}

export interface ResendLikeClient {
  emails: {
    send: (
      payload: ResendSendPayload,
      options?: { idempotencyKey?: string }
    ) => Promise<ResendSendResponse>;
  };
}
