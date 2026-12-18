CREATE TABLE public.payer_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  insurer_id uuid REFERENCES public.insurers(id) ON DELETE CASCADE,
  tpa_id uuid REFERENCES public.tpas(id) ON DELETE CASCADE,
  reference_no text CHECK (reference_no IS NULL OR length(reference_no) <= 80),
  start_date date,
  expiry_date date NOT NULL,
  tariff_review_date date,
  notice_days integer NOT NULL DEFAULT 30 CHECK (notice_days BETWEEN 0 AND 365),
  cashless_tier text CHECK (cashless_tier IS NULL OR length(cashless_tier) <= 80),
  settlement_days integer CHECK (settlement_days IS NULL OR settlement_days BETWEEN 1 AND 365),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','under_renewal','notice_period','suspended','ended')),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT payer_contracts_one_payer CHECK ((insurer_id IS NULL) <> (tpa_id IS NULL)),
  CONSTRAINT payer_contracts_dates CHECK (start_date IS NULL OR start_date <= expiry_date),
  CONSTRAINT payer_contracts_unique UNIQUE NULLS NOT DISTINCT (hospital_id, insurer_id, tpa_id)
);
CREATE INDEX payer_contracts_expiry_idx ON public.payer_contracts (hospital_id, expiry_date);
CREATE INDEX payer_contracts_insurer_idx ON public.payer_contracts (insurer_id) WHERE insurer_id IS NOT NULL;
CREATE INDEX payer_contracts_tpa_idx ON public.payer_contracts (tpa_id) WHERE tpa_id IS NOT NULL;

CREATE TABLE public.payer_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  insurer_id uuid REFERENCES public.insurers(id) ON DELETE CASCADE,
  tpa_id uuid REFERENCES public.tpas(id) ON DELETE CASCADE,
  meeting_date date NOT NULL,
  meeting_type text NOT NULL DEFAULT 'review' CHECK (meeting_type IN ('review','tariff_negotiation','aged_recovery','dispute_escalation')),
  hospital_attendees text CHECK (hospital_attendees IS NULL OR length(hospital_attendees) <= 500),
  payer_attendees text CHECK (payer_attendees IS NULL OR length(payer_attendees) <= 500),
  summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 4000),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payer_meetings_one_payer CHECK ((insurer_id IS NULL) <> (tpa_id IS NULL))
);
CREATE INDEX payer_meetings_hospital_idx ON public.payer_meetings (hospital_id, meeting_date DESC);
CREATE INDEX payer_meetings_insurer_idx ON public.payer_meetings (insurer_id) WHERE insurer_id IS NOT NULL;
CREATE INDEX payer_meetings_tpa_idx ON public.payer_meetings (tpa_id) WHERE tpa_id IS NOT NULL;

CREATE TABLE public.payer_commitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.payer_meetings(id) ON DELETE CASCADE,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
  due_date date,
  amount numeric(14,2) CHECK (amount IS NULL OR amount >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','fulfilled','broken')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE INDEX payer_commitments_meeting_idx ON public.payer_commitments (meeting_id);
CREATE INDEX payer_commitments_hospital_idx ON public.payer_commitments (hospital_id, status, due_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payer_contracts, public.payer_meetings, public.payer_commitments TO authenticated;
GRANT ALL ON public.payer_contracts, public.payer_meetings, public.payer_commitments TO service_role;
ALTER TABLE public.payer_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payer_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payer_commitments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['payer_contracts','payer_meetings','payer_commitments'] LOOP
    EXECUTE format($f$CREATE POLICY %1$s_read ON public.%1$s FOR SELECT TO authenticated
      USING (public.can_access_hospital((select auth.uid()), hospital_id)
        AND ((select public.has_permission((select auth.uid()), 'payers', 'VIEW')) OR (select public.has_permission((select auth.uid()), 'ar', 'VIEW'))))$f$, t);
    EXECUTE format($f$CREATE POLICY %1$s_insert ON public.%1$s FOR INSERT TO authenticated
      WITH CHECK (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'payers', 'EDIT')))$f$, t);
    EXECUTE format($f$CREATE POLICY %1$s_update ON public.%1$s FOR UPDATE TO authenticated
      USING (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'payers', 'EDIT')))
      WITH CHECK (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'payers', 'EDIT')))$f$, t);
    EXECUTE format($f$CREATE POLICY %1$s_delete ON public.%1$s FOR DELETE TO authenticated
      USING (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'payers', 'EDIT')))$f$, t);
  END LOOP;
END $$;

CREATE TRIGGER payer_contracts_updated BEFORE UPDATE ON public.payer_contracts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER payer_commitments_updated BEFORE UPDATE ON public.payer_commitments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();