ALTER TABLE public.tasks ADD COLUMN query_cycle integer;
COMMENT ON COLUMN public.tasks.query_cycle IS 'Round of the payer query that opened this reply task.';
CREATE INDEX tasks_repeat_query_idx ON public.tasks (hospital_id, due_at) WHERE task_type='query' AND query_cycle>=2;

CREATE OR REPLACE FUNCTION public.set_query_cycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE prior integer; hrs integer;
BEGIN
  -- Serialize queries on one claim so two simultaneous saves count different rounds.
  PERFORM 1 FROM public.claims WHERE id = NEW.claim_id FOR UPDATE;
  SELECT count(*) INTO prior FROM public.claim_queries WHERE claim_id = NEW.claim_id;
  NEW.cycle_number := greatest(coalesce(NEW.cycle_number, 1), prior + 1, public.query_cycle_from_text(NEW.query_text));
  hrs := CASE WHEN NEW.cycle_number >= 3 THEN 12 WHEN NEW.cycle_number = 2 THEN 24 END;
  IF hrs IS NOT NULL THEN
    NEW.due_at := least(coalesce(NEW.due_at, 'infinity'::timestamptz), coalesce(NEW.raised_at, now()) + make_interval(hours => hrs));
  END IF;
  RETURN NEW;
END
$fn$;

CREATE OR REPLACE FUNCTION public.open_query_reply_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE c public.claims; ord text;
BEGIN
 SELECT * INTO c FROM public.claims WHERE id=NEW.claim_id;
 -- Guard binding before privileged side effects; callers still need the existing query INSERT policy.
 IF c.hospital_id IS DISTINCT FROM NEW.hospital_id OR c.organization_id IS DISTINCT FROM NEW.organization_id THEN
  RAISE EXCEPTION 'Query hospital does not match its claim';
 END IF;
 UPDATE public.claims SET sla_process='query_response', sla_due_at=NEW.due_at WHERE id=c.id;
 ord := NEW.cycle_number::text || CASE WHEN NEW.cycle_number%100 BETWEEN 11 AND 13 THEN 'th' WHEN NEW.cycle_number%10=1 THEN 'st' WHEN NEW.cycle_number%10=2 THEN 'nd' WHEN NEW.cycle_number%10=3 THEN 'rd' ELSE 'th' END;
 INSERT INTO public.tasks(organization_id,hospital_id,branch_id,claim_id,entity_id,title,task_type,priority,description,assigned_to,due_at,amount_at_stake,created_by,query_cycle)
 VALUES(c.organization_id,c.hospital_id,c.branch_id,c.id,c.id,
 CASE WHEN NEW.cycle_number>=2 THEN 'Reply to repeat payer query ('||ord||' query · '||CASE WHEN NEW.cycle_number>=3 THEN '12' ELSE '24' END||'h) — '||c.claim_code ELSE 'Reply to payer query — '||c.claim_code END,
 'query',CASE WHEN NEW.cycle_number>=2 THEN 'urgent' ELSE 'high' END,NEW.query_text,c.assigned_to,NEW.due_at,
 CASE WHEN c.approved_amount>0 THEN c.approved_amount ELSE c.claimed_amount END,NEW.created_by,NEW.cycle_number);
 RETURN NEW;
END
$fn$;
REVOKE EXECUTE ON FUNCTION public.open_query_reply_task() FROM public, anon, authenticated;
CREATE TRIGGER open_query_reply_task AFTER INSERT ON public.claim_queries FOR EACH ROW EXECUTE FUNCTION public.open_query_reply_task();