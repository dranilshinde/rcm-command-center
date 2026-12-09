ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS scheme_checklist jsonb;
CREATE OR REPLACE FUNCTION public.scheme_required_documents(_scheme text, _scenario text) RETURNS text[] LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE docs text[] := ARRAY['Beneficiary ID / card copy','Pre-auth approval or reference','Admission notes with presenting complaints','Discharge summary signed by treating doctor','Final bill with breakup'];
BEGIN
CASE _scenario
WHEN 'surgical' THEN docs := docs || ARRAY['Pre-op investigations supporting the indication','OT notes with start/end time and procedure detail','Anaesthesia record','Histopathology report (where tissue removed)','Pre-op and post-op clinical photographs'];
WHEN 'implant' THEN docs := docs || ARRAY['OT notes with start/end time','Implant invoice','Implant barcode / batch sticker','Post-op X-ray or imaging showing implant','Pre-op and post-op clinical photographs'];
WHEN 'icu' THEN docs := docs || ARRAY['Daily ICU progress notes by consultant','Vitals / GCS charts for each ICU day','ABG or key lab reports per day','Ventilator / oxygen settings sheet (if used)','Justification note for each extra ICU day'];
WHEN 'emergency' THEN docs := docs || ARRAY['Casualty / emergency card with arrival time','Vitals on arrival','Emergency justification note by treating doctor','Intimation to scheme within allowed time'];
WHEN 'medical' THEN docs := docs || ARRAY['Diagnostic reports supporting the diagnosis','Daily progress notes','Drug chart','Justification for length of stay'];
ELSE RETURN NULL;
END CASE;
IF _scheme = 'cghs' THEN docs := docs || ARRAY['CGHS card and referral / permission letter']; END IF;
IF _scheme = 'echs' THEN docs := docs || ARRAY['ECHS referral form from polyclinic']; END IF;
RETURN docs;
END $$;
CREATE OR REPLACE FUNCTION public.guard_scheme_submission() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE payer text; expected text; chosen text; docs text[]; missing text[];
BEGIN
IF TG_OP = 'UPDATE' THEN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
END IF;
IF NEW.status NOT IN ('submitted','resubmitted') THEN RETURN NEW; END IF;
SELECT concat_ws(' ', i.name, t.name) INTO payer FROM public.admissions a LEFT JOIN public.insurers i ON i.id=a.insurer_id LEFT JOIN public.tpas t ON t.id=a.tpa_id WHERE a.id=NEW.admission_id;
IF payer ~* '\mcghs\M' THEN expected := 'cghs';
ELSIF payer ~* '\mechs\M' THEN expected := 'echs';
ELSIF payer ~* 'pm[ -]?jay|ayushman|pradhan mantri' THEN expected := 'pmjay'; END IF;
chosen := COALESCE(expected, NEW.scheme_checklist->>'scheme');
IF chosen IS NULL OR chosen NOT IN ('pmjay','cghs','echs') THEN RETURN NEW; END IF;
IF NEW.scheme_checklist IS NULL OR NEW.scheme_checklist->>'scheme' IS DISTINCT FROM chosen OR jsonb_typeof(NEW.scheme_checklist->'completed') IS DISTINCT FROM 'array' THEN
RAISE EXCEPTION 'Government scheme submission blocked: save the correct scheme document checklist first.';
END IF;
docs := public.scheme_required_documents(chosen, NEW.scheme_checklist->>'scenario');
IF docs IS NULL THEN RAISE EXCEPTION 'Government scheme submission blocked: select a valid case type.'; END IF;
SELECT array_agg(d) INTO missing FROM unnest(docs) d WHERE NOT (NEW.scheme_checklist->'completed' @> jsonb_build_array(d));
IF missing IS NOT NULL THEN RAISE EXCEPTION 'Government scheme submission blocked: missing documents: %', array_to_string(missing, '; '); END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_scheme_submission BEFORE INSERT OR UPDATE OF status ON public.claims FOR EACH ROW EXECUTE FUNCTION public.guard_scheme_submission();
REVOKE ALL ON FUNCTION public.guard_scheme_submission() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.scheme_required_documents(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scheme_required_documents(text,text) TO authenticated, service_role;