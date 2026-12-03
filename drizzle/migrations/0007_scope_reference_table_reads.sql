DROP POLICY IF EXISTS roles_select ON public.roles;
CREATE POLICY roles_select ON public.roles FOR SELECT TO authenticated
USING (organization_id IS NULL OR public.can_access_org(auth.uid(), organization_id) OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS ml_select ON public.master_lists;
CREATE POLICY ml_select ON public.master_lists FOR SELECT TO authenticated
USING (organization_id IS NULL OR public.can_access_org(auth.uid(), organization_id) OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS rp_select ON public.role_permissions;
CREATE POLICY rp_select ON public.role_permissions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.roles r WHERE r.id = role_permissions.role_id));

DROP POLICY IF EXISTS perms_select ON public.permissions;
CREATE POLICY perms_select ON public.permissions FOR SELECT TO authenticated
USING (public.is_super_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));