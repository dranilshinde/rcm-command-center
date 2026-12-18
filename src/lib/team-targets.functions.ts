import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { METRICS, ZERO, isMonth, monthProgress, monthRange, overall, pace, rank, sumNumbers, type Numbers } from "./team-targets";

const istToday = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
const scope = z.object({ hospitalId: z.string().uuid(), month: z.string().refine(isMonth, "Choose a month.") });
const TARGET_COLS = "user_id, cash_target, settled_target, recovered_target, appeals_target, followups_target";

/** Targets and live achievement for one hospital and month. Staff see their own line; administrators and managers see the team. */
export const getTeamTargets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => scope.parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const { from, to } = monthRange(data.month);
    const [admin, perms, access] = await Promise.all([
      sb.rpc("is_hospital_admin", { _user_id: context.userId, _hospital_id: data.hospitalId }),
      sb.rpc("my_permissions"),
      sb.rpc("can_access_hospital", { _user_id: context.userId, _hospital_id: data.hospitalId }),
    ]);
    if (access.data !== true) throw new Error("You do not have access to this hospital.");
    const canEdit = admin.data === true;
    const seesTeam = canEdit || ((perms.data ?? []) as string[]).includes("users.VIEW");

    const [done, targetRows, staff, scoped] = await Promise.all([
      sb.rpc("team_achievement", { _hospital: data.hospitalId, _from: from, _to: to }),
      sb.from("team_targets").select(TARGET_COLS).eq("hospital_id", data.hospitalId).eq("month", from).limit(5000),
      seesTeam ? sb.from("user_roles").select("user_id").eq("hospital_id", data.hospitalId).limit(5000) : Promise.resolve({ data: [], error: null }),
      seesTeam ? sb.from("user_scopes").select("user_id").eq("hospital_id", data.hospitalId).limit(5000) : Promise.resolve({ data: [], error: null }),
    ]);
    if (done.error || targetRows.error) throw new Error("Could not read targets and achievement. Refresh to try again.");

    const achieved = new Map<string, Numbers>();
    let uncredited: Numbers = { ...ZERO };
    for (const r of done.data ?? []) {
      const n: Numbers = { cash: Number(r.cash ?? 0), settled: Number(r.settled ?? 0), recovered: Number(r.recovered ?? 0), appeals: Number(r.appeals ?? 0), followups: Number(r.followups ?? 0) };
      if (r.user_id) achieved.set(r.user_id, n); else uncredited = n;
    }
    const targets = new Map<string, Numbers>();
    for (const t of targetRows.data ?? []) {
      targets.set(t.user_id, { cash: Number(t.cash_target), settled: t.settled_target, recovered: Number(t.recovered_target), appeals: t.appeals_target, followups: t.followups_target });
    }
    const ids = seesTeam
      ? [...new Set([...achieved.keys(), ...targets.keys(), ...(staff.data ?? []).map((s) => s.user_id), ...(scoped.data ?? []).map((s) => s.user_id)])]
      : [context.userId];
    const names = new Map<string, { name: string; title: string | null; active: boolean }>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data: people } = await sb.from("profiles").select("id, full_name, job_title, status").in("id", ids.slice(i, i + 200));
      for (const p of people ?? []) names.set(p.id, { name: p.full_name ?? "Team member", title: p.job_title, active: p.status === "active" });
    }
    const progress = monthProgress(data.month, istToday());
    const rows = rank(ids.map((id) => {
      const t = targets.get(id) ?? { ...ZERO };
      const a = achieved.get(id) ?? { ...ZERO };
      const person = names.get(id);
      return {
        userId: id, name: person?.name ?? "Team member", title: person?.title ?? null, active: person?.active ?? false,
        targets: t, achieved: a, hasTarget: targets.has(id),
        metrics: METRICS.map((m) => ({ key: m.key, ...pace(t[m.key], a[m.key], progress.share) })),
        ...overall(t, a, progress.share),
      };
    // Hide inactive people who have neither a target nor any work this month.
    }).filter((r) => r.active || r.hasTarget || METRICS.some((m) => r.achieved[m.key] > 0)));

    return {
      rows, canEdit, seesTeam, progress,
      totals: { targets: sumNumbers(rows.map((r) => r.targets)), achieved: sumNumbers(rows.map((r) => r.achieved)) },
      uncredited: seesTeam ? uncredited : { ...ZERO },
      counts: { achieved: rows.filter((r) => r.state === "achieved").length, onTrack: rows.filter((r) => r.state === "on_track").length, lagging: rows.filter((r) => r.state === "lagging").length, none: rows.filter((r) => r.state === "none").length },
    };
  });

const amount = z.number().min(0).max(100_000_000_000);
const count = z.number().int().min(0).max(100_000);

export const saveTeamTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => scope.extend({ userId: z.string().uuid(), cash: amount, settled: count, recovered: amount, appeals: count, followups: count }).parse(d))
  .handler(async ({ context, data }) => {
    const { from } = monthRange(data.month);
    // Row-level security allows this write only for the hospital's administrators.
    const { data: saved, error } = await context.supabase.from("team_targets").upsert({
      hospital_id: data.hospitalId, user_id: data.userId, month: from, updated_by: context.userId,
      cash_target: data.cash, settled_target: data.settled, recovered_target: data.recovered, appeals_target: data.appeals, followups_target: data.followups,
    }, { onConflict: "hospital_id,month,user_id" }).select("id");
    if (error || !saved?.length) return { ok: false as const, error: "Only this hospital's administrators can set targets." };
    return { ok: true as const };
  });

/** Copies the previous month's targets into this month for people who have none yet. */
export const copyLastMonthTargets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => scope.parse(d))
  .handler(async ({ context, data }) => {
    const sb = context.supabase;
    const { from } = monthRange(data.month);
    const prev = new Date(`${from}T00:00:00Z`); prev.setUTCMonth(prev.getUTCMonth() - 1);
    const prevFrom = prev.toISOString().slice(0, 10);
    const [last, current] = await Promise.all([
      sb.from("team_targets").select(TARGET_COLS).eq("hospital_id", data.hospitalId).eq("month", prevFrom).limit(5000),
      sb.from("team_targets").select("user_id").eq("hospital_id", data.hospitalId).eq("month", from).limit(5000),
    ]);
    if (last.error || current.error) return { ok: false as const, error: "Could not read last month's targets." };
    const have = new Set((current.data ?? []).map((r) => r.user_id));
    const rows = (last.data ?? []).filter((r) => !have.has(r.user_id)).map((r) => ({ ...r, hospital_id: data.hospitalId, month: from, updated_by: context.userId }));
    if (!rows.length) return { ok: true as const, copied: 0 };
    const { data: saved, error } = await sb.from("team_targets").insert(rows).select("id");
    if (error || !saved?.length) return { ok: false as const, error: "Only this hospital's administrators can set targets." };
    return { ok: true as const, copied: saved.length };
  });
