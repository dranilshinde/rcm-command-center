CREATE TABLE public.platform_broadcasts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 3 AND 160), body text NOT NULL CHECK(length(btrim(body)) BETWEEN 3 AND 4000), kind text NOT NULL DEFAULT 'announcement' CHECK(kind IN ('announcement','activation')), severity text NOT NULL DEFAULT 'info' CHECK(severity IN ('info','warning','critical')), target_state text, target_group_id uuid REFERENCES public.hospital_groups(id), target_role text, target_activity text NOT NULL DEFAULT 'all' CHECK(target_activity IN ('all','dormant')), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')), created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
GRANT SELECT, INSERT ON public.platform_broadcasts TO authenticated;
GRANT ALL ON public.platform_broadcasts TO service_role;
ALTER TABLE public.platform_broadcasts ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_broadcasts_read ON public.platform_broadcasts FOR SELECT TO authenticated USING ((select public.is_super_admin((select auth.uid()))));
CREATE POLICY platform_broadcasts_create ON public.platform_broadcasts FOR INSERT TO authenticated WITH CHECK ((select public.is_super_admin((select auth.uid()))) AND created_by=(select auth.uid()) AND status='draft' AND published_at IS NULL);
ALTER TABLE public.notifications ADD COLUMN broadcast_id uuid REFERENCES public.platform_broadcasts(id);
CREATE INDEX notifications_broadcast_idx ON public.notifications(broadcast_id) WHERE broadcast_id IS NOT NULL;
CREATE INDEX platform_broadcasts_created_idx ON public.platform_broadcasts(created_at DESC);
CREATE INDEX IF NOT EXISTS tower_claim_activity_idx ON public.claims(hospital_id,created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS tower_hospital_status_idx ON public.hospitals(status,state,name,id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS tower_query_due_idx ON public.claim_queries(due_at) WHERE replied_at IS NULL;
CREATE OR REPLACE FUNCTION public.platform_pulse() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Only platform Super Admins can open the command tower'; END IF;
 SELECT jsonb_build_object(
 'measured_at',now(),
 'hospitals',(SELECT count(*) FROM public.hospitals WHERE deleted_at IS NULL),
 'active',(SELECT count(*) FROM public.hospitals WHERE deleted_at IS NULL AND status='active'),
 'onboarding',(SELECT count(*) FROM public.hospitals WHERE deleted_at IS NULL AND status='onboarding'),
 'suspended',(SELECT count(*) FROM public.hospitals WHERE deleted_at IS NULL AND status='suspended'),
 'transacting',(SELECT count(*) FROM public.hospitals h WHERE h.deleted_at IS NULL AND EXISTS(SELECT 1 FROM public.claims c WHERE c.hospital_id=h.id AND c.deleted_at IS NULL AND c.created_at>=now()-interval '30 days')),
 'users',(SELECT count(*) FROM public.profiles WHERE status='active'),
 'recent_users',(SELECT count(*) FROM public.profiles WHERE status='active' AND last_active_at>=now()-interval '30 days'),
 'intake_24h',(SELECT count(*) FROM public.claims WHERE deleted_at IS NULL AND created_at>=now()-interval '24 hours'),
 'imports_failed',(SELECT count(*) FROM public.import_jobs WHERE status IN ('failed','error') AND created_at>=now()-interval '7 days'),
 'email_pending',(SELECT count(*) FROM public.email_parsed_events WHERE review_status='pending'),
 'mailbox_errors',(SELECT count(*) FROM public.mailbox_sync_settings WHERE last_run_status IN ('error','failed')),
 'mailbox_auto',(SELECT count(*) FROM public.mailbox_sync_settings WHERE auto_sync),
 'queries_overdue',(SELECT count(*) FROM public.claim_queries WHERE replied_at IS NULL AND status NOT IN ('closed','replied') AND due_at<now()),
 'queries_6h',(SELECT count(*) FROM public.claim_queries WHERE replied_at IS NULL AND status NOT IN ('closed','replied') AND due_at BETWEEN now() AND now()+interval '6 hours'),
 'receipts_unmatched',(SELECT count(*) FROM public.bank_receipts WHERE match_status='unmatched'),
 'recovery_open',(SELECT count(*) FROM public.denials WHERE status IN ('open','appealed','partially_recovered')),
 'engine',(SELECT jsonb_build_object('started_at',started_at,'finished_at',finished_at) FROM public.engine_runs ORDER BY started_at DESC LIMIT 1),
 'schemes',COALESCE((WITH candidates AS (
 SELECT c.status,c.scheme_checklist,COALESCE(CASE WHEN concat_ws(' ',i.name,t.name) ~* '\mcghs\M' THEN 'cghs' WHEN concat_ws(' ',i.name,t.name) ~* '\mechs\M' THEN 'echs' WHEN concat_ws(' ',i.name,t.name) ~* 'pm[ -]?jay|ayushman|pradhan mantri' THEN 'pmjay' END,c.scheme_checklist->>'scheme') AS scheme
 FROM public.claims c JOIN public.admissions a ON a.id=c.admission_id LEFT JOIN public.insurers i ON i.id=a.insurer_id LEFT JOIN public.tpas t ON t.id=a.tpa_id WHERE c.deleted_at IS NULL AND c.status NOT IN ('settled','closed','denied')
 ), scored AS (SELECT *,status IN ('draft','ready_for_submission') AS preparing,
 scheme_checklist->>'scheme'=scheme AND public.scheme_required_documents(scheme,scheme_checklist->>'scenario') IS NOT NULL AND COALESCE(scheme_checklist->'completed','[]'::jsonb) @> to_jsonb(public.scheme_required_documents(scheme,scheme_checklist->>'scenario')) AS ready FROM candidates WHERE scheme IN ('pmjay','cghs','echs'))
 SELECT jsonb_agg(x) FROM (SELECT scheme,count(*) AS open,count(*) FILTER(WHERE preparing AND NOT COALESCE(ready,false)) AS blocked,count(*) FILTER(WHERE preparing AND COALESCE(ready,false)) AS ready FROM scored GROUP BY scheme ORDER BY scheme) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_pulse() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.platform_pulse() TO authenticated;
CREATE OR REPLACE FUNCTION public.platform_fleet(_search text DEFAULT '',_status text DEFAULT 'all',_state text DEFAULT '',_activity text DEFAULT 'all',_page integer DEFAULT 1) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Only platform Super Admins can open the fleet'; END IF;
 IF _page<1 OR _page>100000 OR length(_search)>120 OR length(_state)>80 OR _status NOT IN ('all','active','onboarding','inactive','suspended') OR _activity NOT IN ('all','transacting','dormant') THEN RAISE EXCEPTION 'Invalid fleet filters'; END IF;
 WITH filtered AS (
 SELECT h.id,h.name,h.code,h.rohini_id,h.city,h.state,h.bed_count,h.status,g.name AS group_name,EXISTS(SELECT 1 FROM public.claims c WHERE c.hospital_id=h.id AND c.deleted_at IS NULL AND c.created_at>=now()-interval '30 days') AS transacting
 FROM public.hospitals h LEFT JOIN public.hospital_groups g ON g.id=h.hospital_group_id WHERE h.deleted_at IS NULL AND (_status='all' OR h.status=_status) AND (_state='' OR h.state ILIKE _state) AND (_search='' OR concat_ws(' ',h.name,h.code,h.rohini_id,h.city,g.name) ILIKE '%'||_search||'%')
 ), chosen AS (SELECT * FROM filtered WHERE _activity='all' OR (_activity='transacting' AND transacting) OR (_activity='dormant' AND NOT transacting))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM chosen),'rows',COALESCE((SELECT jsonb_agg(r) FROM (SELECT * FROM chosen ORDER BY name,id LIMIT 25 OFFSET (_page-1)*25) r),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_fleet(text,text,text,text,integer) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.platform_fleet(text,text,text,text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.publish_platform_broadcast(_id uuid,_confirm boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.platform_broadcasts; recipients bigint; delivered bigint;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Only platform Super Admins can publish'; END IF;
 SELECT * INTO b FROM public.platform_broadcasts WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR b.status<>'draft' THEN RAISE EXCEPTION 'Choose an unpublished draft'; END IF;
 CREATE TEMP TABLE IF NOT EXISTS tower_recipients(user_id uuid,hospital_id uuid,organization_id uuid) ON COMMIT DROP;
 DELETE FROM tower_recipients WHERE user_id IS NOT NULL;
 INSERT INTO tower_recipients SELECT DISTINCT ur.user_id,h.id,h.organization_id FROM public.hospitals h JOIN public.user_roles ur ON ur.hospital_id=h.id OR (ur.hospital_id IS NULL AND ur.organization_id=h.organization_id) JOIN public.roles r ON r.id=ur.role_id JOIN public.profiles p ON p.id=ur.user_id
 WHERE h.deleted_at IS NULL AND h.status IN ('active','onboarding') AND p.status='active' AND r.key<>'super_admin' AND (b.target_state IS NULL OR h.state=b.target_state) AND (b.target_group_id IS NULL OR h.hospital_group_id=b.target_group_id) AND (b.target_role IS NULL OR r.key=b.target_role) AND (b.target_activity='all' OR NOT EXISTS(SELECT 1 FROM public.claims c WHERE c.hospital_id=h.id AND c.deleted_at IS NULL AND c.created_at>=now()-interval '30 days'));
 SELECT count(*) INTO recipients FROM tower_recipients;
 IF NOT _confirm THEN RETURN jsonb_build_object('recipients',recipients,'published',false); END IF;
 IF recipients=0 THEN RAISE EXCEPTION 'No active hospital recipients match this audience'; END IF;
 INSERT INTO public.notifications(organization_id,hospital_id,user_id,category,title,body,severity,link_to,broadcast_id) SELECT organization_id,hospital_id,user_id,'platform',b.title,b.body,b.severity,'/notifications',b.id FROM tower_recipients;
 GET DIAGNOSTICS delivered=ROW_COUNT;
 UPDATE public.platform_broadcasts SET status='published',published_at=now() WHERE id=b.id;
 INSERT INTO public.audit_logs(actor_id,module,action,record_id,record_label,new_value) VALUES(auth.uid(),'platform','broadcast_publish',b.id,b.title,jsonb_build_object('delivered',delivered,'kind',b.kind));
 RETURN jsonb_build_object('recipients',delivered,'published',true);
END $$;
REVOKE EXECUTE ON FUNCTION public.publish_platform_broadcast(uuid,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.publish_platform_broadcast(uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.platform_broadcast_history(_page integer DEFAULT 1) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Only platform Super Admins can view broadcasts'; END IF;
 IF _page<1 OR _page>100000 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.platform_broadcasts),'rows',COALESCE((SELECT jsonb_agg(x) FROM (SELECT b.*, (SELECT count(*) FROM public.notifications n WHERE n.broadcast_id=b.id) AS delivered,(SELECT count(*) FROM public.notifications n WHERE n.broadcast_id=b.id AND n.read_at IS NOT NULL) AS read FROM public.platform_broadcasts b ORDER BY created_at DESC,id LIMIT 25 OFFSET (_page-1)*25) x),'[]'::jsonb));
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_broadcast_history(integer) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.platform_broadcast_history(integer) TO authenticated;