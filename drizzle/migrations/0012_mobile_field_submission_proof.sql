CREATE TABLE public.claim_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
 claim_id uuid NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('hand_delivery','courier')),
 acknowledgement_ref text NOT NULL CHECK (char_length(btrim(acknowledgement_ref)) BETWEEN 2 AND 120),
 received_by text CHECK (received_by IS NULL OR char_length(btrim(received_by)) BETWEEN 2 AND 160),
 courier_name text CHECK (courier_name IS NULL OR char_length(btrim(courier_name)) BETWEEN 2 AND 120),
 submitted_at timestamptz NOT NULL,
 proof_bucket text NOT NULL DEFAULT 'claim-submission-proofs' CHECK (proof_bucket = 'claim-submission-proofs'),
 proof_path text NOT NULL UNIQUE,
 proof_mime_type text NOT NULL CHECK (proof_mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
 proof_size_bytes bigint NOT NULL CHECK (proof_size_bytes > 0 AND proof_size_bytes <= 10485760),
 original_file_name text NOT NULL CHECK (char_length(original_file_name) BETWEEN 1 AND 255),
 notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((channel = 'hand_delivery' AND received_by IS NOT NULL AND courier_name IS NULL) OR (channel = 'courier' AND courier_name IS NOT NULL)),
 CHECK (proof_path LIKE hospital_id::text || '/' || claim_id::text || '/%')
);
GRANT SELECT ON public.claim_submissions TO authenticated;
GRANT ALL ON public.claim_submissions TO service_role;
ALTER TABLE public.claim_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY claim_submissions_read ON public.claim_submissions FOR SELECT TO authenticated
USING (public.can_access_hospital((select auth.uid()), hospital_id) AND public.has_permission((select auth.uid()),'claims','VIEW'));
CREATE INDEX claim_submissions_claim_idx ON public.claim_submissions(claim_id,submitted_at DESC);
CREATE INDEX claim_submissions_hospital_idx ON public.claim_submissions(hospital_id,created_at DESC);
CREATE TRIGGER audit_claim_submissions AFTER INSERT ON public.claim_submissions FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE POLICY claim_submission_proof_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id = 'claim-submission-proofs'
 AND name ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp|pdf)$'
 AND EXISTS (
  SELECT 1 FROM public.claims c
  WHERE c.id = split_part(name,'/',2)::uuid
   AND c.hospital_id = split_part(name,'/',1)::uuid
   AND c.deleted_at IS NULL AND c.status IN ('draft','ready')
   AND public.can_access_hospital((select auth.uid()),c.hospital_id)
   AND public.has_permission((select auth.uid()),'claims','EDIT')
 )
);
CREATE POLICY claim_submission_proof_download ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id = 'claim-submission-proofs' AND EXISTS (
  SELECT 1 FROM public.claim_submissions s
  WHERE s.proof_bucket = bucket_id AND s.proof_path = name
   AND public.can_access_hospital((select auth.uid()),s.hospital_id)
   AND public.has_permission((select auth.uid()),'claims','VIEW')
 )
);
CREATE POLICY claim_submission_orphan_cleanup ON storage.objects FOR DELETE TO authenticated USING (
 bucket_id = 'claim-submission-proofs' AND owner = (select auth.uid())
 AND name ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp|pdf)$'
 AND EXISTS (
  SELECT 1 FROM public.claims c
  WHERE c.id = split_part(name,'/',2)::uuid AND c.hospital_id = split_part(name,'/',1)::uuid
   AND public.can_access_hospital((select auth.uid()),c.hospital_id)
   AND public.has_permission((select auth.uid()),'claims','EDIT')
 )
 AND NOT EXISTS (SELECT 1 FROM public.claim_submissions s WHERE s.proof_bucket = bucket_id AND s.proof_path = name)
);

CREATE OR REPLACE FUNCTION public.record_field_submission(
 _claim_id uuid,
 _channel text,
 _acknowledgement_ref text,
 _received_by text,
 _courier_name text,
 _submitted_at timestamptz,
 _external_claim_no text,
 _notes text,
 _proof_path text,
 _original_file_name text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, storage AS $$
DECLARE
 c public.claims%rowtype;
 actor_label text;
 submission_id uuid;
 settlement_hours numeric;
 actual_mime text;
 actual_size bigint;
 ref text := btrim(_acknowledgement_ref);
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a field submission.'; END IF;
 SELECT * INTO c FROM public.claims WHERE id = _claim_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Claim not found.'; END IF;
 IF NOT public.can_access_hospital(auth.uid(),c.hospital_id) OR NOT public.has_permission(auth.uid(),'claims','EDIT') THEN
  RAISE EXCEPTION 'You do not have permission to submit this claim.';
 END IF;
 IF c.status NOT IN ('draft','ready') THEN RAISE EXCEPTION 'This claim has already been submitted or is not ready for field submission.'; END IF;
 IF _channel NOT IN ('hand_delivery','courier') THEN RAISE EXCEPTION 'Choose hand delivery or courier.'; END IF;
 IF ref IS NULL OR char_length(ref) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Enter the inward or AWB reference (2–120 characters).'; END IF;
 IF _channel = 'hand_delivery' AND (_received_by IS NULL OR char_length(btrim(_received_by)) NOT BETWEEN 2 AND 160) THEN RAISE EXCEPTION 'Enter who received the hand-delivered claim.'; END IF;
 IF _channel = 'courier' AND (_courier_name IS NULL OR char_length(btrim(_courier_name)) NOT BETWEEN 2 AND 120) THEN RAISE EXCEPTION 'Enter the courier or postal service.'; END IF;
 IF _submitted_at IS NULL OR _submitted_at > now() + interval '5 minutes' THEN RAISE EXCEPTION 'Submission time cannot be in the future.'; END IF;
 IF _notes IS NOT NULL AND char_length(_notes) > 2000 THEN RAISE EXCEPTION 'Notes must be 2,000 characters or fewer.'; END IF;
 IF _original_file_name IS NULL OR char_length(_original_file_name) NOT BETWEEN 1 AND 255 THEN RAISE EXCEPTION 'Proof file name is missing or too long.'; END IF;
 IF _proof_path IS NULL OR _proof_path NOT LIKE c.hospital_id::text || '/' || c.id::text || '/%' OR _proof_path !~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp|pdf)$' THEN
  RAISE EXCEPTION 'Proof does not belong to this claim.';
 END IF;
 SELECT o.metadata->>'mimetype', NULLIF(o.metadata->>'size','')::bigint INTO actual_mime,actual_size
 FROM storage.objects o WHERE o.bucket_id='claim-submission-proofs' AND o.name=_proof_path AND o.owner=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Upload the acknowledgement proof before completing the submission.'; END IF;
 IF actual_mime NOT IN ('image/jpeg','image/png','image/webp','application/pdf') OR actual_size IS NULL OR actual_size <= 0 OR actual_size > 10485760 THEN
  RAISE EXCEPTION 'Proof must be a JPG, PNG, WebP or PDF no larger than 10 MB.';
 END IF;

 INSERT INTO public.claim_submissions(
  organization_id,hospital_id,claim_id,channel,acknowledgement_ref,received_by,courier_name,submitted_at,
  proof_path,proof_mime_type,proof_size_bytes,original_file_name,notes,created_by
 ) VALUES (
  c.organization_id,c.hospital_id,c.id,_channel,ref,
  CASE WHEN _channel='hand_delivery' THEN btrim(_received_by) ELSE NULL END,
  CASE WHEN _channel='courier' THEN btrim(_courier_name) ELSE NULL END,
  _submitted_at,_proof_path,actual_mime,actual_size,_original_file_name,NULLIF(btrim(_notes),''),auth.uid()
 ) RETURNING id INTO submission_id;

 settlement_hours := public.sla_hours('submission_settlement',c.hospital_id,NULL,NULL,1080);
 UPDATE public.claims SET
  status='submitted',document_submitted_at=(_submitted_at AT TIME ZONE 'Asia/Kolkata')::date,
  external_claim_no=COALESCE(NULLIF(btrim(_external_claim_no),''),external_claim_no),
  last_status_at=_submitted_at,sla_process='settlement',sla_due_at=now()+(settlement_hours * interval '1 hour'),updated_by=auth.uid()
 WHERE id=c.id;

 UPDATE public.tasks SET status='completed',completed_at=now(),updated_by=auth.uid()
 WHERE claim_id=c.id AND task_type='prepare_claim' AND status IN ('open','in_progress','waiting','escalated');
 SELECT full_name INTO actor_label FROM public.profiles WHERE id=auth.uid();
 INSERT INTO public.claim_status_history(organization_id,hospital_id,claim_id,from_status,to_status,note,actor_id,actor_name)
 VALUES (c.organization_id,c.hospital_id,c.id,c.status,'submitted',
  CASE WHEN _channel='hand_delivery' THEN 'Hand-delivered; inward/acknowledgement ' ELSE 'Couriered; AWB/tracking ' END || ref ||
  COALESCE('; received by ' || NULLIF(btrim(_received_by),''),'') || COALESCE('; courier ' || NULLIF(btrim(_courier_name),''),'') ||
  COALESCE('; ' || NULLIF(btrim(_notes),''),''),auth.uid(),actor_label);
 RETURN jsonb_build_object('id',submission_id,'claimId',c.id,'claimCode',c.claim_code,'status','submitted','acknowledgementRef',ref);
END $$;
REVOKE ALL ON FUNCTION public.record_field_submission(uuid,text,text,text,text,timestamptz,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_field_submission(uuid,text,text,text,text,timestamptz,text,text,text,text) TO authenticated;