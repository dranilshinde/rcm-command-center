import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { filingCountdown, filingOrder } from "./timely-filing";
type FilingRow = { id: string; status: string; hospital_id: string; document_submitted_at?: string | null; admissions: { discharge_date: string | null; insurer_id: string | null; tpa_id: string | null } | null };
export async function withFilingCountdown<T extends FilingRow>(sb: SupabaseClient<Database>, rows: T[], now: number) {
  const targets = new Map<string, number>();
  const result = [];
  for (const row of rows) {
    const a = row.admissions;
    const key = `${row.hospital_id}/${a?.insurer_id}/${a?.tpa_id}`;
    let hours = targets.get(key);
    if (hours === undefined) {
      const { data, error } = await sb.rpc("sla_hours", { _process: "submission", _hosp: row.hospital_id, _ins: a?.insurer_id ?? "00000000-0000-0000-0000-000000000000", _tpa: a?.tpa_id ?? "00000000-0000-0000-0000-000000000000", _default: 72 });
      if (error) throw new Error("Could not resolve the submission targets. No partial countdown was prepared.");
      hours = data; targets.set(key, hours);
    }
    result.push({ ...row, targetHours: hours, filing: filingCountdown(a?.discharge_date ?? null, hours, row.document_submitted_at ?? null, row.status, now) });
  }
  return result.sort((a, b) => filingOrder(a.filing, b.filing) || a.id.localeCompare(b.id));
}
