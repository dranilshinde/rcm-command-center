-- Run against the application database as a privileged SQL session.
-- Synthetic fixtures are always rolled back; no real patient data.
BEGIN;
DO $$
DECLARE
 org uuid := gen_random_uuid(); ha uuid := gen_random_uuid(); hb uuid := gen_random_uuid();
 ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
 ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); staff uuid := gen_random_uuid(); role_id uuid := gen_random_uuid();
 pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid();
 a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid();
 c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); c4 uuid := gen_random_uuid();
 n integer; blocked boolean; r jsonb;
BEGIN
 INSERT INTO public.organizations(id,name,code,org_type) VALUES(org,'Synthetic payer test organisation','PAYER-TEST-'||org,'customer');
 INSERT INTO public.hospitals(id,organization_id,name,code) VALUES(ha,org,'Synthetic hospital A','PT-A-'||ha),(hb,org,'Synthetic hospital B','PT-B-'||hb);
 INSERT INTO public.tpas(id,organization_id,name,tpa_code) VALUES(ta,org,'Synthetic TPA A','PT-TA-'||ta),(tb,org,'Synthetic TPA B','PT-TB-'||tb);
 INSERT INTO public.profiles(id,full_name) VALUES(ua,'Synthetic payer A'),(ub,'Synthetic payer B'),(staff,'Synthetic staff');
 INSERT INTO public.roles(id,organization_id,key,name,role_level) VALUES(role_id,org,'payer-test-'||role_id,'Synthetic role','hospital');
 INSERT INTO public.user_roles(user_id,role_id,organization_id,hospital_id) VALUES(staff,role_id,org,ha);
 INSERT INTO public.patients(id,organization_id,hospital_id,full_name) VALUES(pa,org,ha,'Synthetic patient A'),(pb,org,hb,'Synthetic patient B');
 INSERT INTO public.admissions(id,organization_id,hospital_id,patient_id,admission_date,tpa_id)
 VALUES(a1,org,ha,pa,current_date,ta),(a2,org,ha,pa,current_date,tb),(a3,org,hb,pb,current_date,ta);
 INSERT INTO public.claims(id,claim_code,organization_id,hospital_id,patient_id,admission_id,claim_date,status) VALUES
  (c1,'PT-'||c1,org,ha,pa,a1,current_date,'submitted'),   -- TPA A, hospital A
  (c2,'PT-'||c2,org,ha,pa,a2,current_date,'submitted'),   -- TPA B, hospital A
  (c3,'PT-'||c3,org,hb,pb,a3,current_date,'submitted'),   -- TPA A, hospital B (no contract)
  (c4,'PT-'||c4,org,ha,pa,a1,current_date,'draft');       -- TPA A, not yet submitted
 INSERT INTO public.payer_user_assignments(user_id,tpa_id) VALUES(ua,ta),(ub,tb);

 -- No contract yet: nothing is shared.
 IF (public.payer_claims_for(ua,NULL,1)->>'total')::int <> 0 THEN RAISE EXCEPTION 'Payer saw claims without an active contract'; END IF;

 INSERT INTO public.payer_contracts(hospital_id,tpa_id,expiry_date,status) VALUES(ha,ta,current_date+365,'active');
 r := public.payer_claims_for(ua,NULL,1);
 IF (r->>'total')::int <> 1 OR (r->'rows'->0->>'claim_id')::uuid <> c1 THEN RAISE EXCEPTION 'Payer A must see only its submitted claim at the contracted hospital, got %', r; END IF;
 IF r::text ILIKE '%Synthetic patient%' THEN RAISE EXCEPTION 'Patient name leaked to payer'; END IF;
 IF (public.payer_claims_for(ub,NULL,1)->>'total')::int <> 0 THEN RAISE EXCEPTION 'Payer B saw claims without its own contract'; END IF;
 IF public.payer_can_access_claim(ua,tb,NULL,ha) THEN RAISE EXCEPTION 'Payer A reached Payer B claim'; END IF;
 IF public.payer_can_access_claim(ua,ta,NULL,hb) THEN RAISE EXCEPTION 'Payer A reached a hospital with no contract'; END IF;
 IF public.payer_can_access_claim(staff,ta,NULL,ha) THEN RAISE EXCEPTION 'Staff treated as payer'; END IF;

 -- As the signed-in payer: no table is readable, only the limited list.
 PERFORM set_config('request.jwt.claim.sub',ua::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 SELECT (SELECT count(*) FROM public.claims) + (SELECT count(*) FROM public.admissions) + (SELECT count(*) FROM public.patients)
      + (SELECT count(*) FROM public.bank_receipts) + (SELECT count(*) FROM public.claim_payments) + (SELECT count(*) FROM public.claim_adjustments)
      + (SELECT count(*) FROM public.claim_notes) + (SELECT count(*) FROM public.claim_status_history) + (SELECT count(*) FROM public.claim_submissions)
      + (SELECT count(*) FROM public.payer_contracts) + (SELECT count(*) FROM public.payer_meetings) + (SELECT count(*) FROM public.payer_commitments)
      + (SELECT count(*) FROM public.short_payment_rules) + (SELECT count(*) FROM public.denials) + (SELECT count(*) FROM public.outbound_messages)
      + (SELECT count(*) FROM public.audit_logs) + (SELECT count(*) FROM public.hospitals) + (SELECT count(*) FROM public.payer_user_assignments)
      + (SELECT count(*) FROM public.ai_prompt_settings WHERE hospital_id IS NOT NULL) INTO n;
 IF n <> 0 THEN RAISE EXCEPTION 'Payer account read % rows directly from hospital tables', n; END IF;
 IF (public.payer_claims(NULL,1)->>'total')::int <> 1 THEN RAISE EXCEPTION 'Signed-in payer list is wrong'; END IF;
 IF public.my_payer_context()->>'payer_name' <> 'Synthetic TPA A' THEN RAISE EXCEPTION 'Payer context is wrong'; END IF;
 blocked := false;
 BEGIN PERFORM public.payer_claims_for(ub,NULL,1); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Payer could ask for another account''s claims'; END IF;
 blocked := false;
 BEGIN UPDATE public.payer_user_assignments SET allowed_hospital_ids = NULL WHERE user_id = ua; GET DIAGNOSTICS n = ROW_COUNT; blocked := n = 0;
 EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Payer changed its own access'; END IF;
 RESET ROLE;

 -- Hospital list, suspension and identity separation.
 UPDATE public.payer_user_assignments SET allowed_hospital_ids = ARRAY[hb] WHERE user_id = ua;
 IF (public.payer_claims_for(ua,NULL,1)->>'total')::int <> 0 THEN RAISE EXCEPTION 'Hospital limit ignored'; END IF;
 UPDATE public.payer_user_assignments SET allowed_hospital_ids = NULL, status = 'suspended' WHERE user_id = ua;
 IF (public.payer_claims_for(ua,NULL,1)->>'total')::int <> 0 OR public.is_payer_user(ua) THEN RAISE EXCEPTION 'Suspended payer still has access'; END IF;
 blocked := false;
 BEGIN INSERT INTO public.payer_user_assignments(user_id,tpa_id) VALUES(staff,ta); EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Staff account became a payer account'; END IF;
 blocked := false;
 BEGIN INSERT INTO public.user_roles(user_id,role_id,organization_id,hospital_id) VALUES(ub,role_id,org,ha); EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Payer account was given a staff role'; END IF;
 blocked := false;
 BEGIN INSERT INTO public.user_scopes(user_id,scope_type,organization_id,hospital_id) VALUES(ub,'hospital',org,ha); EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Payer account was given hospital access'; END IF;
 blocked := false;
 BEGIN INSERT INTO public.payer_user_assignments(user_id,tpa_id,insurer_id) VALUES(gen_random_uuid(),NULL,NULL); EXCEPTION WHEN check_violation OR foreign_key_violation THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Assignment without exactly one payer was accepted'; END IF;
 RAISE EXCEPTION 'PAYER_SCOPING_CHECKS_PASSED';
END $$;
ROLLBACK;
