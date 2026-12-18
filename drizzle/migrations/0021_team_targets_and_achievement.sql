CREATE TABLE public.team_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  month date NOT NULL CHECK (extract(day from month) = 1),
  cash_target numeric(14,2) NOT NULL DEFAULT 0 CHECK (cash_target >= 0 AND cash_target <= 100000000000),
  settled_target integer NOT NULL DEFAULT 0 CHECK (settled_target BETWEEN 0 AND 100000),
  recovered_target numeric(14,2) NOT NULL DEFAULT 0 CHECK (recovered_target >= 0 AND recovered_target <= 100000000000),
  appeals_target integer NOT NULL DEFAULT 0 CHECK (appeals_target BETWEEN 0 AND 100000),
  followups_target integer NOT NULL DEFAULT 0 CHECK (followups_target BETWEEN 0 AND 100000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT team_targets_unique UNIQUE (hospital_id, month, user_id)
);
CREATE INDEX team_targets_user_idx ON public.team_targets (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_targets TO authenticated;
GRANT ALL ON public.team_targets TO service_role;
ALTER TABLE public.team_targets ENABLE ROW LEVEL SECURITY;

CREATE POLICY team_targets_read ON public.team_targets FOR SELECT TO authenticated
  USING (user_id = (select auth.uid())
    OR public.is_hospital_admin((select auth.uid()), hospital_id)
    OR (public.can_access_hospital((select auth.uid()), hospital_id) AND (select public.has_permission((select auth.uid()), 'users', 'VIEW'))));
CREATE POLICY team_targets_insert ON public.team_targets FOR INSERT TO authenticated
  WITH CHECK (public.is_hospital_admin((select auth.uid()), hospital_id));
CREATE POLICY team_targets_update ON public.team_targets FOR UPDATE TO authenticated
  USING (public.is_hospital_admin((select auth.uid()), hospital_id))
  WITH CHECK (public.is_hospital_admin((select auth.uid()), hospital_id));
CREATE POLICY team_targets_delete ON public.team_targets FOR DELETE TO authenticated
  USING (public.is_hospital_admin((select auth.uid()), hospital_id));

CREATE TRIGGER team_targets_updated BEFORE UPDATE ON public.team_targets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Work done in [_from, _to) for one hospital, credited to the person who did it. Runs with the caller's own access.
CREATE FUNCTION public.team_achievement(_hospital uuid, _from date, _to date)
RETURNS TABLE(user_id uuid, cash numeric, settled bigint, recovered numeric, appeals bigint, followups bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH ev AS (
    SELECT p.created_by AS u, p.amount AS cash, 0 AS settled, 0::numeric AS recovered, 0 AS appeals, 0 AS followups
      FROM public.claim_payments p
     WHERE p.hospital_id = _hospital AND p.payment_date >= _from AND p.payment_date < _to
    UNION ALL
    SELECT s.actor_id, 0, 1, 0, 0, 0
      FROM (SELECT DISTINCT h.actor_id, h.claim_id FROM public.claim_status_history h
             WHERE h.hospital_id = _hospital AND h.to_status = 'settled'
               AND (h.created_at AT TIME ZONE 'Asia/Kolkata')::date >= _from
               AND (h.created_at AT TIME ZONE 'Asia/Kolkata')::date < _to) s
    UNION ALL
    SELECT coalesce(d.owner_id, d.updated_by), 0, 0, d.recovered_amount, 0, 0
      FROM public.denials d
     WHERE d.hospital_id = _hospital AND d.recovered_amount > 0
       AND (coalesce(d.closed_at, d.updated_at) AT TIME ZONE 'Asia/Kolkata')::date >= _from
       AND (coalesce(d.closed_at, d.updated_at) AT TIME ZONE 'Asia/Kolkata')::date < _to
    UNION ALL
    SELECT coalesce(d.owner_id, d.updated_by), 0, 0, 0, 1, 0
      FROM public.denials d
     WHERE d.hospital_id = _hospital AND d.appeal_submitted_at >= _from AND d.appeal_submitted_at < _to
    UNION ALL
    SELECT f.created_by, 0, 0, 0, 0, 1
      FROM public.claim_followups f
     WHERE f.hospital_id = _hospital
       AND (f.created_at AT TIME ZONE 'Asia/Kolkata')::date >= _from
       AND (f.created_at AT TIME ZONE 'Asia/Kolkata')::date < _to
  )
  SELECT ev.u, sum(ev.cash), sum(ev.settled), sum(ev.recovered), sum(ev.appeals), sum(ev.followups)
    FROM ev GROUP BY ev.u;
$$;
REVOKE EXECUTE ON FUNCTION public.team_achievement(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.team_achievement(uuid, date, date) TO authenticated, service_role;