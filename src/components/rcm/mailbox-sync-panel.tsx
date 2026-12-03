import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { FolderOpen, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { getMailboxSync, listMailboxFolders, saveMailboxSync } from "@/lib/email-review.functions";
import type { MailboxProvider } from "@/lib/mailbox-domain";

type Folder = { id: string; name: string };

/** Hospital admin chooses folders and hourly automatic checking for one connected mailbox. */
export function MailboxSyncPanel({ hospitalId, provider, disabled }: { hospitalId: string; provider: MailboxProvider; disabled: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["mailbox-sync", hospitalId], queryFn: () => getMailboxSync({ data: { hospitalId } }) });
  const current = data?.find((r) => r.provider === provider);
  const loadFolders = useServerFn(listMailboxFolders);
  const save = useServerFn(saveMailboxSync);
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [picked, setPicked] = useState<Folder[] | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = picked ?? current?.folders ?? [];

  async function browse() {
    setBusy(true);
    try { setFolders(await loadFolders({ data: { hospitalId, provider } })); if (!picked) setPicked(current?.folders ?? []); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not load folders."); } finally { setBusy(false); }
  }
  async function persist(autoSync: boolean, list: Folder[]) {
    setBusy(true);
    try { await save({ data: { hospitalId, provider, autoSync, folders: list } }); await qc.invalidateQueries({ queryKey: ["mailbox-sync", hospitalId] }); toast.success(autoSync ? "Hourly checking is on." : "Settings saved."); setFolders(null); setPicked(null); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save."); } finally { setBusy(false); }
  }
  const toggle = (f: Folder, on: boolean) => setPicked(on ? [...chosen.filter((x) => x.id !== f.id), f].slice(0, 10) : chosen.filter((x) => x.id !== f.id));

  return <div className="mt-4 space-y-3 border-t border-border pt-4 text-sm">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="min-w-0"><p className="font-medium">Check automatically every hour</p><p className="text-xs text-muted-foreground">New emails go to Email Review. Claims change only when staff apply them.</p></div>
      <Switch aria-label="Check automatically every hour" checked={!!current?.auto_sync} disabled={disabled || busy} onCheckedChange={(v) => void persist(v, chosen)} />
    </div>
    <div className="min-w-0"><p className="text-xs text-muted-foreground">Folders read: <span className="text-foreground">{chosen.length ? chosen.map((f) => f.name).join(", ") : "Inbox"}</span></p>
      {current?.last_run_at ? <p className={current.last_run_status === "failed" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>Last check {new Date(current.last_run_at).toLocaleString("en-IN")}: {current.last_run_summary}</p> : null}</div>
    {folders ? <div className="space-y-2">
      <ul className="max-h-56 space-y-1 overflow-auto rounded-md border border-border p-2">{folders.map((f) => <li key={f.id}><label className="flex items-center gap-2 text-xs"><Checkbox checked={chosen.some((x) => x.id === f.id)} onCheckedChange={(v) => toggle(f, v === true)} /><span className="truncate">{f.name}</span></label></li>)}</ul>
      <p className="text-xs text-muted-foreground">Pick up to 10 folders, e.g. your TPA or claims folders.</p>
      <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void persist(!!current?.auto_sync, chosen)}>Save folders</Button><Button size="sm" variant="ghost" onClick={() => { setFolders(null); setPicked(null); }}>Cancel</Button></div>
    </div> : <Button size="sm" variant="outline" disabled={disabled || busy} onClick={() => void browse()}>{busy ? <LoaderCircle className="animate-spin" /> : <FolderOpen />}Choose folders</Button>}
  </div>;
}
