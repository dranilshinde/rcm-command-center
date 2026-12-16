CREATE TABLE public.ai_prompt_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id uuid REFERENCES public.hospitals(id) ON DELETE CASCADE,
  feature_key text NOT NULL CHECK (feature_key IN ('denial_appeal','short_payment_dispute','scheme_query_reply')),
  house_style text NOT NULL DEFAULT '' CHECK (char_length(house_style) <= 4000),
  banned_phrases text[] NOT NULL DEFAULT '{}' CHECK (cardinality(banned_phrases) <= 40),
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_prompt_settings_scope UNIQUE NULLS NOT DISTINCT (feature_key, hospital_id)
);
CREATE INDEX ai_prompt_settings_hospital ON public.ai_prompt_settings(hospital_id);
GRANT SELECT, INSERT, UPDATE ON public.ai_prompt_settings TO authenticated;
GRANT ALL ON public.ai_prompt_settings TO service_role;
ALTER TABLE public.ai_prompt_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_prompt_settings_read ON public.ai_prompt_settings FOR SELECT TO authenticated
  USING (hospital_id IS NULL OR public.can_access_hospital((select auth.uid()), hospital_id) OR public.is_super_admin((select auth.uid())));
CREATE POLICY ai_prompt_settings_insert ON public.ai_prompt_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)));
CREATE POLICY ai_prompt_settings_update ON public.ai_prompt_settings FOR UPDATE TO authenticated
  USING (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)))
  WITH CHECK (public.is_super_admin((select auth.uid())) OR (hospital_id IS NOT NULL AND public.is_hospital_admin((select auth.uid()), hospital_id)));
CREATE TRIGGER ai_prompt_settings_updated BEFORE UPDATE ON public.ai_prompt_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();