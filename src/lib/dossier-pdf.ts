import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SCENARIOS, SCHEMES } from "./scheme-deficiency-domain";
import { dossierIndex, type DossierInput } from "./scheme-dossier";
import { pageRanges, pdfSafe } from "./dossier-pages";

export type DossierFile = { name: string; type: string; bytes: ArrayBuffer | Uint8Array };
const A4: [number, number] = [595.28, 841.89];
const M = 42, FOOT = 34, RED = rgb(0.7, 0.15, 0.12), NAVY = rgb(0.1, 0.14, 0.25), GREY = rgb(0.45, 0.47, 0.55), GREEN = rgb(0.1, 0.5, 0.22);
const COL = { no: M, doc: M + 26, status: 400, pages: 470 };

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []; let line = "";
  for (const w of pdfSafe(text).split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) <= width) line = t; else { if (line) out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

type Ctx = { doc: PDFDocument; font: PDFFont; bold: PDFFont; page: PDFPage; y: number; pages: PDFPage[] };
function newPage(c: Ctx) { c.page = c.doc.addPage(A4); c.pages.push(c.page); c.y = A4[1] - M; }
function ensure(c: Ctx, h: number, onBreak?: () => void) { if (c.y - h < M + FOOT) { newPage(c); onBreak?.(); } }
function text(c: Ctx, s: string, x: number, size = 10, f = c.font, color = NAVY) { c.page.drawText(pdfSafe(s), { x, y: c.y, size, font: f, color }); }

/** Draws the cover + index. `ranges` null during the measuring pass. */
function drawCover(c: Ctx, d: DossierInput, rows: ReturnType<typeof dossierIndex>["rows"], missing: string[], ranges: ({ start: number; end: number } | null)[] | null) {
  newPage(c);
  text(c, "Government scheme submission dossier", M, 17, c.bold, RED); c.y -= 18;
  text(c, `${SCHEMES[d.checklist.scheme]} · ${SCENARIOS[d.checklist.scenario]}`, M, 10, c.font, GREY); c.y -= 22;
  const ready = missing.length === 0, color = ready ? GREEN : RED;
  const banner = ready ? "READY - all checklist documents verified and attached in index order." : `NOT READY - ${missing.length} mandatory document(s) missing. Do not upload to the portal.`;
  c.page.drawRectangle({ x: M, y: c.y - 8, width: A4[0] - 2 * M, height: 24, borderColor: color, borderWidth: 1 });
  text(c, banner, M + 8, 10, c.bold, color); c.y -= 34;
  text(c, "1. Claim details", M, 11, c.bold); c.y -= 16;
  const inr = (n?: number | null) => (n == null ? "-" : `Rs. ${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
  for (const [k, v] of [["Claim code", d.claimCode], ["Scheme / portal claim no.", d.externalClaimNo], ["Hospital", d.hospital], ["Payer", d.payer], ["Patient", d.patient], ["Claimed amount", inr(d.claimedAmount)], ["Approved amount", inr(d.approvedAmount)], ["Checklist last saved", d.checklist.updated_at ? new Date(d.checklist.updated_at).toLocaleString("en-IN") : "-"], ["Dossier generated", (d.generatedAt ?? new Date()).toLocaleString("en-IN")]] as const) {
    text(c, k, M, 9, c.font, GREY); text(c, String(v || "-"), M + 150, 9.5); c.y -= 14;
  }
  c.y -= 10;
  const header = () => {
    text(c, "#", COL.no, 9, c.bold); text(c, "Document", COL.doc, 9, c.bold); text(c, "Status", COL.status, 9, c.bold); text(c, "Pages", COL.pages, 9, c.bold);
    c.y -= 5; c.page.drawLine({ start: { x: M, y: c.y }, end: { x: A4[0] - M, y: c.y }, thickness: 0.8, color: NAVY }); c.y -= 13;
  };
  ensure(c, 60); text(c, "2. Document index (pages refer to this file)", M, 11, c.bold); c.y -= 18; header();
  rows.forEach((r, i) => {
    const lines = wrap(r.document, c.font, 9.5, COL.status - COL.doc - 10);
    ensure(c, lines.length * 12 + 6, header);
    const rg = ranges?.[i];
    text(c, String(r.no), COL.no, 9.5);
    lines.forEach((l, j) => c.page.drawText(l, { x: COL.doc, y: c.y - j * 12, size: 9.5, font: c.font, color: NAVY }));
    text(c, r.ready ? "Attached" : "MISSING", COL.status, 9.5, c.bold, r.ready ? GREEN : RED);
    text(c, rg ? (rg.start === rg.end ? `${rg.start}` : `${rg.start}-${rg.end}`) : "-", COL.pages, 9.5);
    c.y -= lines.length * 12 + 2;
    c.page.drawLine({ start: { x: M, y: c.y + 6 }, end: { x: A4[0] - M, y: c.y + 6 }, thickness: 0.3, color: GREY });
    c.y -= 6;
  });
  ensure(c, 90); c.y -= 8;
  for (const l of wrap("Working checklist - confirm conditional documents against current scheme guidance. This dossier is not sent to any portal.", c.font, 8.5, A4[0] - 2 * M)) { text(c, l, M, 8.5, c.font, GREY); c.y -= 11; }
  c.y -= 36;
  const w = (A4[0] - 2 * M - 40) / 3;
  ["Prepared by (submission desk)", "Verified by (MRD / billing head)", "Date & hospital seal"].forEach((s, i) => {
    const x = M + i * (w + 20);
    c.page.drawLine({ start: { x, y: c.y + 12 }, end: { x: x + w, y: c.y + 12 }, thickness: 0.8, color: NAVY });
    text(c, s, x, 8.5, c.font, GREY);
  });
}

async function cover(d: DossierInput, ranges: ({ start: number; end: number } | null)[] | null) {
  const doc = await PDFDocument.create();
  const c: Ctx = { doc, font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), page: null as unknown as PDFPage, y: 0, pages: [] };
  const { rows, missing } = dossierIndex(d.checklist);
  drawCover(c, d, rows, missing, ranges);
  return { doc, c, rows };
}

/** Builds one PDF: index pages, then each attached document in index order, with a footer on every page. */
export async function buildDossierPdf(d: DossierInput, files: Record<string, DossierFile[]>): Promise<Uint8Array> {
  const { rows } = dossierIndex(d.checklist);
  // Load sources first so page counts are known.
  const sources: { row: number; file: DossierFile; pdf?: PDFDocument; pages: number }[] = [];
  for (const [i, r] of rows.entries()) {
    if (!r.ready) continue;
    for (const f of files[r.document] ?? []) {
      if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
        let pdf: PDFDocument;
        try { pdf = await PDFDocument.load(f.bytes); } catch { throw new Error(`"${f.name}" could not be read. Remove its password or re-save it as a normal PDF.`); }
        sources.push({ row: i, file: f, pdf, pages: pdf.getPageCount() });
      } else if (/^image\/(jpe?g|png)$/.test(f.type)) sources.push({ row: i, file: f, pages: 1 });
      else throw new Error(`"${f.name}" is not a PDF, JPG or PNG.`);
    }
  }
  const counts = rows.map((_, i) => sources.filter((s) => s.row === i).reduce((a, s) => a + s.pages, 0));
  const measured = await cover(d, null);
  const coverPages = measured.c.pages.length;
  const ranges = pageRanges(coverPages, counts);
  const { doc, c } = await cover(d, ranges);
  if (c.pages.length !== coverPages) throw new Error("Index layout changed while numbering pages.");
  const docLabel: string[] = Array(coverPages).fill("Document index");
  for (const s of sources) {
    const label = `Doc ${rows[s.row]!.no}: ${rows[s.row]!.document}`;
    if (s.pdf) {
      for (const p of await doc.copyPages(s.pdf, s.pdf.getPageIndices())) { doc.addPage(p); docLabel.push(label); }
    } else {
      const img = s.file.type === "image/png" ? await doc.embedPng(s.file.bytes) : await doc.embedJpg(s.file.bytes);
      const landscape = img.width > img.height;
      const size: [number, number] = landscape ? [A4[1], A4[0]] : A4;
      const page = doc.addPage(size);
      const maxW = size[0] - 2 * M, maxH = size[1] - 2 * M - FOOT;
      const k = Math.min(maxW / img.width, maxH / img.height, 1);
      page.drawImage(img, { x: (size[0] - img.width * k) / 2, y: M + FOOT + (maxH - img.height * k) / 2, width: img.width * k, height: img.height * k });
      docLabel.push(label);
    }
  }
  const total = doc.getPageCount();
  doc.getPages().forEach((p, i) => {
    const { width } = p.getSize();
    const left = pdfSafe(`${d.claimCode} · ${docLabel[i]}`);
    const right = `Page ${i + 1} of ${total}`;
    const leftFit = (() => { let s = left; while (s.length > 3 && c.font.widthOfTextAtSize(s, 7.5) > width - 2 * M - 80) s = s.slice(0, -2); return s === left ? s : `${s.trimEnd()}...`; })();
    p.drawRectangle({ x: 0, y: 0, width, height: 22, color: rgb(1, 1, 1) });
    p.drawLine({ start: { x: M, y: 22 }, end: { x: width - M, y: 22 }, thickness: 0.4, color: GREY });
    p.drawText(leftFit, { x: M, y: 9, size: 7.5, font: c.font, color: GREY });
    p.drawText(right, { x: width - M - c.font.widthOfTextAtSize(right, 7.5), y: 9, size: 7.5, font: c.font, color: GREY });
  });
  doc.setTitle(`Submission dossier ${d.claimCode}`);
  return doc.save();
}
