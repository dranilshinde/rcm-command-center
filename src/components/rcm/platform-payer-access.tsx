import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader, StatusChip } from "@/components/rcm/app-shell";
import { errMsg } from "@/components/rcm/claims-ui";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAYER_ROLES, type PayerAccount, type PayerRole } from "@/lib/payer-access";
import { getPayerChoices, invitePayerUser, listPayerAccounts, searchPayerHospitals, updatePayerAccount } from "@/lib/payer-access.functions";

type Hospital = { id: string; name: string };
const roleLabel = (key: string) => PAYER_ROLES[key as PayerRole] ?? key;

function HospitalAccess({ value, onChange }: { value: Hospital[]; onChange: (next: Hospital[]) => void }) {
  const search = useServerFn(searchPayerHospitals);
  const [term, setTerm] = useState("");
  const { data: found = [], isFetching } = useQuery({
    queryKey: ["payer-hospital-search", term.trim()],
    queryFn: () => search({ data: { search: term } }),
    enabled: term.trim().length >= 2,
  });
  const chosen = new Set(value.map((h) => h.id));
  return (
    <div className="space-y-2">
      <Label htmlFor="payer-hospital-search">Hospital access</Label>
      <p className="text-xs text-muted-foreground">
        {value.length === 0
          ? "No hospital chosen: every hospital with an active contract with this payer."
          : "Only the hospitals below, and only while each has an active contract with this payer."}
      </p>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((h) => (
            <li key={h.id} className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 text-xs">
              {h.name}
              <button type="button" aria-label={`Remove ${h.name}`} onClick={() => onChange(value.filter((v) => v.id !== h.id))}>
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Input id="payer-hospital-search" placeholder="Type a hospital name to limit access" value={term} onChange={(e) => setTerm(e.target.value)} />
      {term.trim().length >= 2 ? (
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border text-[13px]">
          {found.filter((h) => !chosen.has(h.id)).map((h) => (
            <li key={h.id}>
              <button type="button" className="w-full px-3 py-1.5 text-left hover:bg-muted" onClick={() => { onChange([...value, { id: h.id, name: h.name }]); setTerm(""); }}>
                {h.name}{h.city ? <span className="text-muted-foreground"> · {h.city}</span> : null}
              </button>
            </li>
          ))}
          {!isFetching && found.filter((h) => !chosen.has(h.id)).length === 0 ? <li className="px-3 py-1.5 text-muted-foreground">No other hospital matches.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

function RoleSelect({ value, onChange }: { value: PayerRole; onChange: (v: PayerRole) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="payer-role">Role at the payer</Label>
      <Select value={value} onValueChange={(v) => onChange(v as PayerRole)}>
        <SelectTrigger id="payer-role"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(PAYER_ROLES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function InviteDialog({ onDone }: { onDone: () => void }) {
  const invite = useServerFn(invitePayerUser);
  const choices = useServerFn(getPayerChoices);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [payer, setPayer] = useState("");
  const [role, setRole] = useState<PayerRole>("adjudicator");
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const { data } = useQuery({ queryKey: ["payer-choices"], queryFn: () => choices(), enabled: open, staleTime: 60_000 });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const [kind, id] = payer.split(":");
    if (!id || (kind !== "tpa" && kind !== "insurer")) return void toast.error("Choose an insurer or TPA.");
    setBusy(true);
    try {
      const r = await invite({ data: { email, fullName, payerKind: kind, payerId: id, payerRole: role, hospitalIds: hospitals.map((h) => h.id), redirectTo: `${window.location.origin}/auth` } });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.invited ? "Invitation email sent and account linked." : "Existing account linked to the payer.");
      setOpen(false); setFullName(""); setEmail(""); setPayer(""); setHospitals([]);
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><UserPlus className="mr-1.5 size-4" />Invite payer user</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite payer user</DialogTitle>
          <DialogDescription>The person is linked to one insurer or TPA only and can never hold a hospital staff role.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payer-name">Full name</Label>
              <Input id="payer-name" required minLength={2} maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payer-email">Work email</Label>
              <Input id="payer-email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payer-org">Insurer or TPA</Label>
            <Select value={payer} onValueChange={setPayer}>
              <SelectTrigger id="payer-org"><SelectValue placeholder={data ? "Choose a payer" : "Loading payers…"} /></SelectTrigger>
              <SelectContent>
                {(data?.tpas ?? []).map((p) => <SelectItem key={p.id} value={`tpa:${p.id}`}>{p.name} · TPA</SelectItem>)}
                {(data?.insurers ?? []).map((p) => <SelectItem key={p.id} value={`insurer:${p.id}`}>{p.name} · Insurer</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <RoleSelect value={role} onChange={setRole} />
          <HospitalAccess value={hospitals} onChange={setHospitals} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AccessDialog({ account, onSave }: { account: PayerAccount; onSave: (change: { payerRole: PayerRole; hospitalIds: string[] }) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<PayerRole>(account.payerRole as PayerRole);
  const [hospitals, setHospitals] = useState<Hospital[]>(account.hospitals ?? []);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setRole(account.payerRole as PayerRole); setHospitals(account.hospitals ?? []); } }}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Access</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Access for {account.name}</DialogTitle>
          <DialogDescription>{account.payerName} · the payer itself cannot be changed.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <RoleSelect value={role} onChange={setRole} />
          <HospitalAccess value={hospitals} onChange={setHospitals} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={busy} onClick={async () => { setBusy(true); const ok = await onSave({ payerRole: role, hospitalIds: hospitals.map((h) => h.id) }); setBusy(false); if (ok) setOpen(false); }}>
            {busy ? "Saving…" : "Save access"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlatformPayerAccess() {
  const list = useServerFn(listPayerAccounts);
  const update = useServerFn(updatePayerAccount);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["payer-accounts"], queryFn: () => list() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payer-accounts"] });

  async function change(id: string, patch: { status?: "active" | "suspended" | "revoked"; payerRole?: PayerRole; hospitalIds?: string[] }, done: string) {
    try {
      const r = await update({ data: { id, ...patch } });
      if (!r.ok) { toast.error(r.error); return false; }
      toast.success(done);
      await refresh();
      return true;
    } catch (err) {
      toast.error(errMsg(err));
      return false;
    }
  }

  const accounts = data?.accounts ?? [];
  return (
    <div>
      <PageHeader
        title="Payer Accounts"
        description="Invite insurer and TPA users, choose the hospitals they may see, and suspend or revoke access."
        actions={<InviteDialog onDone={refresh} />}
      />
      <p className="mb-4 rounded-md border border-border bg-muted/50 px-3 py-2 text-[13px] text-muted-foreground">
        A payer user sees only its own submitted claims, and only at hospitals that hold an active contract with that payer. The payer's own claim screen is a later phase, so invited users have nothing to open yet.
      </p>
      {error ? <p role="alert" className="text-sm text-risk">{errMsg(error)}</p> : null}
      {isLoading ? <p className="text-[13px] text-muted-foreground">Loading payer accounts…</p> : null}
      {!isLoading && !error && accounts.length === 0 ? (
        <EmptyState title="No payer accounts yet" description="Invite the first insurer or TPA user to link them to their organisation." />
      ) : null}
      {accounts.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Payer</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Hospital access</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-muted-foreground">{a.email || "No email recorded"}</div>
                  </TableCell>
                  <TableCell>
                    <div>{a.payerName}</div>
                    <div className="text-xs text-muted-foreground">{a.payerKind === "tpa" ? "TPA" : "Insurer"}</div>
                  </TableCell>
                  <TableCell>{roleLabel(a.payerRole)}</TableCell>
                  <TableCell className="max-w-64 text-[13px]">
                    {a.hospitals ? a.hospitals.map((h) => h.name).join(", ") : "All contracted hospitals"}
                  </TableCell>
                  <TableCell><StatusChip status={a.status} /></TableCell>
                  <TableCell>
                    {a.status === "revoked" ? (
                      <p className="text-right text-xs text-muted-foreground">Access ended</p>
                    ) : (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <AccessDialog account={a} onSave={(c) => change(a.id, c, "Access updated.")} />
                        {a.status === "active" ? (
                          <Button size="sm" variant="outline" onClick={() => change(a.id, { status: "suspended" }, "Account suspended.")}>Suspend</Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => change(a.id, { status: "active" }, "Account restored.")}>Restore</Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button size="sm" variant="outline" className="text-risk">Revoke</Button></AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Revoke access for {a.name}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This ends access to {a.payerName} claims at once and cannot be undone. To give access again, invite the person with a different email.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Keep account</AlertDialogCancel>
                              <AlertDialogAction onClick={() => change(a.id, { status: "revoked" }, "Account revoked.")}>Revoke access</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
      {data?.capped ? <p className="mt-2 text-xs text-muted-foreground">Showing the newest 500 accounts.</p> : null}
    </div>
  );
}
