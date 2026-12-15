import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FilterSelect } from "@/components/ui/Inputs";
import { ListSkeleton } from "@/components/ui/States";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";
import { useClientOptions } from "@/lib/queries";
import { todayISO } from "@/lib/status";

interface Report { title: string; columns: { key: string; header: string; type?: "money" | "date" | "text" }[]; rows: Record<string, string | number | null>[]; totals?: Record<string, number> }

const TYPES = [
  { value: "ingresos", label: "Ingresos (pagos recibidos)" },
  { value: "cobros", label: "Cobros emitidos" },
  { value: "gastos", label: "Gastos" },
  { value: "clientes", label: "Resumen por cliente" },
];

const PRESETS = () => {
  const t = todayISO();
  const y = t.slice(0, 4);
  const m = t.slice(0, 7);
  const prev = new Date(Date.UTC(+y, +t.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const prevEnd = new Date(Date.UTC(+y, +t.slice(5, 7) - 1, 0)).toISOString().slice(0, 10);
  return [
    { label: "Este mes", from: `${m}-01`, to: t },
    { label: "Mes anterior", from: `${prev}-01`, to: prevEnd },
    { label: "Este año", from: `${y}-01-01`, to: t },
    { label: "Año anterior", from: `${+y - 1}-01-01`, to: `${+y - 1}-12-31` },
  ];
};

export function ReportsPage() {
  const presets = PRESETS();
  const [type, setType] = useState("ingresos");
  const [from, setFrom] = useState(presets[2]!.from);
  const [to, setTo] = useState(presets[2]!.to);
  const [clientId, setClientId] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const clients = useClientOptions();

  const qs = new URLSearchParams({ from, to });
  if (clientId) qs.set("clientId", clientId);
  const valid = !!from && !!to && from <= to;
  const { data, isLoading, error } = useQuery({ queryKey: ["report", type, from, to, clientId], queryFn: () => api<Report>(`/reports/${type}?${qs}`), enabled: valid, placeholderData: (p) => p });

  const download = async (format: "csv" | "xlsx") => {
    setDownloading(format);
    try {
      const res = await fetch(`/api/reports/${type}?${qs}&format=${format}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? "No se pudo exportar");
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="(.+)"/)?.[1] ?? `reporte.${format}`;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDownloading(null);
    }
  };

  const fmt = (col: Report["columns"][number], v: unknown) =>
    v === null || v === undefined || v === "" ? <span className="text-subtle">—</span> : col.type === "money" ? <span className="num">{formatUSD(Number(v))}</span> : col.type === "date" ? formatDate(String(v)) : String(v);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Reportes"
        description="Filtra por fechas y cliente, y exporta a Excel o CSV."
        actions={
          <>
            <Button variant="secondary" icon={<FileText className="size-4" />} loading={downloading === "csv"} disabled={!valid} onClick={() => download("csv")}>CSV</Button>
            <Button icon={<FileSpreadsheet className="size-4" />} loading={downloading === "xlsx"} disabled={!valid} onClick={() => download("xlsx")}>Excel</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {TYPES.map((t) => (
          <button key={t.value} onClick={() => setType(t.value)} className={cn("h-9 rounded-full border px-4 text-[13px] font-medium transition-colors", type === t.value ? "border-sky/40 bg-sky/10 text-sky" : "border-line text-muted hover:text-fg")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mb-3 grid gap-3 sm:grid-cols-[170px_170px_1fr]">
        <Field label="Desde" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label="Hasta" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={from > to ? "Debe ser posterior a «Desde»" : undefined} />
        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-fg/90">Cliente</span>
          <FilterSelect label="Todos los clientes" value={clientId} onChange={setClientId} options={clients.data ?? []} />
        </div>
      </div>
      <div className="mb-5 flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button key={p.label} onClick={() => { setFrom(p.from); setTo(p.to); }} className="rounded-md px-2.5 py-1 text-[12.5px] text-muted hover:bg-surface-2 hover:text-fg">{p.label}</button>
        ))}
      </div>

      {error ? (
        <p className="text-danger">{errorMessage(error)}</p>
      ) : isLoading || !data ? (
        <ListSkeleton />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <p className="text-[14px] font-semibold">{data.title} <span className="num text-[12px] font-normal text-subtle">· {data.rows.length} filas</span></p>
            <Download className="size-4 text-subtle" />
          </div>
          {data.rows.length === 0 ? (
            <p className="px-5 py-12 text-center text-[13px] text-subtle">Sin datos en este rango.</p>
          ) : (
            <div className="max-h-[60vh] overflow-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line">
                    {data.columns.map((c) => (
                      <th key={c.key} className={cn("whitespace-nowrap px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-subtle", c.type === "money" && "text-right")}>{c.header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.rows.map((r, idx) => (
                    <tr key={idx}>
                      {data.columns.map((c) => (
                        <td key={c.key} className={cn("whitespace-nowrap px-4 py-2.5", c.type === "money" && "text-right", c.type !== "money" && "max-w-[280px] truncate")}>{fmt(c, r[c.key])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {data.totals && (
                  <tfoot className="sticky bottom-0 bg-surface-2">
                    <tr className="border-t border-line-strong font-medium">
                      {data.columns.map((c, i) => (
                        <td key={c.key} className={cn("whitespace-nowrap px-4 py-3", c.type === "money" && "text-right")}>
                          {i === 0 ? "Total" : c.key in data.totals! ? <span className="num">{formatUSD(data.totals![c.key]!)}</span> : ""}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
