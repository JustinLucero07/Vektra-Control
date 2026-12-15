/** Descarga filas como CSV (separador ";" y BOM para que Excel en español lo abra bien). */
export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [headers, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" })),
    download: filename.endsWith(".csv") ? filename : `${filename}.csv`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}
