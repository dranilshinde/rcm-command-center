CREATE TABLE public.payer_user_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  tpa_id uuid REFERENCES public.tpas(id) ON DELETE CASCADE,
  insurer_id uuid REFERENCES public.insurers(id) ON DELETE CASCADE,
  payer_role text NOT NULL DEFAULT 'adjudicator' CHECK (payer_role IN ('adjudicator','medical_officer','relationship_manager','finance')),
  allowed_hospital_ids uuid[],
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  CONSTRAINT payer_user_assignments_one_payer CHECK ((tpa_id IS NOT NULL) <> (insurer_id IS NOT NULL))
);
CREATE INDEX payer_user_assignments_tpa_idx ON public.payer_user_assignments (tpa_id);
CREATE INDEX payer_user_assignments_insurer_idx ON public.payer_user_assignments (insurer_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payer_user_assignments TO authenticated;
GRANT ALL ON public.payer_user_assignments TO service_role;
ALTER TABLE public.payer_user_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY payer_user_assignments_super_admin ON public.payer_user_assignments FOR ALL TO authenticated
  USING ((select public.is_super_admin((select auth.uid()))))
  WITH CHECK ((select public.is_super_admin((select auth.uid()))));

CREATE TRIGGER payer_user_assignments_updated BEFORE UPDATE ON public.payer_user_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER audit_payer_user_assignments AFTER INSERT OR UPDATE OR DELETE ON public.payer_user_assignments
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- A payer account and a staff account are never the same account.
CREATE FUNCTION public.guard_payer_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'payer_user_assignments' THEN
    IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = NEW.user_id)
       OR EXISTS (SELECT 1 FROM public.user_scopes s WHERE s.user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'A hospital or platform staff account cannot also be a payer account';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM public.payer_user_assignments a WHERE a.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'A payer account cannot be given a staff role or hospital access';
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.guard_payer_identity() FROM public, anon, authenticated;

CREATE TRIGGER guard_payer_identity BEFORE INSERT OR UPDATE OF user_id ON public.payer_user_assignments
  FOR EACH ROW EXECUTE FUNCTION public.guard_payer_identity();
CREATE TRIGGER guard_payer_identity BEFORE INSERT OR UPDATE OF user_id ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_payer_identity();
CREATE TRIGGER guard_payer_identity BEFORE INSERT OR UPDATE OF user_id ON public.user_scopes
  FOR EACH ROW EXECUTE FUNCTION public.guard_payer_identity();

CREATE FUNCTION public.is_payer_user(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.payer_user_assignments a WHERE a.user_id = _user_id AND a.status = 'active');
$$;

-- The one rule for what a payer account may see.
CREATE FUNCTION public.payer_can_access_claim(_user_id uuid, _tpa_id uuid, _insurer_id uuid, _hospital_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.payer_user_assignments a
    WHERE a.user_id = _user_id AND a.status = 'active'
      AND ((a.tpa_id IS NOT NULL AND a.tpa_id = _tpa_id) OR (a.insurer_id IS NOT NULL AND a.insurer_id = _insurer_id))
      AND (a.allowed_hospital_ids IS NULL OR _hospital_id = ANY (a.allowed_hospital_ids))
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = _user_id)
      AND EXISTS (
        SELECT 1 FROM public.payer_contracts pc
        WHERE pc.hospital_id = _hospital_id AND pc.status = 'active'
          AND ((a.tpa_id IS NOT NULL AND pc.tpa_id = a.tpa_id) OR (a.insurer_id IS NOT NULL AND pc.insurer_id = a.insurer_id))));
$$;

CREATE FUNCTION public.payer_claims_for(_user_id uuid, _search text, _page integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH visible AS (
    SELECT c.id, c.claim_code, c.external_claim_no, h.name AS hospital, c.claim_date, c.status,
           c.claimed_amount, c.approved_amount, c.settled_amount, c.tds_amount, c.document_submitted_at, c.payment_date
    FROM public.payer_user_assignments a
    JOIN public.admissions ad ON (a.tpa_id IS NOT NULL AND ad.tpa_id = a.tpa_id) OR (a.insurer_id IS NOT NULL AND ad.insurer_id = a.insurer_id)
    JOIN public.claims c ON c.admission_id = ad.id
    JOIN public.hospitals h ON h.id = c.hospital_id
    WHERE a.user_id = _user_id
      AND c.deleted_at IS NULL AND c.status NOT IN ('draft','ready')
      AND public.payer_can_access_claim(_user_id, ad.tpa_id, ad.insurer_id, c.hospital_id)
      AND (COALESCE(btrim(_search), '') = '' OR c.claim_code ILIKE '%' || btrim(_search) || '%' OR c.external_claim_no ILIKE '%' || btrim(_search) || '%')
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM visible),
    'page', GREATEST(COALESCE(_page, 1), 1),
    'page_size', 50,
    'rows', COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM (
      SELECT v.id AS claim_id, v.claim_code, v.external_claim_no AS payer_claim_no, v.hospital, v.claim_date, v.status,
             v.claimed_amount, v.approved_amount, v.settled_amount, v.tds_amount,
             v.document_submitted_at AS submitted_on, v.payment_date
      FROM visible v ORDER BY v.claim_date DESC, v.id
      LIMIT 50 OFFSET (GREATEST(COALESCE(_page, 1), 1) - 1) * 50) p), '[]'::jsonb));
$$;

REVOKE EXECUTE ON FUNCTION public.is_payer_user(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.payer_can_access_claim(uuid, uuid, uuid, uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.payer_claims_for(uuid, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_payer_user(uuid), public.payer_can_access_claim(uuid, uuid, uuid, uuid), public.payer_claims_for(uuid, text, integer) TO service_role;

-- What the signed-in payer account itself may call.
CREATE FUNCTION public.my_payer_context() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'payer_kind', CASE WHEN a.tpa_id IS NOT NULL THEN 'tpa' ELSE 'insurer' END,
    'payer_id', COALESCE(a.tpa_id, a.insurer_id),
    'payer_name', COALESCE(t.name, i.name),
    'payer_role', a.payer_role)
  FROM public.payer_user_assignments a
  LEFT JOIN public.tpas t ON t.id = a.tpa_id
  LEFT JOIN public.insurers i ON i.id = a.insurer_id
  WHERE a.user_id = (select auth.uid()) AND a.status = 'active';
$$;

CREATE FUNCTION public.payer_claims(_search text DEFAULT NULL, _page integer DEFAULT 1) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.payer_claims_for((select auth.uid()), _search, _page);
$$;

REVOKE EXECUTE ON FUNCTION public.my_payer_context() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.payer_claims(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_payer_context(), public.payer_claims(text, integer) TO authenticated, service_role;