CREATE TABLE public.tpa_reminder_settings (
  hospital_id uuid PRIMARY KEY REFERENCES public.hospitals(id) ON DELETE CASCADE,
  auto_send boolean NOT NULL DEFAULT false,
  send_days smallint[] NOT NULL DEFAULT '{1}' CHECK (send_days <@ ARRAY[1,2,3,4,5,6,7]::smallint[] AND cardinality(send_days) <= 7),
  min_days_pending integer NOT NULL DEFAULT 7 CHECK (min_days_pending BETWEEN 0 AND 365),
  cc_email text CHECK (cc_email IS NULL OR char_length(cc_email) <= 320),
  template_id uuid,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.tpa_reminder_settings TO authenticated;
GRANT ALL ON public.tpa_reminder_settings TO service_role;
ALTER TABLE public.tpa_reminder_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY tpa_reminder_settings_read ON public.tpa_reminder_settings FOR SELECT TO authenticated
  USING (public.can_access_hospital((SELECT auth.uid()), hospital_id));
CREATE POLICY tpa_reminder_settings_insert ON public.tpa_reminder_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_hospital_admin((SELECT auth.uid()), hospital_id));
CREATE POLICY tpa_reminder_settings_update ON public.tpa_reminder_settings FOR UPDATE TO authenticated
  USING (public.is_hospital_admin((SELECT auth.uid()), hospital_id))
  WITH CHECK (public.is_hospital_admin((SELECT auth.uid()), hospital_id));

CREATE TABLE public.tpa_reminder_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid NOT NULL REFERENCES public.hospitals(id),
  payer_key text NOT NULL CHECK (char_length(payer_key) <= 60),
  payer_name text NOT NULL CHECK (char_length(payer_name) <= 200),
  run_date date NOT NULL,
  recipient text NOT NULL CHECK (char_length(recipient) <= 1000),
  claim_count integer NOT NULL CHECK (claim_count >= 0),
  total_pending numeric(14,2) NOT NULL DEFAULT 0,
  csv_sha256 text NOT NULL,
  status text NOT NULL CHECK (status IN ('sending','sent','recorded','failed')),
  trigger text NOT NULL CHECK (trigger IN ('manual','scheduled')),
  error text CHECK (error IS NULL OR char_length(error) <= 500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One delivered reminder per payer per day; a failed attempt may be retried.
CREATE UNIQUE INDEX tpa_reminder_runs_once_a_day ON public.tpa_reminder_runs (hospital_id, payer_key, run_date) WHERE status IN ('sending','sent','recorded');
CREATE INDEX tpa_reminder_runs_hospital_time ON public.tpa_reminder_runs (hospital_id, created_at DESC);
GRANT SELECT ON public.tpa_reminder_runs TO authenticated;
GRANT ALL ON public.tpa_reminder_runs TO service_role;
ALTER TABLE public.tpa_reminder_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tpa_reminder_runs_read ON public.tpa_reminder_runs FOR SELECT TO authenticated
  USING (public.can_access_hospital((SELECT auth.uid()), hospital_id));

INSERT INTO public.communication_templates (hospital_id, name, category, subject, body)
VALUES (NULL, 'Pending claims summary (bulk)', 'followup',
  'Pending claims — {{hospital}} — {{claim_count}} claims, {{total_pending}}',
  E'Dear {{tpa}} team,\n\nPlease find attached the list of {{claim_count}} claims from {{hospital}} that are pending with you as on {{today}}. The total pending amount is {{total_pending}} and the oldest claim has been pending for {{oldest_days}} days.\n\nWe request you to share the current status of each claim and the expected payment date. If any document is awaited from our side, please let us know by reply to this email.\n\nRegards,\n{{sender}}\n{{hospital}}');