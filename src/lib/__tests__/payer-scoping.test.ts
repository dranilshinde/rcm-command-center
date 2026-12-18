import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";

// Live, read-only database checks. Behavioural fixture tests (payer A never sees payer B,
// no direct table reads, suspension, staff/payer separation) are in the adjacent
// payer-scoping.integration.sql and roll back all synthetic data.
type State = { staff_calls_rule: boolean; staff_calls_other_user: boolean; anon_calls_list: boolean; payer_policies: number; rls_on: boolean };

let state: State | undefined;
beforeAll(() => {
  const query = `SELECT
    has_function_privilege('authenticated','public.payer_can_access_claim(uuid,uuid,uuid,uuid)','EXECUTE') AS staff_calls_rule,
    has_function_privilege('authenticated','public.payer_claims_for(uuid,text,integer)','EXECUTE') AS staff_calls_other_user,
    has_function_privilege('anon','public.payer_claims(text,integer)','EXECUTE') AS anon_calls_list,
    (SELECT count(*)::int FROM pg_policies WHERE schemaname IN ('public','storage') AND tablename <> 'payer_user_assignments' AND concat(qual,' ',with_check) ~ 'payer_(can_access|user)') AS payer_policies,
    (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.payer_user_assignments'::regclass) AS rls_on`;
  const result = JSON.parse(execFileSync("lovable", ["supabase", "query", query, "--json"], { encoding: "utf8", timeout: 45_000 })) as { rows: State[] };
  state = result.rows[0];
  if (!state) throw new Error("Payer scoping database checks returned no result");
}, 60_000);

describe("payer account scoping in the database", () => {
  it("keeps the access rule and per-user list uncallable from the app", () => {
    expect(state?.staff_calls_rule).toBe(false);
    expect(state?.staff_calls_other_user).toBe(false);
  });
  it("gives signed-out visitors no payer claim list", () => {
    expect(state?.anon_calls_list).toBe(false);
  });
  it("gives payer accounts no direct table policy anywhere", () => {
    expect(state?.payer_policies).toBe(0);
    expect(state?.rls_on).toBe(true);
  });
});
