import { useState } from "react";
import { FileStack, Download, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dossierIndex, type DossierInput } from "@/lib/scheme-dossier";
import type { DossierFile } from "@/lib/dossier-pdf";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function DossierPackager({ input, disabled }: { input: DossierInput; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number } | null>(null);
  const { rows, missing } = dossierIndex(input.checklist);
  const ready = rows.filter((r) => r.ready);
  const unattached = ready.filter((r) => !(files[r.document]?.length));

  function add(doc: string, list: FileList | null) {
    const picked = list ? Array.from(list) : []; // copy now: the input is cleared right after
    if (!picked.length) return;
    setResult(null);
    setFiles((f) => ({ ...f, [doc]: [...(f[doc] ?? []), ...picked] }));
  }
  function remove(doc: string, i: number) { setResult(null); setFiles((f) => ({ ...f, [doc]: (f[doc] ?? []).filter((_, j) => j !== i) })); }

  async function build() {
    setBusy(true);
    try {
      const { buildDossierPdf } = await import("@/lib/dossier-pdf");
      const data: Record<string, DossierFile[]> = {};
      for (const [doc, list] of Object.entries(files)) data[doc] = await Promise.all(list.map(async (f) => ({ name: f.name, type: f.type, bytes: await f.arrayBuffer() })));
      const bytes = await buildDossierPdf({ ...input, generatedAt: new Date() }, data);
      const { PDFDocument } = await import("pdf-lib");
      const pages = (await PDFDocument.load(bytes)).getPageCount();
      setResult({ blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), name: `Dossier-${input.claimCode}.pdf`, pages });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not build the dossier."); } finally { setBusy(false); }
  }

  return (
    <>
      <Button className="ml-2 mt-3" size="sm" disabled={disabled} onClick={() => setOpen(true)}><FileStack className="mr-1 size-4" />Combined PDF dossier</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Combined PDF dossier · {input.claimCode}</DialogTitle>
            <DialogDescription>Attach each verified document (PDF, JPG or PNG). Files stay on this computer — they are combined here and not uploaded anywhere.</DialogDescription>
          </DialogHeader>
          {missing.length ? <p className="rounded border border-risk/40 bg-risk/5 p-2 text-[12px] text-risk">{missing.length} document(s) are not ticked in the checklist and will be listed as MISSING in the index.</p> : null}
          <ol className="divide-y text-[13px]">
            {rows.map((r) => (
              <li key={r.document} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2">
                <div className="min-w-0">
                  <div className={r.ready ? "" : "text-muted-foreground"}>{r.no}. {r.document}</div>
                  {(files[r.document] ?? []).map((f, i) => (
                    <div key={i} className="mt-1 flex items-center gap-1 text-[12px] text-muted-foreground"><span className="truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} className="shrink-0" onClick={() => remove(r.document, i)}><X className="size-3.5" /></button></div>
                  ))}
                </div>
                {r.ready ? (
                  <label className="shrink-0 cursor-pointer self-start rounded border px-2 py-1 text-[12px] hover:bg-muted">
                    Attach<input type="file" className="sr-only" multiple accept="application/pdf,image/jpeg,image/png" aria-label={`Attach ${r.document}`} onChange={(e) => { add(r.document, e.target.files); e.target.value = ""; }} />
                  </label>
                ) : <span className="shrink-0 self-start text-[12px] font-semibold text-risk">Missing</span>}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <Button size="sm" disabled={busy || unattached.length > 0} onClick={build}>{busy ? "Combining…" : "Build dossier"}</Button>
            {result ? <Button size="sm" variant="outline" onClick={() => downloadBlob(result.blob, result.name)}><Download className="mr-1 size-4" />Download ({result.pages} pages)</Button> : null}
            {unattached.length ? <span className="text-[12px] text-muted-foreground">Attach a file for {unattached.length} more verified document(s).</span> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
