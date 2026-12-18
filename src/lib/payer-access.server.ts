// Server-only: sends the sign-in invitation for a payer account. Never import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const likeExact = (v: string) => v.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Finds the account for this email, or emails an invitation and creates it. */
export async function findOrInvitePayerUser(email: string, fullName: string, redirectTo: string): Promise<{ userId: string; invited: boolean } | null> {
  const { data: existing } = await supabaseAdmin.from("profiles").select("id").ilike("email", likeExact(email)).limit(1).maybeSingle();
  if (existing) return { userId: existing.id, invited: false };
  const { data: inv, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo });
  if (error || !inv.user) return null;
  await supabaseAdmin.rpc("bootstrap_user", { _user_id: inv.user.id, _email: email, _full_name: fullName });
  return { userId: inv.user.id, invited: true };
}
