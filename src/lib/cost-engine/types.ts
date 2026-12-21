import type { CatalogModelEntry, CurrencyCode } from "../../types/pricing";
import type { ProviderId } from "../../types/workload";

export interface CostEngineWorkloadInput {
  id: string;
  name?: string;
  provider: ProviderId;
  modelId: string;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
}

export type CostValidationErrorCode =
  | "INVALID_MONTHLY_REQUESTS"
  | "INVALID_INPUT_TOKENS"
  | "INVALID_OUTPUT_TOKENS"
  | "MODEL_NOT_FOUND"
  | "PROVIDER_MISMATCH"
  | "UNVERIFIED_PRICING"
  | "UNAVAILABLE_PRICING"
  | "MISSING_PRICING"
  | "INVALID_PRICE"
  | "UNSUPPORTED_CURRENCY";

export interface CostValidationError {
  code: CostValidationErrorCode;
  field:
    | "monthlyRequests"
    | "avgInputTokens"
    | "avgOutputTokens"
    | "modelId"
    | "provider"
    | "pricing"
    | "currency";
  message: string;
}

export interface ValidatedWorkloadContext {
  workload: CostEngineWorkloadInput;
  model: CatalogModelEntry;
  inputPricePer1M: number;
  outputPricePer1M: number;
  currency: CurrencyCode;
  priceVerificationDate: string;
}

export type WorkloadValidationResult =
  | {
      valid: true;
      data: ValidatedWorkloadContext;
      errors: [];
    }
  | {
      valid: false;
      data: null;
      errors: CostValidationError[];
    };

export interface WorkloadCostResult {
  workloadId: string;
  workloadName: string;
  provider: ProviderId;
  modelId: string;
  modelName: string;
  monthlyRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  inputMonthlyCost: number;
  outputMonthlyCost: number;
  totalMonthlyCost: number;
  currency: CurrencyCode;
  priceVerificationDate: string;
}

export type WorkloadCostCalculationResult =
  | {
      ok: true;
      result: WorkloadCostResult;
      errors: [];
    }
  | {
      ok: false;
      workloadId: string;
      workloadName: string;
      result: null;
      errors: CostValidationError[];
    };

export interface InvalidWorkloadCostEntry {
  workloadId: string;
  workloadName: string;
  modelId: string;
  provider: ProviderId;
  errors: CostValidationError[];
}

export interface TotalMonthlyCostResult {
  totalWorkloadCount: number;
  requestedWorkloadCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalInputCost: number;
  totalOutputCost: number;
  combinedMonthlyCost: number;
  currency: CurrencyCode;
  workloadResults: WorkloadCostResult[];
  invalidWorkloads: InvalidWorkloadCostEntry[];
  hasErrors: boolean;
}

export interface CostCalculationOptions {
  catalog?: readonly CatalogModelEntry[];
  currency?: CurrencyCode;
}
