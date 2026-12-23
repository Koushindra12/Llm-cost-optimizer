-- Migration: 002_sharing_and_leads.sql
-- Adds report expiration/revocation controls, leads consent table, and email delivery audit log

-- 1. Extend analysis_reports with expiration & revocation timestamps
ALTER TABLE public.analysis_reports
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_analysis_reports_active_public
  ON public.analysis_reports (share_slug)
  WHERE is_public = true AND revoked_at IS NULL;

-- Refresh public RLS policies to enforce revocation and expiration at DB level too
DROP POLICY IF EXISTS reports_select_owner_or_public ON public.analysis_reports;
CREATE POLICY reports_select_owner_or_public ON public.analysis_reports
  FOR SELECT USING (
    (
      is_public = true
      AND revoked_at IS NULL
      AND (expires_at IS NULL OR expires_at > now())
    )
    OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS recs_select_via_report ON public.optimization_recommendations;
CREATE POLICY recs_select_via_report ON public.optimization_recommendations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = optimization_recommendations.report_id
        AND (
          (
            r.is_public = true
            AND r.revoked_at IS NULL
            AND (r.expires_at IS NULL OR r.expires_at > now())
          )
          OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS metadata_select_via_report ON public.report_metadata;
CREATE POLICY metadata_select_via_report ON public.report_metadata
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = report_metadata.report_id
        AND (
          (
            r.is_public = true
            AND r.revoked_at IS NULL
            AND (r.expires_at IS NULL OR r.expires_at > now())
          )
          OR (auth.uid() IS NOT NULL AND r.user_id = auth.uid())
        )
    )
  );

-- 2. Lead Capture Table (stores explicit consent & non-unsolicited-marketing flag)
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NULL,
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  report_id uuid NULL REFERENCES public.analysis_reports(id) ON DELETE SET NULL,
  email text NOT NULL CHECK (char_length(trim(email)) BETWEEN 5 AND 254),
  company_name text NULL CHECK (company_name IS NULL OR char_length(trim(company_name)) <= 80),
  role text NULL CHECK (role IS NULL OR char_length(trim(role)) <= 60),
  monthly_spend_band text NULL,
  consent_accepted boolean NOT NULL CHECK (consent_accepted = true),
  marketing_consent boolean NOT NULL DEFAULT false,
  consent_timestamp timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_created_at
  ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_email_lower
  ON public.leads (lower(email));

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Leads are private; only authenticated owning user can view their own submission
DROP POLICY IF EXISTS leads_owner_select ON public.leads;
CREATE POLICY leads_owner_select ON public.leads
  FOR SELECT USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- 3. Email Deliveries Table (tracks idempotency & confirmed provider status)
CREATE TABLE IF NOT EXISTS public.email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NULL REFERENCES public.analysis_reports(id) ON DELETE SET NULL,
  owner_id text NOT NULL,
  recipient_email text NOT NULL CHECK (char_length(trim(recipient_email)) BETWEEN 5 AND 254),
  idempotency_key text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  provider_message_id text NULL,
  error_message text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_deliveries_report_id
  ON public.email_deliveries (report_id);
CREATE INDEX IF NOT EXISTS idx_email_deliveries_owner_created
  ON public.email_deliveries (owner_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_email_deliveries_updated_at ON public.email_deliveries;
CREATE TRIGGER trg_email_deliveries_updated_at
  BEFORE UPDATE ON public.email_deliveries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.email_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_deliveries_owner_select ON public.email_deliveries;
CREATE POLICY email_deliveries_owner_select ON public.email_deliveries
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.analysis_reports r
      WHERE r.id = email_deliveries.report_id
        AND auth.uid() IS NOT NULL
        AND r.user_id = auth.uid()
    )
  );
