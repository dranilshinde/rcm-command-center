CREATE OR REPLACE FUNCTION public.apply_hospital_setup(_hospital uuid, _data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _org uuid;
  _p jsonb := _data->'profile';
  r record;
  n_profile int := 0; n_contracts int := 0; n_contacts int := 0; n_limits int := 0; n_targets int := 0;
BEGIN
  IF _uid IS NULL OR NOT public.is_hospital_admin(_uid, _hospital) THEN
    RAISE EXCEPTION 'SETUP_NOT_ADMIN';
  END IF;
  SELECT organization_id INTO _org FROM public.hospitals WHERE id = _hospital AND deleted_at IS NULL;
  IF _org IS NULL THEN RAISE EXCEPTION 'SETUP_NOT_ADMIN'; END IF;

  IF jsonb_typeof(_p) = 'object' THEN
    UPDATE public.hospitals SET
      name = COALESCE(NULLIF(_p->>'name', ''), name),
      city = COALESCE(NULLIF(_p->>'city', ''), city),
      state = COALESCE(NULLIF(_p->>'state', ''), state),
      bed_count = COALESCE((_p->>'bed_count')::int, bed_count),
      rohini_id = COALESCE(NULLIF(_p->>'rohini_id', ''), rohini_id),
      updated_by = _uid
    WHERE id = _hospital;
    IF NOT FOUND THEN RAISE EXCEPTION 'SETUP_DENIED_PROFILE'; END IF;
    n_profile := 1;
  END IF;

  INSERT INTO public.payer_contracts (hospital_id, insurer_id, tpa_id, reference_no, start_date, expiry_date, tariff_review_date, notice_days, cashless_tier, settlement_days, status, notes, updated_by)
  SELECT _hospital, x.insurer_id, x.tpa_id, x.reference_no, x.start_date, x.expiry_date, x.tariff_review_date, COALESCE(x.notice_days, 30), x.cashless_tier, x.settlement_days, COALESCE(x.status, 'active'), x.notes, _uid
  FROM jsonb_to_recordset(COALESCE(_data->'contracts', '[]'::jsonb))
    AS x(insurer_id uuid, tpa_id uuid, reference_no text, start_date date, expiry_date date, tariff_review_date date, notice_days int, cashless_tier text, settlement_days int, status text, notes text)
  ON CONFLICT ON CONSTRAINT payer_contracts_unique DO UPDATE SET
    reference_no = EXCLUDED.reference_no, start_date = EXCLUDED.start_date, expiry_date = EXCLUDED.expiry_date,
    tariff_review_date = EXCLUDED.tariff_review_date, notice_days = EXCLUDED.notice_days, cashless_tier = EXCLUDED.cashless_tier,
    settlement_days = EXCLUDED.settlement_days, status = EXCLUDED.status, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by;
  GET DIAGNOSTICS n_contracts = ROW_COUNT;

  INSERT INTO public.short_payment_rules (hospital_id, insurer_id, tpa_id, min_amount, exclude_copay, reply_days, updated_by)
  SELECT _hospital, x.insurer_id, x.tpa_id, x.min_amount, x.exclude_copay, x.reply_days, _uid
  FROM jsonb_to_recordset(COALESCE(_data->'limits', '[]'::jsonb))
    AS x(insurer_id uuid, tpa_id uuid, min_amount numeric, exclude_copay boolean, reply_days int)
  ON CONFLICT ON CONSTRAINT short_payment_rules_unique DO UPDATE SET
    min_amount = EXCLUDED.min_amount,
    exclude_copay = COALESCE(EXCLUDED.exclude_copay, public.short_payment_rules.exclude_copay),
    reply_days = COALESCE(EXCLUDED.reply_days, public.short_payment_rules.reply_days),
    updated_by = EXCLUDED.updated_by;
  GET DIAGNOSTICS n_limits = ROW_COUNT;

  FOR r IN SELECT * FROM jsonb_to_recordset(COALESCE(_data->'contacts', '[]'::jsonb))
    AS x(insurer_id uuid, tpa_id uuid, level int, name text, designation text, email text, phone text, location text)
  LOOP
    UPDATE public.tpa_spocs s SET designation = r.designation, email = r.email, phone = r.phone, location = r.location, status = 'active', updated_by = _uid
    WHERE s.hospital_id = _hospital AND s.insurer_id IS NOT DISTINCT FROM r.insurer_id AND s.tpa_id IS NOT DISTINCT FROM r.tpa_id
      AND s.escalation_level = r.level AND lower(s.name) = lower(r.name);
    IF NOT FOUND THEN
      INSERT INTO public.tpa_spocs (organization_id, hospital_id, insurer_id, tpa_id, name, designation, email, phone, location, escalation_level, status, created_by, updated_by)
      VALUES (_org, _hospital, r.insurer_id, r.tpa_id, r.name, r.designation, r.email, r.phone, r.location, r.level, 'active', _uid, _uid);
    END IF;
    n_contacts := n_contacts + 1;
  END LOOP;

  FOR r IN SELECT * FROM jsonb_to_recordset(COALESCE(_data->'targets', '[]'::jsonb))
    AS x(process text, insurer_id uuid, tpa_id uuid, target_hours int, description text)
  LOOP
    UPDATE public.sla_rules s SET target_hours = r.target_hours, description = COALESCE(r.description, s.description), is_active = true, updated_by = _uid
    WHERE s.hospital_id = _hospital AND s.process = r.process
      AND s.insurer_id IS NOT DISTINCT FROM r.insurer_id AND s.tpa_id IS NOT DISTINCT FROM r.tpa_id;
    IF NOT FOUND THEN
      INSERT INTO public.sla_rules (organization_id, hospital_id, insurer_id, tpa_id, process, target_hours, description, created_by, updated_by)
      VALUES (_org, _hospital, r.insurer_id, r.tpa_id, r.process, r.target_hours, r.description, _uid, _uid);
    END IF;
    n_targets := n_targets + 1;
  END LOOP;

  RETURN jsonb_build_object('profile', n_profile, 'contracts', n_contracts, 'contacts', n_contacts, 'limits', n_limits, 'targets', n_targets);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_hospital_setup(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_hospital_setup(uuid, jsonb) TO authenticated;