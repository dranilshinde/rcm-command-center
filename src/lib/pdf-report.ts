import { PDFDocument, StandardFonts, rgb, type PDFPage, type RGB } from "pdf-lib";
import { pdfSafe } from "./dossier-pages";

const RED = rgb(0.784, 0.063, 0.18);
const NAVY = rgb(0.102, 0.165, 0.369);
const GREY = rgb(0.38, 0.41, 0.47);
const LIGHT = rgb(0.96, 0.965, 0.975);
const WHITE = rgb(1, 1, 1);
const A4_PORTRAIT: [number, number] = [595.28, 841.89];
const A4_LANDSCAPE: [number, number] = [841.89, 595.28];

export type ReportMetric = { label: string; value: string; hint?: string };
export type ReportTable = { head: string[]; rows: string[][]; widths: number[]; right?: number[] };

/** Small, data-driven A4 writer. Rows are measured before drawing and never split across pages. */
export class PdfReport {
  private constructor(
    private readonly doc: PDFDocument,
    private readonly font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
    private readonly bold: Awaited<ReturnType<PDFDocument["embedFont"]>>,
    private readonly title: string,
    private readonly subtitle: string,
    private readonly width: number,
    private readonly height: number,
  ) {}

  static async create(title: string, subtitle: string, landscape = false) {
    const doc = await PDFDocument.create();
    const [width, height] = landscape ? A4_LANDSCAPE : A4_PORTRAIT;
    const report = new PdfReport(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold), title, subtitle, width, height);
    report.addPage();
    return report;
  }

  private page: PDFPage | null = null;
  private y = 0;
  private readonly margin = 36;
  private readonly bottom = 42;

  private get p() {
    if (!this.page) throw new Error("PDF page is not ready.");
    return this.page;
  }

  private draw(value: unknown, x: number, y: number, size = 9, strong = false, color: RGB = NAVY) {
    this.p.drawText(pdfSafe(value), { x, y, size, font: strong ? this.bold : this.font, color });
  }

  private wrap(value: unknown, size: number, width: number, strong = false): string[] {
    const font = strong ? this.bold : this.font;
    const lines: string[] = [];
    for (const raw of pdfSafe(value).split("\n")) {
      let line = "";
      for (const original of raw.split(/\s+/).filter(Boolean)) {
        let word = original;
        // Break a long reference or URL rather than letting it escape the page.
        while (font.widthOfTextAtSize(word, size) > width && word.length > 1) {
          let n = word.length - 1;
          while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
          const part = word.slice(0, n);
          if (line) { lines.push(line); line = ""; }
          lines.push(part);
          word = word.slice(n);
        }
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) line = candidate;
        else { if (line) lines.push(line); line = word; }
      }
      if (line) lines.push(line);
      if (!raw && !lines.length) lines.push("");
    }
    return lines.length ? lines : [""];
  }

  private addPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    const continued = this.doc.getPageCount() > 1;
    this.y = this.height - this.margin;
    this.draw("RCM BUDDY", this.margin, this.y - 8, 8, true, RED);
    this.y -= 20;
    this.draw(continued ? `${this.title} / continued` : this.title, this.margin, this.y - (continued ? 10 : 15), continued ? 10 : 15, true);
    this.y -= continued ? 20 : 27;
    if (!continued) {
      for (const line of this.wrap(this.subtitle, 8.5, this.width - 2 * this.margin)) {
        this.draw(line, this.margin, this.y - 8.5, 8.5, false, GREY);
        this.y -= 12;
      }
      this.y -= 3;
    }
    this.p.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.width - this.margin, y: this.y }, thickness: 0.7, color: RED });
    this.y -= 16;
  }

  private ensure(height: number) {
    if (this.y - height < this.bottom) this.addPage();
  }

  section(title: string) {
    this.ensure(32);
    this.y -= 3;
    this.draw(title, this.margin, this.y - 11, 11, true);
    this.y -= 21;
  }

  paragraph(value: unknown, size = 8.8, color: RGB = GREY) {
    for (const line of this.wrap(value, size, this.width - 2 * this.margin)) {
      this.ensure(size + 4);
      this.draw(line, this.margin, this.y - size, size, false, color);
      this.y -= size + 4;
    }
    this.y -= 4;
  }

  bullets(values: string[]) {
    for (const value of values) {
      const lines = this.wrap(value, 8.5, this.width - 2 * this.margin - 14);
      for (const [i, line] of lines.entries()) {
        this.ensure(13);
        if (i === 0) this.draw("•", this.margin + 2, this.y - 8.5, 8.5, false, RED);
        this.draw(line, this.margin + 14, this.y - 8.5, 8.5, false, GREY);
        this.y -= 12;
      }
    }
    this.y -= 5;
  }

  metrics(items: ReportMetric[]) {
    const columns = this.width > this.height ? 4 : 2;
    const gap = 8;
    const w = (this.width - 2 * this.margin - gap * (columns - 1)) / columns;
    for (let i = 0; i < items.length; i += columns) {
      const group = items.slice(i, i + columns);
      this.ensure(58);
      const top = this.y;
      group.forEach((item, j) => {
        const x = this.margin + j * (w + gap);
        this.p.drawRectangle({ x, y: top - 52, width: w, height: 52, color: LIGHT });
        this.draw(item.label, x + 7, top - 13, 7.2, false, GREY);
        const valueSize = this.bold.widthOfTextAtSize(pdfSafe(item.value), 12) > w - 14 ? 9 : 12;
        this.draw(item.value, x + 7, top - 30, valueSize, true);
        if (item.hint) {
          const hint = this.wrap(item.hint, 6.8, w - 14)[0] ?? "";
          this.draw(hint, x + 7, top - 44, 6.8, false, GREY);
        }
      });
      this.y -= 60;
    }
    this.y -= 3;
  }

  table({ head, rows, widths, right = [] }: ReportTable) {
    const available = this.width - 2 * this.margin;
    const total = widths.reduce((a, b) => a + b, 0);
    const cols = widths.map((w) => (w / total) * available);
    const lineHeight = 11;
    const header = () => {
      this.ensure(27);
      const top = this.y;
      this.p.drawRectangle({ x: this.margin, y: top - 22, width: available, height: 22, color: NAVY });
      head.forEach((value, i) => {
        const x = this.margin + (cols.slice(0, i).reduce((a, b) => a + b, 0));
        const text = this.wrap(value, 7.2, (cols[i] ?? 0) - 8, true)[0] ?? "";
        const tx = right.includes(i) ? x + (cols[i] ?? 0) - 4 - this.bold.widthOfTextAtSize(text, 7.2) : x + 4;
        this.draw(text, tx, top - 15, 7.2, true, WHITE);
      });
      this.y -= 22;
    };
    this.ensure(50);
    header();
    rows.forEach((row, rowIndex) => {
      const cells = row.map((value, i) => this.wrap(value, 7.8, (cols[i] ?? 0) - 8));
      const height = Math.max(...cells.map((c) => c.length), 1) * lineHeight + 8;
      if (this.y - height < this.bottom) { this.addPage(); header(); }
      const top = this.y;
      if (rowIndex % 2) this.p.drawRectangle({ x: this.margin, y: top - height, width: available, height, color: LIGHT });
      cells.forEach((lines, i) => {
        const x = this.margin + cols.slice(0, i).reduce((a, b) => a + b, 0);
        lines.forEach((line, j) => {
          const tx = right.includes(i) ? x + (cols[i] ?? 0) - 4 - this.font.widthOfTextAtSize(line, 7.8) : x + 4;
          this.draw(line, tx, top - 11 - j * lineHeight, 7.8);
        });
      });
      this.p.drawLine({ start: { x: this.margin, y: top - height }, end: { x: this.width - this.margin, y: top - height }, thickness: 0.25, color: GREY });
      this.y -= height;
    });
    this.y -= 15;
  }

  async save(footer: string) {
    const pages = this.doc.getPages();
    pages.forEach((page, i) => {
      page.drawLine({ start: { x: this.margin, y: 29 }, end: { x: this.width - this.margin, y: 29 }, thickness: 0.35, color: GREY });
      const left = this.wrap(footer, 6.8, this.width - 2 * this.margin - 70)[0] ?? "";
      page.drawText(left, { x: this.margin, y: 17, size: 6.8, font: this.font, color: GREY });
      const number = `Page ${i + 1} of ${pages.length}`;
      page.drawText(number, { x: this.width - this.margin - this.font.widthOfTextAtSize(number, 6.8), y: 17, size: 6.8, font: this.font, color: GREY });
    });
    this.doc.setTitle(this.title);
    this.doc.setAuthor("RCM Buddy");
    this.doc.setSubject(this.subtitle);
    return this.doc.save();
  }
}
