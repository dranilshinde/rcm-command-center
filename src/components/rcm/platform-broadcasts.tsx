import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Bell, Send, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { PageHeader, EmptyState } from "./app-shell";
import { broadcastGroupsQuery, broadcastHistoryQuery } from "@/lib/platform-admin.queries";
import { publishBroadcast, saveBroadcastDraft } from "@/lib/platform-admin.functions";
import { broadcastDraft } from "@/lib/platform-admin";

export function PlatformBroadcasts() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ id: string; recipients: number } | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [state, setState] = useState("");
  const [group, setGroup] = useState("");
  const [role, setRole] = useState("");
  const [kind, setKind] = useState<"announcement" | "activation">("announcement");
  const [severity, setSeverity] = useState<"info" | "warning" | "critical">("info");
  const [groupSearch, setGroupSearch] = useState("");
  const { data: groups } = useQuery({ ...broadcastGroupsQuery(groupSearch), enabled: open });
  const { data, error, isFetching } = useQuery(broadcastHistoryQuery(page));
  const qc = useQueryClient();
  const save = useServerFn(saveBroadcastDraft);
  const publish = useServerFn(publishBroadcast);
  async function draft() {
    setBusy(true);
    try {
      const input = broadcastDraft.parse({
        title,
        body,
        kind,
        severity,
        target_state: state || null,
        target_group_id: group || null,
        target_role: role || null,
        target_activity: kind === "activation" ? "dormant" : "all",
      });
      await save({ data: input });
      setOpen(false);
      setTitle("");
      setBody("");
      toast.success("Draft saved. Preview the audience before publishing.");
      await qc.invalidateQueries({ queryKey: ["platform-broadcasts"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Draft could not be saved.");
    } finally {
      setBusy(false);
    }
  }
  async function previewAudience(id: string) {
    setBusy(true);
    try {
      const result = await publish({ data: { id, confirm: false } });
      setPreview({ id, recipients: result.recipients });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Audience could not be loaded.");
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!preview) return;
    setBusy(true);
    try {
      const result = await publish({ data: { id: preview.id, confirm: true } });
      toast.success(`Published to ${result.recipients} hospital inboxes.`);
      setPreview(null);
      await qc.invalidateQueries({ queryKey: ["platform-broadcasts"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Publishing failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <PageHeader
        title="Broadcasts & Marketing"
        description="Hospital advisories, circulars and adoption campaigns · In-app delivery"
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Bell />
            New broadcast
          </Button>
        }
      />
      <div className="mb-5 border-y border-border py-3 text-[12px] text-muted-foreground">
        Activation campaigns target active/onboarding hospitals with no new claims in 30 days.
        Audience previews count user–hospital inboxes, not unique people.
      </div>
      {error ? (
        <EmptyState title="Broadcasts could not be loaded" description={error.message} />
      ) : data?.rows.length ? (
        <div className="divide-y divide-border border-y border-border">
          {data.rows.map((b) => (
            <article key={b.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase text-primary">
                    {b.kind} · {b.status} · {b.severity}
                  </span>
                  <h2 className="mt-1 break-words text-sm font-semibold">{b.title}</h2>
                  <p className="mt-2 whitespace-pre-wrap break-words text-[13px] text-muted-foreground">
                    {b.body}
                  </p>
                  <p className="mt-3 text-[11px] text-muted-foreground">
                    {b.target_state ?? "All states"} · {b.target_role ?? "All hospital roles"} ·{" "}
                    {b.target_activity === "dormant" ? "No new claims in 30 days" : "All activity"}{" "}
                    · {new Date(b.created_at).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  {b.status === "draft" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => previewAudience(b.id)}
                    >
                      <Send />
                      Preview audience
                    </Button>
                  ) : (
                    <>
                      <p className="tnum text-sm font-semibold">{b.delivered} delivered</p>
                      <p className="tnum mt-1 text-[12px] text-muted-foreground">
                        {b.read} marked read
                      </p>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No broadcasts yet"
          description="Create a hospital advisory or activation campaign."
        />
      )}
      <div className="mt-4 flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1 || isFetching}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-[12px]">
          Page {page} of {Math.max(1, Math.ceil((data?.total ?? 0) / 25))}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page * 25 >= (data?.total ?? 0) || isFetching}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
      <p className="mt-5 text-[12px] text-muted-foreground">
        Email, SMS, WhatsApp, scheduled campaigns and dashboard banners are later phase. Published
        inbox messages cannot be changed.
      </p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New broadcast</DialogTitle>
            <DialogDescription>
              Save a draft, review its hospital audience, then publish.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="broadcast-kind">Type</Label>
              <select
                id="broadcast-kind"
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value === "activation" ? "activation" : "announcement")
                }
              >
                <option value="announcement">Announcement / advisory</option>
                <option value="activation">Activation campaign · dormant hospitals</option>
              </select>
            </div>
            <div>
              <Label htmlFor="broadcast-title">Title</Label>
              <Input
                id="broadcast-title"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="broadcast-body">Message</Label>
              <Textarea
                id="broadcast-body"
                maxLength={4000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="broadcast-state">State (optional)</Label>
                <Input
                  id="broadcast-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Exact state name"
                />
              </div>
              <div>
                <Label htmlFor="broadcast-role">Role (optional)</Label>
                <select
                  id="broadcast-role"
                  className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="">All hospital roles</option>
                  <option value="hospital_admin">Hospital Admin</option>
                  <option value="rcm_head">RCM Head</option>
                  <option value="cfo">CFO</option>
                  <option value="finance_head">Finance Head</option>
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="broadcast-group-search">Hospital group (optional)</Label>
              <Input
                id="broadcast-group-search"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Find a hospital group"
              />
              <select
                aria-label="Target hospital group"
                className="mt-2 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
              >
                <option value="">All groups</option>
                {groups?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="broadcast-severity">Priority</Label>
              <select
                id="broadcast-severity"
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={severity}
                onChange={(e) => setSeverity(broadcastDraft.shape.severity.parse(e.target.value))}
              >
                <option value="info">Information</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={busy || title.trim().length < 3 || body.trim().length < 3}
              onClick={draft}
            >
              <Save />
              {busy ? "Saving…" : "Save draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!preview}
        onOpenChange={(v) => {
          if (!v) setPreview(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish broadcast?</DialogTitle>
            <DialogDescription>
              {preview?.recipients ?? 0} matching user–hospital inboxes. Only active users in
              active/onboarding hospitals are included. The audience is checked again when
              publishing.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button disabled={busy || !preview?.recipients} onClick={send}>
              <Send />
              {busy ? "Publishing…" : "Publish to inboxes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
