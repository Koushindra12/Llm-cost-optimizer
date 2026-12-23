import type { ProviderId, QualityRequirement, TaskType } from "../../types/workload";

export interface ActorSession {
  ownerId: string;
  userId: string | null;
  authMode: "supabase-jwt" | "workspace-cookie";
}

export interface WorkloadRow {
  id: string;
  owner_id: string;
  user_id: string | null;
  name: string;
  provider: ProviderId;
  model_id: string;
  monthly_requests: number;
  avg_input_tokens: number;
  avg_output_tokens: number;
  task_type: TaskType;
  quality_requirement: QualityRequirement;
  repeated_prefix_pct: number;
  batch_eligible_pct: number;
  source: "manual" | "ai-extracted" | "demo";
  inferred_fields: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnalysisReportRow {
  id: string;
  owner_id: string;
  user_id: string | null;
  share_slug: string;
  title: string;
  is_public: boolean;
  currency: "USD";
  workload_count: number;
  total_current_monthly_cost: number;
  downgrade_monthly_savings: number;
  caching_monthly_savings: number;
  batch_monthly_savings: number;
  routing_monthly_savings: number;
  report_snapshot: Record<string, unknown>;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadRow {
  id: string;
  owner_id: string | null;
  user_id: string | null;
  report_id: string | null;
  email: string;
  company_name: string | null;
  role: string | null;
  monthly_spend_band: string | null;
  consent_accepted: boolean;
  marketing_consent: boolean;
  consent_timestamp: string;
  created_at: string;
  updated_at: string;
}

export interface OptimizationRecommendationRow {
  id: string;
  report_id: string;
  workload_id: string | null;
  workload_name: string;
  method: "model-downgrade" | "prompt-caching" | "batch-processing" | "smart-routing";
  status: string;
  current_provider: string;
  current_model_id: string;
  recommended_provider: string | null;
  recommended_model_id: string | null;
  current_monthly_cost: number;
  optimized_monthly_cost: number;
  estimated_monthly_savings: number;
  savings_percentage: number;
  rationale: string;
  trade_offs: string;
  created_at: string;
  updated_at: string;
}

export interface ReportMetadataRow {
  id: string;
  report_id: string;
  pricing_catalog_version: string;
  pricing_verified_date: string;
  pricing_currency: "USD";
  verified_model_count: number;
  unverified_workload_count: number;
  engine_versions: Record<string, string>;
  calculation_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FullAnalysisReportBundle {
  report: AnalysisReportRow;
  recommendations: OptimizationRecommendationRow[];
  metadata: ReportMetadataRow | null;
}

export type BackendErrorCode =
  | "SUPABASE_NOT_CONFIGURED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "REPORT_REVOKED"
  | "REPORT_EXPIRED"
  | "DUPLICATE_RECORD"
  | "DATABASE_ERROR";
