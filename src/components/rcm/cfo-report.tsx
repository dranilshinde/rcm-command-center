import { useState } from "react";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { StatCard } from "@/components/rcm/app-shell";
import { DataTable, errMsg, td, tr } from "@/components/rcm/claims-ui";
import { Button } from "@/components/ui/button";
import { HIGH_TICKET, cfoNotes } from "@/lib/cfo-report-domain";
import type { CfoPack } from "@/lib/cfo-report.functions";
import { indianDate, inr } from "@/lib/rcm-definitions";
import { XLSX_TYPE, deliverReport, reportBlob, reportFileName } from "@/lib/report-download";

const pct = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);
const num = `${td} tnum text-right whitespace-nowrap`;
const right = (label: string) => <span key={label} className="block text-right">{label}</span>;

export function CfoReportView({ pack }: { pack: CfoPack }) {
  const { ar, billed, collected: c, payers, asOf, from, to } = pack.report;
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);

  async function download(kind: "xlsx" | "pdf") {
    setBusy(kind);
    try {
      const bytes = kind === "xlsx" ? await (await import("@/lib/cfo-report-xlsx")).buildCfoWorkbook(pack) : await (await import("@/lib/cfo-report-pdf")).buildCfoPdf(pack);
      await deliverReport(reportBlob(bytes, kind === "xlsx" ? XLSX_TYPE : undefined), reportFileName("cfo-report", pack.hospital.name, `${from}-to-${to}`, kind));
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  }

  return (
    <article className="print-report space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-semibold">{pack.hospital.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{indianDate(from)} to {indianDate(to)} · open AR as of {indianDate(asOf)}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button onClick={() => void download("xlsx")} disabled={busy !== null}><FileSpreadsheet className="h-4 w-4" />{busy === "xlsx" ? "Preparing…" : "Download Excel"}</Button>
          <Button variant="outline" onClick={() => void download("pdf")} disabled={busy !== null}><FileText className="h-4 w-4" />{busy === "pdf" ? "Preparing…" : "Download PDF"}</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button>
        </div>
      </div>

      <Cohort title="1 · Live AR" basis="Everything still owed today. The period does not change this.">
        <StatCard label="Open AR" value={inr(ar.outstanding)} hint={`${ar.count} approved claims still owed`} />
        <StatCard label="Over 90 days" value={inr(ar.over90)} hint={`${ar.over90Count} claims`} tone={ar.over90 > 0 ? "risk" : "default"} />
        <StatCard label={`Claims above ${inr(HIGH_TICKET)}`} value={inr(ar.highTicket)} hint={`${ar.highTicketCount} claims`} />
        <StatCard label="Awaiting a decision" value={inr(ar.undecidedBilled)} hint={`${ar.undecidedCount} claims, billed value · not in open AR`} />
        <div className="sm:col-span-2 xl:col-span-4">
          <DataTable head={["Age", right("Claims"), right("Open AR"), right("Share")]}>
            {ar.ageing.map((a) => <tr key={a.label} className={tr}><td className={td}>{a.label} days</td><td className={num}>{a.count}</td><td className={num}>{inr(a.amount)}</td><td className={num}>{ar.outstanding > 0 ? pct((a.amount / ar.outstanding) * 100) : "—"}</td></tr>)}
          </DataTable>
          <p className="mt-2 text-xs text-muted-foreground">{ar.openQueries === null ? "Open payer queries are hidden for your role." : `${ar.openQueries} open payer queries, ${ar.overdueQueries ?? 0} past the reply deadline.`}</p>
        </div>
      </Cohort>

      <Cohort title="2 · Billed" basis="Claims with a claim date in the period.">
        <StatCard label="Billed" value={inr(billed.billed)} hint={`${billed.count} claims submitted`} />
        <StatCard label="Approved so far" value={inr(billed.approved)} hint={`${billed.decided} claims decided`} />
        <StatCard label="Denial rate" value={pct(billed.denialRate)} hint={`${billed.denied} claims denied`} tone={billed.denied > 0 ? "warning" : "default"} />
        <StatCard label="Clean claim rate" value={pct(billed.cleanRate)} hint={billed.clean === null ? "Not available for your role" : `${billed.clean} of ${billed.decided} decided, no query or denial`} />
      </Cohort>

      <Cohort title="3 · Collected" basis="Payments dated in the period, and the claims they completed.">
        <StatCard label="Cash received" value={inr(c.cash)} hint={`${c.entries} payment entries`} tone="positive" />
        <StatCard label="TDS deducted" value={inr(c.tds)} hint="Tax credit, not cash" />
        <StatCard label="Cash realisation" value={pct(c.cashRealisation)} hint={`${inr(c.paidCash)} of ${inr(c.approved)} approved`} />
        <StatCard label="Realisation incl. TDS" value={pct(c.grossRealisation)} hint={`${c.settledCount} paid claims`} />
        <StatCard label="Unexplained shortfall" value={inr(c.leakage)} hint="After TDS and agreed adjustments" tone={c.leakage > 0 ? "risk" : "default"} />
        <StatCard label="Paid above approved" value={inr(c.excess)} hint="Kept separate from the shortfall" />
        <StatCard label="Average days to pay" value={c.averageDays === null ? "—" : c.averageDays.toFixed(1)} hint={`${c.daysSample} settled claims with both dates`} />
        <StatCard label="Unallocated bank credits" value={c.unallocatedBank === null ? "—" : inr(c.unallocatedBank)} hint={c.unallocatedBank === null ? "Not available for your role" : "Not in cash received"} />
      </Cohort>

      <section>
        <h3 className="mb-3 text-base font-semibold">Payer league</h3>
        {payers.length === 0 ? <p className="text-sm text-muted-foreground">No open AR, and no claims or payments in this period.</p> :
          <DataTable head={["Payer", ...["Open AR", "Over 90 days", "Claims", "Billed", "Approved", "Cash received", "Realised incl. TDS"].map(right)]}>
            {payers.map((p) => <tr key={p.name} className={tr}><td className={`${td} min-w-40`}>{p.name}</td><td className={num}>{inr(p.outstanding)}</td><td className={num}>{inr(p.over90)}</td><td className={num}>{p.claims}</td><td className={num}>{inr(p.billed)}</td><td className={num}>{inr(p.approved)}</td><td className={num}>{inr(p.cash)}</td><td className={num}>{pct(p.realisation)}</td></tr>)}
          </DataTable>}
      </section>

      {billed.departments.length > 0 && <section>
        <h3 className="mb-3 text-base font-semibold">Billed by department</h3>
        <DataTable head={["Department", ...["Claims", "Billed", "Approved", "Denied", "Denial rate"].map(right)]}>
          {billed.departments.map((d) => <tr key={d.name} className={tr}><td className={`${td} min-w-40`}>{d.name}</td><td className={num}>{d.claims}</td><td className={num}>{inr(d.billed)}</td><td className={num}>{inr(d.approved)}</td><td className={num}>{d.denied}</td><td className={num}>{pct(d.denialRate)}</td></tr>)}
        </DataTable>
      </section>}

      <section className="border-t pt-4">
        <h3 className="mb-2 text-sm font-semibold">Read before quoting these figures</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{cfoNotes(pack.report, inr).map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    </article>
  );
}

function Cohort({ title, basis, children }: { title: string; basis: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mb-3 text-sm text-muted-foreground">{basis}</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
    </section>
  );
}
