ALTER TABLE public.claim_queries ADD COLUMN cycle_number integer NOT NULL DEFAULT 1;
COMMENT ON COLUMN public.claim_queries.cycle_number IS 'Query round on this claim (1 = first). Set by set_query_cycle(); mirrors src/lib/query-escalator.ts.';

-- Keep aligned with detectCycleFromText in src/lib/query-escalator.ts
CREATE OR REPLACE FUNCTION public.query_cycle_from_text(_text text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $fn$
  SELECT CASE
    WHEN coalesce(_text,'') ~* '\y(3rd|third|4th|fourth|5th|fifth|final)\s+(query|deficiency|reminder|clarification)\y|repeated\s+deficienc|compliance\s+pending\s+again' THEN 3
    WHEN coalesce(_text,'') ~* '\y(2nd|second)\s+(query|deficiency|reminder|clarification)\y|\yre-?quer(y|ied)\y|re-?clarification|still\s+pending|(required|needed|sought)\s+again|\yre-?raised\y' THEN 2
    ELSE 1 END
$fn$;

CREATE OR REPLACE FUNCTION public.set_query_cycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE prior integer; hrs integer;
BEGIN
  SELECT count(*) INTO prior FROM public.claim_queries WHERE claim_id = NEW.claim_id;
  NEW.cycle_number := greatest(coalesce(NEW.cycle_number, 1), prior + 1, public.query_cycle_from_text(NEW.query_text));
  hrs := CASE WHEN NEW.cycle_number >= 3 THEN 12 WHEN NEW.cycle_number = 2 THEN 24 END;
  IF hrs IS NOT NULL THEN
    NEW.due_at := least(coalesce(NEW.due_at, 'infinity'::timestamptz), coalesce(NEW.raised_at, now()) + make_interval(hours => hrs));
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE EXECUTE ON FUNCTION public.set_query_cycle() FROM public, anon, authenticated;

CREATE TRIGGER set_query_cycle BEFORE INSERT ON public.claim_queries
FOR EACH ROW EXECUTE FUNCTION public.set_query_cycle();

CREATE INDEX IF NOT EXISTS claim_queries_repeat_open_idx ON public.claim_queries (hospital_id, claim_id) WHERE status = 'open' AND cycle_number >= 2;