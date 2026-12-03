CREATE TABLE public.mailbox_sync_settings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
 provider text NOT NULL CHECK (provider IN ('google_mail','microsoft_outlook')),
 auto_sync boolean NOT NULL DEFAULT false,
 folders jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(folders)='array' AND jsonb_array_length(folders) <= 10),
 folder_watermarks jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(folder_watermarks)='object'),
 last_run_at timestamptz,
 last_run_status text CHECK (last_run_status IN ('ok','failed')),
 last_run_summary text,
 updated_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (hospital_id, provider)
);
GRANT SELECT ON public.mailbox_sync_settings TO authenticated;
GRANT ALL ON public.mailbox_sync_settings TO service_role;
ALTER TABLE public.mailbox_sync_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY mailbox_sync_settings_admin_read ON public.mailbox_sync_settings FOR SELECT TO authenticated USING (public.is_hospital_admin(auth.uid(), hospital_id));
CREATE TRIGGER mailbox_sync_settings_updated BEFORE UPDATE ON public.mailbox_sync_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX mailbox_sync_settings_auto ON public.mailbox_sync_settings(auto_sync) WHERE auto_sync;

ALTER TABLE public.inbound_emails ADD COLUMN folder_id text, ADD COLUMN folder_name text;
ALTER TABLE public.inbound_email_attachments ADD COLUMN extracted_text text, ADD COLUMN extraction_status text NOT NULL DEFAULT 'none' CHECK (extraction_status IN ('none','extracted','no_text','unsupported','failed'));
ALTER TABLE public.email_parsed_events ADD COLUMN applied_changes jsonb, ADD COLUMN confidence text NOT NULL DEFAULT 'low' CHECK (confidence IN ('low','medium','high'));
ALTER TABLE public.email_parsed_events DROP CONSTRAINT IF EXISTS email_parsed_events_event_type_check;
ALTER TABLE public.email_parsed_events ADD CONSTRAINT email_parsed_events_event_type_check CHECK (event_type IN ('query','approval','denial','settlement','acknowledgement','other'));

CREATE OR REPLACE FUNCTION public.guard_email_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF (NEW.applied_at, NEW.applied_changes) IS DISTINCT FROM (CASE WHEN TG_OP='UPDATE' THEN OLD.applied_at END, CASE WHEN TG_OP='UPDATE' THEN OLD.applied_changes END)
    AND COALESCE(current_setting('rcm.email_apply', true), '') <> 'on' THEN
   RAISE EXCEPTION 'Claim changes from email are applied only through the reviewed apply action'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.review_status <> 'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN RAISE EXCEPTION 'Every proposed event must await staff confirmation'; END IF;
 ELSE
  IF OLD.review_status <> 'pending' THEN RAISE EXCEPTION 'A completed review is immutable'; END IF;
  IF (NEW.id,NEW.hospital_id,NEW.organization_id,NEW.email_id,NEW.event_key,NEW.event_type,NEW.proposed_changes,NEW.evidence_text,NEW.parser_version,NEW.match_id,NEW.claim_id,NEW.confidence) IS DISTINCT FROM (OLD.id,OLD.hospital_id,OLD.organization_id,OLD.email_id,OLD.event_key,OLD.event_type,OLD.proposed_changes,OLD.evidence_text,OLD.parser_version,OLD.match_id,OLD.claim_id,OLD.confidence) THEN RAISE EXCEPTION 'Review cannot change the source evidence'; END IF;
  IF NEW.review_status <> 'pending' THEN
   IF NOT public.email_queue_access(NEW.hospital_id,'VIEW') OR NOT public.email_queue_access(NEW.hospital_id,'EDIT') THEN RAISE EXCEPTION 'An authorised hospital staff member must confirm or reject this event'; END IF;
   IF NEW.review_status='confirmed' AND (NEW.match_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.claims c WHERE c.id=NEW.claim_id AND c.hospital_id=NEW.hospital_id AND c.deleted_at IS NULL)) THEN RAISE EXCEPTION 'Confirm an exact same-hospital claim match first'; END IF;
   NEW.reviewed_by:=auth.uid(); NEW.reviewed_at:=now();
  ELSE
   NEW.reviewed_by:=NULL; NEW.reviewed_at:=NULL;
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_email_review() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_email_event(_event uuid, _changes jsonb, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
 e public.email_parsed_events; c public.claims; em public.inbound_emails;
 new_status text; amt numeric; qtext text; qdue timestamptz; applied jsonb := '{}'::jsonb; who text; body text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF jsonb_typeof(_changes) <> 'object' THEN RAISE EXCEPTION 'Changes must be an object'; END IF;
 SELECT * INTO e FROM public.email_parsed_events WHERE id=_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Email event not found'; END IF;
 IF NOT public.email_queue_access(e.hospital_id,'VIEW') OR NOT public.email_queue_access(e.hospital_id,'EDIT') THEN RAISE EXCEPTION 'You need edit access to claims in this hospital'; END IF;
 IF e.review_status <> 'pending' THEN RAISE EXCEPTION 'This email was already reviewed'; END IF;
 IF e.claim_id IS NULL THEN RAISE EXCEPTION 'Only an email matched to a claim can be applied'; END IF;
 SELECT * INTO c FROM public.claims WHERE id=e.claim_id AND hospital_id=e.hospital_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'The matched claim no longer exists'; END IF;
 SELECT * INTO em FROM public.inbound_emails WHERE id=e.email_id;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(_changes) k WHERE k NOT IN ('status','approved_amount','query_text','query_due_at')) THEN RAISE EXCEPTION 'Unsupported change from email'; END IF;

 new_status := NULLIF(_changes->>'status','');
 IF new_status IS NOT NULL THEN
  IF new_status NOT IN ('under_processing','query','approved','partially_rejected','denied') THEN RAISE EXCEPTION 'Email can move a claim only to under processing, query, approved, partially rejected or denied'; END IF;
  IF c.status IN ('settled','closed','short_paid') THEN RAISE EXCEPTION 'Paid, settled or closed claims cannot change status from email'; END IF;
  IF new_status = c.status THEN new_status := NULL; END IF;
 END IF;
 IF _changes ? 'approved_amount' AND jsonb_typeof(_changes->'approved_amount') <> 'null' THEN
  amt := (_changes->>'approved_amount')::numeric;
  IF amt < 0 OR amt > c.claimed_amount THEN RAISE EXCEPTION 'Approved amount must be between 0 and the claimed amount'; END IF;
  IF amt < c.settled_amount + c.tds_amount THEN RAISE EXCEPTION 'Approved amount cannot be below money already received'; END IF;
  IF amt = c.approved_amount THEN amt := NULL; END IF;
 END IF;
 qtext := NULLIF(btrim(COALESCE(_changes->>'query_text','')),'');
 IF qtext IS NOT NULL AND length(qtext) > 4000 THEN RAISE EXCEPTION 'Query text is too long'; END IF;
 qdue := NULLIF(_changes->>'query_due_at','')::timestamptz;

 IF new_status IS NOT NULL OR amt IS NOT NULL THEN
  UPDATE public.claims SET status=COALESCE(new_status,status), approved_amount=COALESCE(amt,approved_amount),
   last_status_at = CASE WHEN new_status IS NOT NULL THEN now() ELSE last_status_at END, updated_by=auth.uid() WHERE id=c.id;
  IF new_status IS NOT NULL THEN
   INSERT INTO public.claim_status_history(organization_id,hospital_id,claim_id,from_status,to_status,note,actor_id)
   VALUES (c.organization_id,c.hospital_id,c.id,c.status,new_status,'Applied from payer email: '||left(COALESCE(em.subject,''),200),auth.uid());
   applied := applied || jsonb_build_object('status', jsonb_build_object('from',c.status,'to',new_status));
  END IF;
  IF amt IS NOT NULL THEN applied := applied || jsonb_build_object('approved_amount', jsonb_build_object('from',c.approved_amount,'to',amt)); END IF;
 END IF;
 IF qtext IS NOT NULL THEN
  INSERT INTO public.claim_queries(organization_id,hospital_id,claim_id,query_text,due_at,created_by,updated_by)
  VALUES (c.organization_id,c.hospital_id,c.id,qtext,qdue,auth.uid(),auth.uid());
  applied := applied || jsonb_build_object('query', jsonb_build_object('text',left(qtext,300),'due_at',qdue));
 END IF;

 SELECT full_name INTO who FROM public.profiles WHERE id=auth.uid();
 body := 'Payer email reviewed and applied: "' || left(COALESCE(em.subject,'(no subject)'),200) || '" from ' || COALESCE(em.sender_email,'unknown')
   || CASE WHEN applied = '{}'::jsonb THEN ' — recorded on timeline, no claim fields changed.' ELSE ' — changes: ' || applied::text END
   || COALESCE(E'\nReviewer note: ' || NULLIF(btrim(_note),''), '');
 INSERT INTO public.claim_notes(organization_id,hospital_id,claim_id,body,author_id,author_name) VALUES (c.organization_id,c.hospital_id,c.id,body,auth.uid(),COALESCE(who,'Staff'));

 INSERT INTO public.audit_logs(organization_id,hospital_id,actor_id,module,action,record_id,record_label,old_value,new_value)
 VALUES (c.organization_id,c.hospital_id,auth.uid(),'claims','email_apply',c.id,c.claim_code,
   jsonb_build_object('status',c.status,'approved_amount',c.approved_amount), jsonb_build_object('email_event',e.id,'email_id',e.email_id,'applied',applied));

 PERFORM set_config('rcm.email_apply','on',true);
 UPDATE public.email_parsed_events SET review_status='confirmed', review_note=NULLIF(btrim(COALESCE(_note,'')),''), applied_at=now(), applied_changes=applied WHERE id=e.id;
 PERFORM set_config('rcm.email_apply','off',true);
 RETURN applied;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_email_event(uuid,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_email_event(uuid,jsonb,text) TO authenticated, service_role;
COMMENT ON COLUMN public.email_parsed_events.applied_at IS 'Set only by apply_email_event after an authorised staff review.';