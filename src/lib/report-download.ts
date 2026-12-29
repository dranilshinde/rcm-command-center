export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function reportBlob(bytes: Uint8Array, type = "application/pdf") {
  const copy = new Uint8Array(bytes);
  return new Blob([copy.buffer], { type });
}

/** Uses the phone share sheet when it can save files; otherwise downloads a same-origin Blob. */
export async function deliverReport(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function reportFileName(kind: "scorecard" | "payer-dossier" | "cfo-report", name: string, period: string, ext: "pdf" | "xlsx" = "pdf") {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "report";
  return `${kind}-${slug}-${period}.${ext}`;
}
