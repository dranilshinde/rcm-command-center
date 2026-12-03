ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS adjusted_amount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.claim_payments ADD COLUMN IF NOT EXISTS bank_receipt_id uuid REFERENCES public.bank_receipts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_claim_payments_receipt ON public.claim_payments(bank_receipt_id);

CREATE TABLE public.claim_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  claim_id uuid NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('ppn_discount','patient_liability','write_off')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL CHECK (length(btrim(reason)) >= 3),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_claim_adjustments_claim ON public.claim_adjustments(claim_id);
GRANT SELECT, INSERT ON public.claim_adjustments TO authenticated;
GRANT ALL ON public.claim_adjustments TO service_role;
ALTER TABLE public.claim_adjustments ENABLE ROW LEVEL SECURITY;
CREATE POLICY claim_adjustments_select ON public.claim_adjustments FOR SELECT TO authenticated
  USING (public.can_access_hospital(auth.uid(), hospital_id) AND public.has_permission(auth.uid(), 'claims', 'VIEW'));
CREATE POLICY claim_adjustments_insert ON public.claim_adjustments FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.can_access_hospital(auth.uid(), hospital_id) AND public.has_permission(auth.uid(), 'settlements', 'EDIT')
    AND (category <> 'write_off' OR public.has_permission(auth.uid(), 'settlements', 'APPROVE')));
CREATE TRIGGER audit_claim_adjustments AFTER INSERT ON public.claim_adjustments FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE OR REPLACE FUNCTION public.claim_outstanding(_approved numeric, _settled numeric, _tds numeric, _adjusted numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT GREATEST(COALESCE(_approved,0) - COALESCE(_settled,0) - COALESCE(_tds,0) - COALESCE(_adjusted,0), 0)::numeric(14,2)
$$;
GRANT EXECUTE ON FUNCTION public.claim_outstanding(numeric,numeric,numeric,numeric) TO authenticated, service_role;

-- Fix: short_payment is a generated column and cannot be assigned
CREATE OR REPLACE FUNCTION public.reconcile_receipt(_receipt uuid, _claim uuid, _tds numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.bank_receipts; c public.claims; pay_id uuid; s numeric; t numeric; short numeric; before numeric; v numeric; to_status text; m text;
BEGIN
  SELECT * INTO r FROM public.bank_receipts WHERE id = _receipt FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found.'; END IF;
  IF r.match_status <> 'unmatched' THEN RAISE EXCEPTION 'This receipt is already reconciled. Unmatch it first.'; END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim FOR UPDATE;
  IF NOT FOUND OR c.hospital_id <> r.hospital_id THEN RAISE EXCEPTION 'Pick a claim from the same hospital.'; END IF;
  IF c.status NOT IN ('approved','short_paid','settled','under_processing') THEN RAISE EXCEPTION 'Only approved claims can receive money.'; END IF;
  before := public.claim_outstanding(c.approved_amount, c.settled_amount, c.tds_amount, c.adjusted_amount);
  INSERT INTO public.claim_payments(organization_id, hospital_id, claim_id, amount, tds_amount, utr_number, payment_date, bank_receipt_id, created_by)
  VALUES (c.organization_id, c.hospital_id, c.id, r.amount, COALESCE(_tds,0), r.utr_number, r.receipt_date, r.id, auth.uid()) RETURNING id INTO pay_id;
  SELECT COALESCE(sum(amount),0), COALESCE(sum(tds_amount),0) INTO s, t FROM public.claim_payments WHERE claim_id = c.id;
  short := c.approved_amount - s - t - c.adjusted_amount;
  to_status := CASE WHEN short > 0.5 THEN 'short_paid' ELSE 'settled' END;
  UPDATE public.claims SET settled_amount = s, tds_amount = t, payment_date = r.receipt_date,
    status = to_status, reconciled = true, last_status_at = now(), sla_process = NULL, sla_due_at = NULL, updated_by = auth.uid() WHERE id = c.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update this claim.'; END IF;
  IF to_status <> c.status THEN
    INSERT INTO public.claim_status_history(organization_id, hospital_id, claim_id, from_status, to_status, note, actor_id)
    VALUES (c.organization_id, c.hospital_id, c.id, c.status, to_status,
      'Bank receipt ₹' || to_char(r.amount,'FM99,99,99,99,990') || ' reconciled' || COALESCE(' (UTR ' || r.utr_number || ')',''), auth.uid());
  END IF;
  UPDATE public.tasks SET status = 'completed', completed_at = now()
   WHERE claim_id = c.id AND task_type IN ('payment_followup','payer_followup','commitment_missed') AND status IN ('open','in_progress','waiting','escalated');
  v := r.amount + COALESCE(_tds,0) - before;
  m := CASE WHEN abs(v) < 1 THEN 'matched' WHEN v < 0 THEN 'short_paid' ELSE 'overpaid' END;
  UPDATE public.bank_receipts SET match_status = m, match_method = 'manual', claim_id = c.id, claim_payment_id = pay_id, variance = v,
    matched_by = auth.uid(), matched_at = now(), updated_by = auth.uid() WHERE id = r.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update this receipt.'; END IF;
  RETURN jsonb_build_object('status', m, 'variance', v, 'claimStatus', to_status);
END $$;

-- 1-to-N: one bank credit split across many claims, atomically
CREATE OR REPLACE FUNCTION public.split_receipt(_receipt uuid, _lines jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.bank_receipts; c public.claims; l jsonb; amt numeric; tds numeric; total numeric := 0; s numeric; t numeric; short numeric;
  to_status text; n int := 0; n_short int := 0; remaining numeric; m text;
BEGIN
  SELECT * INTO r FROM public.bank_receipts WHERE id = _receipt FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found.'; END IF;
  IF r.match_status <> 'unmatched' THEN RAISE EXCEPTION 'This receipt is already reconciled. Unmatch it first.'; END IF;
  IF jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN RAISE EXCEPTION 'Add at least one claim line.'; END IF;
  IF jsonb_array_length(_lines) > 500 THEN RAISE EXCEPTION 'A receipt can be split across at most 500 claims.'; END IF;
  IF (SELECT count(DISTINCT x->>'claim_id') FROM jsonb_array_elements(_lines) x) <> jsonb_array_length(_lines) THEN RAISE EXCEPTION 'Each claim can appear only once in a split.'; END IF;
  SELECT COALESCE(sum((x->>'amount')::numeric),0) INTO total FROM jsonb_array_elements(_lines) x;
  IF total > r.amount + 1 THEN RAISE EXCEPTION 'Allocated cash (₹%) is more than the bank credit (₹%).', total, r.amount; END IF;
  FOR l IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    amt := COALESCE((l->>'amount')::numeric, 0); tds := COALESCE((l->>'tds')::numeric, 0);
    IF amt <= 0 OR tds < 0 THEN RAISE EXCEPTION 'Every line needs a cash amount above zero and TDS of zero or more.'; END IF;
    SELECT * INTO c FROM public.claims WHERE id = (l->>'claim_id')::uuid AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND OR c.hospital_id <> r.hospital_id THEN RAISE EXCEPTION 'Every claim must belong to the same hospital as the receipt.'; END IF;
    IF c.status NOT IN ('approved','short_paid','under_processing') THEN RAISE EXCEPTION 'Claim % is %; only approved or short-paid claims can receive money.', c.claim_code, replace(c.status,'_',' '); END IF;
    IF amt + tds > public.claim_outstanding(c.approved_amount, c.settled_amount, c.tds_amount, c.adjusted_amount) + 1 THEN
      RAISE EXCEPTION 'Claim % would be overpaid: cash + TDS exceeds its outstanding balance.', c.claim_code; END IF;
    INSERT INTO public.claim_payments(organization_id, hospital_id, claim_id, amount, tds_amount, utr_number, payment_date, bank_receipt_id, created_by)
    VALUES (c.organization_id, c.hospital_id, c.id, amt, tds, r.utr_number, r.receipt_date, r.id, auth.uid());
    SELECT COALESCE(sum(amount),0), COALESCE(sum(tds_amount),0) INTO s, t FROM public.claim_payments WHERE claim_id = c.id;
    short := c.approved_amount - s - t - c.adjusted_amount;
    to_status := CASE WHEN short > 0.5 THEN 'short_paid' ELSE 'settled' END;
    IF to_status = 'short_paid' THEN n_short := n_short + 1; END IF;
    UPDATE public.claims SET settled_amount = s, tds_amount = t, payment_date = r.receipt_date, status = to_status, reconciled = true,
      last_status_at = now(), sla_process = NULL, sla_due_at = NULL, updated_by = auth.uid() WHERE id = c.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update claim %.', c.claim_code; END IF;
    IF to_status <> c.status THEN
      INSERT INTO public.claim_status_history(organization_id, hospital_id, claim_id, from_status, to_status, note, actor_id)
      VALUES (c.organization_id, c.hospital_id, c.id, c.status, to_status,
        '₹' || to_char(amt,'FM99,99,99,99,990') || ' allocated from bulk remittance' || COALESCE(' (UTR ' || r.utr_number || ')',''), auth.uid());
    END IF;
    UPDATE public.tasks SET status = 'completed', completed_at = now()
     WHERE claim_id = c.id AND task_type IN ('payment_followup','payer_followup','commitment_missed') AND status IN ('open','in_progress','waiting','escalated');
    n := n + 1;
  END LOOP;
  remaining := r.amount - total;
  m := CASE WHEN abs(remaining) < 1 THEN 'matched' ELSE 'partially_matched' END;
  UPDATE public.bank_receipts SET match_status = m, match_method = 'split', claim_id = NULL, claim_payment_id = NULL, variance = remaining,
    matched_by = auth.uid(), matched_at = now(), updated_by = auth.uid() WHERE id = r.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update this receipt.'; END IF;
  RETURN jsonb_build_object('status', m, 'claims', n, 'shortPaid', n_short, 'allocated', total, 'unallocated', remaining);
END $$;
REVOKE ALL ON FUNCTION public.split_receipt(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.split_receipt(uuid, jsonb) TO authenticated;

-- Zero-variance: close a claim's remaining gap with an explicit category
CREATE OR REPLACE FUNCTION public.resolve_claim_variance(_claim uuid, _category text, _amount numeric, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE c public.claims; gap numeric; left_after numeric; label text;
BEGIN
  IF _category NOT IN ('ppn_discount','patient_liability','write_off','disputed') THEN RAISE EXCEPTION 'Choose how this gap should be resolved.'; END IF;
  IF _reason IS NULL OR length(btrim(_reason)) < 3 THEN RAISE EXCEPTION 'Give a short reason for the record.'; END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Claim not found.'; END IF;
  IF c.status NOT IN ('short_paid','settled','closed') THEN RAISE EXCEPTION 'Only paid claims can have their remaining gap resolved.'; END IF;
  gap := public.claim_outstanding(c.approved_amount, c.settled_amount, c.tds_amount, c.adjusted_amount);
  IF gap < 1 THEN RAISE EXCEPTION 'This claim has no remaining gap.'; END IF;
  IF _amount IS NULL OR _amount <= 0 OR _amount > gap + 0.5 THEN RAISE EXCEPTION 'Amount must be between ₹1 and the remaining gap of ₹%.', gap; END IF;

  IF _category = 'disputed' THEN
    INSERT INTO public.denials(organization_id, hospital_id, claim_id, kind, category, reason, amount, owner_id, created_by)
    VALUES (c.organization_id, c.hospital_id, c.id, 'short_payment', 'tariff', _reason, _amount, c.assigned_to, auth.uid())
    ON CONFLICT (claim_id, kind) DO UPDATE SET amount = EXCLUDED.amount, reason = EXCLUDED.reason,
      status = CASE WHEN public.denials.status IN ('recovered','written_off') THEN 'open' ELSE public.denials.status END, closed_at = NULL;
    IF c.status <> 'short_paid' THEN
      UPDATE public.claims SET status = 'short_paid', last_status_at = now(), updated_by = auth.uid() WHERE id = c.id;
      IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update this claim.'; END IF;
      INSERT INTO public.claim_status_history(organization_id, hospital_id, claim_id, from_status, to_status, note, actor_id)
      VALUES (c.organization_id, c.hospital_id, c.id, c.status, 'short_paid', 'Gap ₹' || to_char(_amount,'FM99,99,99,99,990') || ' disputed with payer: ' || _reason, auth.uid());
    END IF;
    RETURN jsonb_build_object('category', _category, 'remaining', gap, 'status', 'short_paid');
  END IF;

  INSERT INTO public.claim_adjustments(organization_id, hospital_id, claim_id, category, amount, reason, created_by)
  VALUES (c.organization_id, c.hospital_id, c.id, _category, LEAST(_amount, gap), btrim(_reason), auth.uid());
  UPDATE public.claims SET adjusted_amount = adjusted_amount + LEAST(_amount, gap), updated_by = auth.uid(),
    status = CASE WHEN gap - _amount < 1 AND status = 'short_paid' THEN 'settled' ELSE status END,
    last_status_at = CASE WHEN gap - _amount < 1 AND status = 'short_paid' THEN now() ELSE last_status_at END
  WHERE id = c.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'You do not have permission to update this claim.'; END IF;
  left_after := GREATEST(gap - _amount, 0);
  label := CASE _category WHEN 'ppn_discount' THEN 'PPN / contract discount' WHEN 'patient_liability' THEN 'Moved to patient' ELSE 'Write-off' END;
  INSERT INTO public.claim_status_history(organization_id, hospital_id, claim_id, from_status, to_status, note, actor_id)
  VALUES (c.organization_id, c.hospital_id, c.id, c.status, CASE WHEN left_after < 1 AND c.status = 'short_paid' THEN 'settled' ELSE c.status END,
    label || ' ₹' || to_char(LEAST(_amount, gap),'FM99,99,99,99,990') || ': ' || btrim(_reason), auth.uid());
  IF left_after < 1 THEN
    UPDATE public.denials SET amount = GREATEST(amount - LEAST(_amount, gap), 0), status = 'written_off', closed_at = now(),
      resolution_note = COALESCE(resolution_note || ' | ', '') || label || ': ' || btrim(_reason), updated_by = auth.uid()
     WHERE claim_id = c.id AND kind = 'short_payment' AND status IN ('open','appealed','partially_recovered');
    UPDATE public.tasks SET status = 'completed', completed_at = now()
     WHERE claim_id = c.id AND task_type IN ('short_payment','payment_followup') AND status IN ('open','in_progress','waiting','escalated');
  END IF;
  RETURN jsonb_build_object('category', _category, 'remaining', left_after, 'status', CASE WHEN left_after < 1 AND c.status = 'short_paid' THEN 'settled' ELSE c.status END);
END $$;
REVOKE ALL ON FUNCTION public.resolve_claim_variance(uuid, text, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_claim_variance(uuid, text, numeric, text) TO authenticated;