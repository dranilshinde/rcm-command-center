DROP FUNCTION public.team_achievement(uuid, date, date);

-- Work done in [_from, _to) for one hospital. _by = 'recorder' credits who entered it; 'owner' credits claims.assigned_to. Runs with the caller's own access.
CREATE FUNCTION public.team_achievement(_hospital uuid, _from date, _to date, _by text DEFAULT 'recorder')
RETURNS TABLE(user_id uuid, cash numeric, settled bigint, recovered numeric, appeals bigint, followups bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH ev AS (
    SELECT p.created_by AS doer, p.claim_id, p.amount AS cash, 0 AS settled, 0::numeric AS recovered, 0 AS appeals, 0 AS followups
      FROM public.claim_payments p
     WHERE p.hospital_id = _hospital AND p.payment_date >= _from AND p.payment_date < _to
    UNION ALL
    SELECT s.actor_id, s.claim_id, 0, 1, 0, 0, 0
      FROM (SELECT DISTINCT h.actor_id, h.claim_id FROM public.claim_status_history h
             WHERE h.hospital_id = _hospital AND h.to_status = 'settled'
               AND (h.created_at AT TIME ZONE 'Asia/Kolkata')::date >= _from
               AND (h.created_at AT TIME ZONE 'Asia/Kolkata')::date < _to) s
    UNION ALL
    SELECT coalesce(d.owner_id, d.updated_by), d.claim_id, 0, 0, d.recovered_amount, 0, 0
      FROM public.denials d
     WHERE d.hospital_id = _hospital AND d.recovered_amount > 0
       AND (coalesce(d.closed_at, d.updated_at) AT TIME ZONE 'Asia/Kolkata')::date >= _from
       AND (coalesce(d.closed_at, d.updated_at) AT TIME ZONE 'Asia/Kolkata')::date < _to
    UNION ALL
    SELECT coalesce(d.owner_id, d.updated_by), d.claim_id, 0, 0, 0, 1, 0
      FROM public.denials d
     WHERE d.hospital_id = _hospital AND d.appeal_submitted_at >= _from AND d.appeal_submitted_at < _to
    UNION ALL
    SELECT f.created_by, f.claim_id, 0, 0, 0, 0, 1
      FROM public.claim_followups f
     WHERE f.hospital_id = _hospital
       AND (f.created_at AT TIME ZONE 'Asia/Kolkata')::date >= _from
       AND (f.created_at AT TIME ZONE 'Asia/Kolkata')::date < _to
  ), credited AS (
    SELECT CASE WHEN _by = 'owner' THEN c.assigned_to ELSE ev.doer END AS u, ev.*
      FROM ev LEFT JOIN public.claims c ON _by = 'owner' AND c.id = ev.claim_id
  )
  SELECT u, sum(cash), sum(settled), sum(recovered), sum(appeals), sum(followups) FROM credited GROUP BY u;
$$;
REVOKE EXECUTE ON FUNCTION public.team_achievement(uuid, date, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_achievement(uuid, date, date, text) TO authenticated, service_role;