CREATE TABLE public.communication_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('followup','query','payment','escalation','general')),
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject) <= 200),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 6000),
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX communication_templates_hospital ON public.communication_templates(hospital_id, name);
GRANT SELECT, INSERT, UPDATE ON public.communication_templates TO authenticated;
GRANT ALL ON public.communication_templates TO service_role;
ALTER TABLE public.communication_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY communication_templates_read ON public.communication_templates FOR SELECT TO authenticated
  USING (hospital_id IS NULL OR public.can_access_hospital((select auth.uid()), hospital_id));
CREATE POLICY communication_templates_insert ON public.communication_templates FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)));
CREATE POLICY communication_templates_update ON public.communication_templates FOR UPDATE TO authenticated
  USING (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)))
  WITH CHECK (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)));
CREATE TRIGGER communication_templates_updated BEFORE UPDATE ON public.communication_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.communication_templates (hospital_id, name, category, subject, body) VALUES
(NULL, 'Pending claim follow-up', 'followup', 'Pending claim {{claim}} — {{hospital}}',
E'Dear Team {{tpa}},\n\nThis is a follow-up on claim {{claim}} (your reference {{payer_claim_no}}) submitted by {{hospital}} on {{submitted_on}}.\n\nApproved amount: {{approved}}\nOutstanding: {{outstanding}}\nPending for: {{days}} days\n\nKindly share the current status and the expected payment date.\n\nRegards,\n{{sender}}\n{{hospital}}'),
(NULL, 'Query reply reminder', 'query', 'Query reply submitted — claim {{claim}}',
E'Dear Team {{tpa}},\n\nThe reply and supporting documents for the query raised on claim {{claim}} (your reference {{payer_claim_no}}) have been submitted by {{hospital}}.\n\nKindly confirm receipt and process the claim at the earliest.\n\nRegards,\n{{sender}}\n{{hospital}}'),
(NULL, 'Payment confirmation request', 'payment', 'Payment details requested — claim {{claim}}',
E'Dear Team {{tpa}},\n\nClaim {{claim}} (your reference {{payer_claim_no}}) shows an approved amount of {{approved}}, of which {{outstanding}} is yet to be received by {{hospital}}.\n\nPlease share the UTR number, payment date and deduction break-up, if payment has been released.\n\nRegards,\n{{sender}}\n{{hospital}}'),
(NULL, 'Escalation for overdue claim', 'escalation', 'Escalation: claim {{claim}} pending {{days}} days',
E'Dear Sir/Madam,\n\nDespite earlier follow-ups, claim {{claim}} (your reference {{payer_claim_no}}) of {{hospital}} remains unpaid for {{days}} days. Outstanding amount: {{outstanding}}.\n\nWe request your intervention for settlement within 7 working days.\n\nRegards,\n{{sender}}\n{{hospital}}');

CREATE TABLE public.outbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  claim_id uuid,
  claim_code text CHECK (claim_code IS NULL OR char_length(claim_code) <= 80),
  template_id uuid,
  template_name text CHECK (template_name IS NULL OR char_length(template_name) <= 120),
  channel text NOT NULL CHECK (channel IN ('email','whatsapp','phone','portal','letter')),
  recipient text NOT NULL CHECK (char_length(btrim(recipient)) BETWEEN 2 AND 320),
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject) <= 300),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 8000),
  body_sha256 text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbound_messages_hospital_time ON public.outbound_messages(hospital_id, created_at DESC, id);
CREATE INDEX outbound_messages_claim ON public.outbound_messages(claim_id) WHERE claim_id IS NOT NULL;
GRANT SELECT, INSERT ON public.outbound_messages TO authenticated;
GRANT SELECT, INSERT ON public.outbound_messages TO service_role;
ALTER TABLE public.outbound_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY outbound_messages_read ON public.outbound_messages FOR SELECT TO authenticated
  USING (public.can_access_hospital((select auth.uid()), hospital_id));
CREATE POLICY outbound_messages_insert ON public.outbound_messages FOR INSERT TO authenticated
  WITH CHECK (public.can_access_hospital((select auth.uid()), hospital_id) AND created_by = (select auth.uid()));

CREATE FUNCTION public.outbound_messages_seal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Outbound message log entries cannot be changed or deleted';
  END IF;
  IF auth.uid() IS NOT NULL THEN NEW.created_by := auth.uid(); END IF;
  NEW.created_at := now();
  SELECT h.organization_id INTO NEW.organization_id FROM public.hospitals h WHERE h.id = NEW.hospital_id;
  IF NEW.claim_id IS NOT NULL THEN
    SELECT c.claim_code INTO NEW.claim_code FROM public.claims c WHERE c.id = NEW.claim_id AND c.hospital_id = NEW.hospital_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim does not belong to this hospital'; END IF;
  END IF;
  NEW.body_sha256 := encode(sha256(convert_to(NEW.channel || E'\n' || NEW.recipient || E'\n' || NEW.subject || E'\n' || NEW.body, 'UTF8')), 'hex');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.outbound_messages_seal() FROM public, anon, authenticated;
CREATE TRIGGER outbound_messages_seal_insert BEFORE INSERT ON public.outbound_messages FOR EACH ROW EXECUTE FUNCTION public.outbound_messages_seal();
CREATE TRIGGER outbound_messages_no_change BEFORE UPDATE OR DELETE ON public.outbound_messages FOR EACH ROW EXECUTE FUNCTION public.outbound_messages_seal();