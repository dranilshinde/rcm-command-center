-- Privileged SQL session; synthetic data only. The final sentinel exception rolls everything back.
BEGIN;
DO $$
DECLARE
 org uuid := gen_random_uuid(); ha uuid := gen_random_uuid(); hb uuid := gen_random_uuid();
 ta uuid := gen_random_uuid(); ua uuid := gen_random_uuid(); rid uuid;
 body jsonb; result jsonb; n int; blocked boolean;
BEGIN
 INSERT INTO public.organizations(id,name,code,org_type) VALUES(org,'Synthetic setup organisation','SETUP-'||org,'customer');
 INSERT INTO public.hospitals(id,organization_id,name,code) VALUES(ha,org,'Synthetic setup hospital A','SA-'||ha),(hb,org,'Synthetic setup hospital B','SB-'||hb);
 INSERT INTO public.tpas(id,organization_id,name,tpa_code) VALUES(ta,org,'Synthetic setup TPA','ST-'||ta);
 INSERT INTO public.profiles(id,organization_id,full_name) VALUES(ua,org,'Synthetic hospital setup admin');
 SELECT id INTO rid FROM public.roles WHERE key='hospital_admin' AND organization_id IS NULL LIMIT 1;
 IF rid IS NULL THEN RAISE EXCEPTION 'Hospital admin role missing'; END IF;
 INSERT INTO public.user_roles(user_id,role_id,organization_id,hospital_id) VALUES(ua,rid,org,ha);
 INSERT INTO public.user_scopes(user_id,scope_type,organization_id,hospital_id) VALUES(ua,'hospital',org,ha);
 body := jsonb_build_object('profile',jsonb_build_object('city','Pune','bed_count',120),
 'contracts',jsonb_build_array(jsonb_build_object('tpa_id',ta,'expiry_date','2027-12-31')),
 'contacts',jsonb_build_array(jsonb_build_object('tpa_id',ta,'level',1,'name','Synthetic Contact','email','contact@example.test')),
 'limits',jsonb_build_array(jsonb_build_object('min_amount',1800,'exclude_copay',true,'reply_days',20)),
 'targets',jsonb_build_array(jsonb_build_object('process','submission','target_hours',72)));
 PERFORM set_config('request.jwt.claim.sub',ua::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 result := public.apply_hospital_setup(ha,body);
 IF result <> '{"profile":1,"contracts":1,"contacts":1,"limits":1,"targets":1}'::jsonb THEN RAISE EXCEPTION 'Unexpected save result: %', result; END IF;
 PERFORM public.apply_hospital_setup(ha,body);
 SELECT count(*) INTO n FROM public.payer_contracts WHERE hospital_id=ha;
 IF n <> 1 THEN RAISE EXCEPTION 'Repeat upload duplicated a contract'; END IF;
 SELECT count(*) INTO n FROM public.tpa_spocs WHERE hospital_id=ha;
 IF n <> 1 THEN RAISE EXCEPTION 'Repeat upload duplicated a contact'; END IF;
 SELECT count(*) INTO n FROM public.sla_rules WHERE hospital_id=ha;
 IF n <> 1 THEN RAISE EXCEPTION 'Repeat upload duplicated an SLA'; END IF;
 SELECT count(*) INTO n FROM public.short_payment_rules WHERE hospital_id=ha;
 IF n <> 1 THEN RAISE EXCEPTION 'Repeat upload duplicated a limit'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.hospitals WHERE id=ha AND city='Pune' AND bed_count=120) THEN RAISE EXCEPTION 'Profile did not save'; END IF;
 blocked := false;
 BEGIN
  PERFORM public.apply_hospital_setup(ha,jsonb_build_object('profile',jsonb_build_object('city','Should roll back'),'contracts',jsonb_build_array(jsonb_build_object('tpa_id',ta,'expiry_date','2027-12-31','notice_days',999))));
 EXCEPTION WHEN check_violation THEN blocked := true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'Invalid contract was not blocked'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.hospitals WHERE id=ha AND city='Pune') THEN RAISE EXCEPTION 'Failed save left a partial profile change'; END IF;
 blocked := false;
 BEGIN PERFORM public.apply_hospital_setup(hb,body); EXCEPTION WHEN raise_exception THEN blocked := true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Hospital A admin changed hospital B'; END IF;
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM public.hospitals WHERE id=hb AND city IS NULL) THEN RAISE EXCEPTION 'Other hospital was changed'; END IF;
 RAISE EXCEPTION 'SETUP_CHECKS_PASSED: five sections saved, repeat-safe, atomic rollback and hospital isolation';
END $$;
ROLLBACK;
