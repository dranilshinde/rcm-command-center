CREATE TABLE public.short_payment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  insurer_id uuid REFERENCES public.insurers(id) ON DELETE CASCADE,
  tpa_id uuid REFERENCES public.tpas(id) ON DELETE CASCADE,
  min_amount numeric(14,2) NOT NULL CHECK (min_amount >= 0 AND min_amount <= 10000000),
  exclude_copay boolean,
  reply_days integer CHECK (reply_days IS NULL OR reply_days BETWEEN 1 AND 180),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT short_payment_rules_one_payer CHECK (insurer_id IS NULL OR tpa_id IS NULL),
  CONSTRAINT short_payment_rules_unique UNIQUE NULLS NOT DISTINCT (hospital_id, insurer_id, tpa_id)
);
CREATE INDEX short_payment_rules_insurer_idx ON public.short_payment_rules (insurer_id) WHERE insurer_id IS NOT NULL;
CREATE INDEX short_payment_rules_tpa_idx ON public.short_payment_rules (tpa_id) WHERE tpa_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.short_payment_rules TO authenticated;
GRANT ALL ON public.short_payment_rules TO service_role;
ALTER TABLE public.short_payment_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY short_payment_rules_read ON public.short_payment_rules FOR SELECT TO authenticated
  USING (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'denials', 'VIEW')));
CREATE POLICY short_payment_rules_insert ON public.short_payment_rules FOR INSERT TO authenticated
  WITH CHECK (public.is_hospital_admin((select auth.uid()), hospital_id));
CREATE POLICY short_payment_rules_update ON public.short_payment_rules FOR UPDATE TO authenticated
  USING (public.is_hospital_admin((select auth.uid()), hospital_id))
  WITH CHECK (public.is_hospital_admin((select auth.uid()), hospital_id));
CREATE POLICY short_payment_rules_delete ON public.short_payment_rules FOR DELETE TO authenticated
  USING (public.is_hospital_admin((select auth.uid()), hospital_id));

CREATE TRIGGER short_payment_rules_updated BEFORE UPDATE ON public.short_payment_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();