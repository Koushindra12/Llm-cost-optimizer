-- Migration: 001_initial_schema.sql
-- LLM Cost Optimizer: Workloads, Analysis Reports, Optimization Recommendations, Report Metadata

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Workloads
CREATE TABLE IF NOT EXISTS public.workloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (char_length(trim(owner_id)) >= 8),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  provider text NOT NULL CHECK (provider IN ('openai', 'anthropic', 'google', 'mistral', 'deepseek', 'groq')),
  model_id text NOT NULL CHECK (char_length(trim(model_id)) BETWEEN 1 AND 100),
  monthly_requests bigint NOT NULL CHECK (monthly_requests >= 0 AND monthly_requests <= 1000000000),
  avg_input_tokens integer NOT NULL CHECK (avg_input_tokens >= 0 AND avg_input_tokens <= 2000000),
  avg_output_tokens integer NOT NULL CHECK (avg_output_tokens >= 0 AND avg_output_tokens <= 500000),
  task_type text NOT NULL CHECK (task_type IN (
    'customer-support',
    'code-generation',
    'summarization',
    'classification',
    'rag-qa',
    'data-extraction',
    'agent-reasoning'
  )),
  quality_requirement text NOT NULL CHECK (quality_requirement IN ('standard', 'high', 'critical')),
  repeated_prefix_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (repeated_prefix_pct >= 0 AND repeated_prefix_pct <= 100),
  batch_eligible_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (batch_eligible_pct >= 0 AND batch_eligible_pct <= 100),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai-extracted', 'demo')),
  inferred_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_workloads_owner_name UNIQUE (owner_id, name)
);

CREATE INDEX IF NOT EXISTS idx_workloads_owner_created
  ON public.workloads (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_workloads_user_id
  ON public.workloads (user_id);

DROP TRIGGER IF EXISTS trg_workloads_updated_at ON public.workloads;
CREATE TRIGGER trg_workloads_updated_at
  BEFORE UPDATE ON public.workloads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Analysis Reports
CREATE TABLE IF NOT EXISTS public.analysis_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (char_length(trim(owner_id)) >= 8),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  share_slug text NOT NULL UNIQUE CHECK (char_length(trim(share_slug)) BETWEEN 4 AND 80),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
  is_public boolean NOT NULL DEFAULT false,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  workload_count integer NOT NULL CHECK (workload_count >= 0),
  total_current_monthly_cost numeric(14,4) NOT NULL CHECK (total_current_monthly_cost >= 0),
  downgrade_monthly_savings numeric(14,4) NOT NULL DEFAULT 0 CHECK (downgrade_monthly_savings >= 0),
  caching_monthly_savings numeric(14,4) NOT NULL DEFAULT 0 CHECK (caching_monthly_savings >= 0),
  batch_monthly_savings numeric(14,4) NOT NULL DEFAULT 0 CHECK (batch_monthly_savings >= 0),
  routing_monthly_savings numeric(14,4) NOT NULL DEFAULT 0 CHECK (routing_monthly_savings >= 0),
  report_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analysis_reports_owner_created
  ON public.analysis_reports (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analysis_reports_user_id
  ON public.analysis_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_analysis_reports_public_slug
  ON public.analysis_reports (share_slug) WHERE is_public = true;

DROP TRIGGER IF EXISTS trg_analysis_reports_updated_at ON public.analysis_reports;
CREATE TRIGGER trg_analysis_reports_updated_at
  BEFORE UPDATE ON public.analysis_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Optimization Recommendations
CREATE TABLE IF NOT EXISTS public.optimization_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.analysis_reports(id) ON DELETE CASCADE,
  workload_id uuid NULL REFERENCES public.workloads(id) ON DELETE SET NULL,
  workload_name text NOT NULL,
  method text NOT NULL CHECK (method IN ('model-downgrade', 'prompt-caching', 'batch-processing', 'smart-routing')),
  status text NOT NULL,
  current_provider text NOT NULL,
  current_model_id text NOT NULL,
  recommended_provider text NULL,
  recommended_model_id text NULL,
  current_monthly_cost numeric(14,4) NOT NULL CHECK (current_monthly_cost >= 0),
  optimized_monthly_cost numeric(14,4) NOT NULL CHECK (optimized_monthly_cost >= 0),
  estimated_monthly_savings numeric(14,4) NOT NULL CHECK (estimated_monthly_savings >= 0),
  savings_percentage numeric(6,2) NOT NULL CHECK (savings_percentage >= 0 AND savings_percentage <= 100),
  rationale text NOT NULL,
  trade_offs text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_report_workload_method UNIQUE (report_id, workload_name, method)
);

CREATE INDEX IF NOT EXISTS idx_opt_recs_report_id
  ON public.optimization_recommendations (report_id);
CREATE INDEX IF NOT EXISTS idx_opt_recs_workload_id
  ON public.optimization_recommendations (workload_id);

DROP TRIGGER IF EXISTS trg_opt_recs_updated_at ON public.optimization_recommendations;
CREATE TRIGGER trg_opt_recs_updated_at
  BEFORE UPDATE ON public.optimization_recommendations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Report Metadata (Pricing & Engine Version Provenance)
CREATE TABLE IF NOT EXISTS public.report_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL UNIQUE REFERENCES public.analysis_reports(id) ON DELETE CASCADE,
  pricing_catalog_version text NOT NULL,
  pricing_verified_date text NOT NULL,
  pricing_currency text NOT NULL DEFAULT 'USD' CHECK (pricing_currency = 'USD'),
  verified_model_count integer NOT NULL CHECK (verified_model_count >= 0),
  unverified_workload_count integer NOT NULL DEFAULT 0 CHECK (unverified_workload_count >= 0),
  engine_versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  calculation_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_report_metadata_report_id
  ON public.report_metadata (report_id);

DROP TRIGGER IF EXISTS trg_report_metadata_updated_at ON public.report_metadata;
CREATE TRIGGER trg_report_metadata_updated_at
  BEFORE UPDATE ON public.report_metadata
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.workloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.optimization_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_metadata ENABLE ROW LEVEL SECURITY;

-- Workloads: strictly owned by authenticated auth.uid()
DROP POLICY IF EXISTS workloads_owner_select ON public.workloads;
CREATE POLICY workloads_owner_select ON public.workloads
  FOR SELECT USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS workloads_owner_insert ON public.workloads;
CREATE POLICY workloads_owner_insert ON public.workloads
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS workloads_owner_update ON public.workloads;
CREATE POLICY workloads_owner_update ON public.workloads
  FOR UPDATE USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS workloads_owner_delete ON public.workloads;
CREATE POLICY workloads_owner_delete ON public.workloads
  FOR DELETE USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- Analysis Reports: owner CRUD + public read-only when is_public = true
DROP POLICY IF EXISTS reports_select_owner_or_public ON public.analysis_reports;
CREATE POLICY reports_select_owner_or_public ON public.analysis_reports
  FOR SELECT USING (
    is_public = true OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS reports_owner_insert ON public.analysis_reports;
CREATE POLICY reports_owner_insert ON public.analysis_reports
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS reports_owner_update ON public.analysis_reports;
CREATE POLICY reports_owner_update ON public.analysis_reports
  FOR UPDATE USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS reports_owner_delete ON public.analysis_reports;
CREATE POLICY reports_owner_delete ON public.analysis_reports
  FOR DELETE USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- Optimization Recommendations: follows parent report visibility & ownership
DROP POLICY IF EXISTS recs_select_via_report ON public.optimization_recommendations;
CREATE POLICY recs_select_via_report ON public.optimization_recommendations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = optimization_recommendations.report_id
        AND (r.is_public = true OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid()))
    )
  );

DROP POLICY IF EXISTS recs_owner_modify ON public.optimization_recommendations;
CREATE POLICY recs_owner_modify ON public.optimization_recommendations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = optimization_recommendations.report_id
        AND auth.uid() IS NOT NULL
        AND r.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = optimization_recommendations.report_id
        AND auth.uid() IS NOT NULL
        AND r.user_id = auth.uid()
    )
  );

-- Report Metadata: follows parent report visibility & ownership
DROP POLICY IF EXISTS metadata_select_via_report ON public.report_metadata;
CREATE POLICY metadata_select_via_report ON public.report_metadata
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = report_metadata.report_id
        AND (r.is_public = true OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid()))
    )
  );

DROP POLICY IF EXISTS metadata_owner_modify ON public.report_metadata;
CREATE POLICY metadata_owner_modify ON public.report_metadata
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = report_metadata.report_id
        AND auth.uid() IS NOT NULL
        AND r.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = report_metadata.report_id
        AND auth.uid() IS NOT NULL
        AND r.user_id = auth.uid()
    )
  );
