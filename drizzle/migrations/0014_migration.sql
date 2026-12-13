DROP POLICY claim_submission_proof_download ON storage.objects;
CREATE POLICY claim_submission_proof_download ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id = 'claim-submission-proofs' AND (
  EXISTS (
   SELECT 1 FROM public.claim_submissions s
   WHERE s.proof_bucket = bucket_id AND s.proof_path = name
    AND public.can_access_hospital((select auth.uid()),s.hospital_id)
    AND public.has_permission((select auth.uid()),'claims','VIEW')
  ) OR (
   owner = (select auth.uid())
   AND name ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp|pdf)$'
   AND EXISTS (
    SELECT 1 FROM public.claims c
    WHERE c.id = split_part(name,'/',2)::uuid AND c.hospital_id = split_part(name,'/',1)::uuid
     AND public.can_access_hospital((select auth.uid()),c.hospital_id)
     AND public.has_permission((select auth.uid()),'claims','EDIT')
   )
   AND NOT EXISTS (SELECT 1 FROM public.claim_submissions s WHERE s.proof_bucket = bucket_id AND s.proof_path = name)
  )
 )
);