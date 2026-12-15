import { useEffect, useMemo } from "react";
import { DATE_PRESETS } from "@/lib/dateRanges";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3, CalendarClock, FileSpreadsheet, FileText, FolderKanban, Hourglass, Printer, Receipt, Repeat, Scale, TrendingUp, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { INVOICE_STATUS, PAYMENT_METHODS } from "@shared/enums";
import { REPORT_META, REPORT_TYPES, type ReportResult, type ReportType } from "@shared/reports";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/Table";
import { ListSkeleton } from "@/components/ui/States";
import { Trend } from "@/components/ui/Trend";
import { Chart } from "@/components/charts/Chart";
import { FilterBar, useUrlFilters, type FilterDef } from "@/components/filters/FilterBar";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions, useProjectOptions } from "@/lib/queries";

export const REPORT_ICONS: Record<ReportType, LucideIcon> = {
  resultados: Scale, ingresos: TrendingUp, cobros: Receipt, gastos: Wallet, clientes: Users, proyectos: FolderKanban,
  antiguedad: Hourglass, mrr: Repeat, proyeccion: CalendarClock,
};

export function formatCell(type: ReportResult["columns"][number]["type"], v: unknown) {
  if (v === null || v === undefined || v === "") return <span className="text-subtle">—</span>;
  if (type === "money") return <span className="num">{formatUSD(Number(v))}</span>;
  if (type === "percent") return <span className="num">{Number(v).toFixed(1)}%</span>;
  if (type === "number") return <span className="num">{String(v)}</span>;
  if (type === "date") return formatDate(String(v));
  return String(v);
}

export const formatSummary = (s: ReportResult["summary"][number]) =>
  s.format === "money" ? formatUSD(s.value) : s.format === "percent" ? `${s.value.toFixed(1)}%` : s.value.toLocaleString("es-EC");

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const type = (REPORT_TYPES.includes(params.get("tipo") as ReportType) ? params.get("tipo") : "resultados") as ReportType;
  const meta = REPORT_META[type];
  const clients = useClientOptions();
  const projects = useProjectOptions();
  const cats = useQuery({ queryKey: ["expense-categories"], queryFn: () => api<{ id: number; name: string }[]>("/expenses/categories/all") });

  const defs = useMemo(() => {
    const d: FilterDef[] = [];
    if (meta.filters.includes("range")) d.push({ type: "daterange", from: "from", to: "to", label: "Período" });
    if (meta.filters.includes("client")) d.push({ type: "select", key: "clientId", label: "Cliente", options: clients.data ?? [] });
    if (meta.filters.includes("project")) d.push({ type: "select", key: "projectId", label: "Proyecto", options: projects.data ?? [] });
    if (meta.filters.includes("status")) d.push({ type: "select", key: "status", label: "Estado", options: toOptions(INVOICE_STATUS) });
    if (meta.filters.includes("method")) d.push({ type: "select", key: "method", label: "Método", options: toOptions(PAYMENT_METHODS) });
    if (meta.filters.includes("category")) d.push({ type: "select", key: "categoryId", label: "Categoría", options: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })) });
    return d;
  }, [meta, clients.data, projects.data, cats.data]);
  const filters = useUrlFilters(defs);

  // Período por defecto: este año (visible en el filtro).
  useEffect(() => {
    if (meta.filters.includes("range") && !params.get("from") && !params.get("to")) {
      const r = DATE_PRESETS.find((p) => p.id === "anio")!.range();
      const next = new URLSearchParams(params);
      next.set("from", r.from);
      next.set("to", r.to);
      setParams(next, { replace: true });
    }
  }, [meta, params, setParams]);

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["report", type, filters.query],
    queryFn: () => api<ReportResult>(`/reports/${type}?${filters.query}`),
    placeholderData: (p) => (p?.type === type ? p : undefined),
  });

  const selectType = (t: ReportType) => {
    // Al cambiar de reporte se conserva el período y el cliente.
    const next = new URLSearchParams();
    next.set("tipo", t);
    for (const k of ["from", "to", "clientId"]) if (params.get(k) && REPORT_META[t].filters.includes(k === "clientId" ? "client" : "range")) next.set(k, params.get(k)!);
    setParams(next, { replace: true });
  };

  const download = async (format: "csv" | "xlsx") => {
    try {
      const res = await fetch(`/api/reports/${type}?${filters.query}&format=${format}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? "No se pudo exportar");
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="(.+)"/)?.[1] ?? `reporte.${format}`;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const printPdf = () => window.open(`/imprimir/reporte?tipo=${type}&${filters.query}`, "_blank", "noopener");

  const columns: Column<Record<string, string | number | null>>[] = (data?.columns ?? []).map((c) => ({
    key: c.key,
    header: c.header,
    align: c.type === "money" || c.type === "percent" || c.type === "number" ? "right" : "left",
    sortValue: (r) => (c.type === "money" || c.type === "percent" || c.type === "number" ? Number(r[c.key] ?? 0) : (r[c.key] as string | null)),
    cell: (r) => formatCell(c.type, r[c.key]),
    total: data?.totals && c.key in data.totals ? () => formatCell(c.type, data.totals![c.key]) : undefined,
  }));

  const groups = [...new Set(REPORT_TYPES.map((t) => REPORT_META[t].group))];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Reportes"
        description="Analiza tu negocio por período, cliente o proyecto, y exporta a Excel, CSV o PDF."
        actions={
          <>
            <Button variant="secondary" icon={<FileText className="size-4" />} disabled={!data} onClick={() => download("csv")}>CSV</Button>
            <Button variant="secondary" icon={<Printer className="size-4" />} disabled={!data} onClick={printPdf}>PDF</Button>
            <Button icon={<FileSpreadsheet className="size-4" />} disabled={!data} onClick={() => download("xlsx")}>Excel</Button>
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {groups.map((g) => (
          <div key={g} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <p className="eyebrow w-44 shrink-0 text-[10.5px]">{g}</p>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              {REPORT_TYPES.filter((t) => REPORT_META[t].group === g).map((t) => {
                const Icon = REPORT_ICONS[t];
                return (
                  <button
                    key={t}
                    onClick={() => selectType(t)}
                    aria-pressed={t === type}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
                      t === type ? "border-sky/40 bg-sky/10 text-sky" : "border-line bg-surface text-muted hover:text-fg",
                    )}
                  >
                    <Icon className="size-3.5" />
                    {REPORT_META[t].label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mb-4">
        <h2 className="text-[17px] font-semibold tracking-tight">{meta.label}</h2>
        <p className="text-[13px] text-muted">{meta.description}{data ? ` · ${data.subtitle}` : ""}</p>
      </div>

      {defs.length > 0 && <FilterBar page={`reporte-${type}`} defs={defs} filters={filters} />}

      {error ? (
        <p className="text-danger">{errorMessage(error)}</p>
      ) : isLoading || !data ? (
        <ListSkeleton rows={6} />
      ) : (
        <div className={cn("space-y-5 transition-opacity", isFetching && "opacity-70")}>
          <div className={cn("grid grid-cols-2 gap-3", data.summary.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3", data.summary.length === 5 && "xl:grid-cols-5")}>
            {data.summary.map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-surface p-4">
                <p className="eyebrow text-[10px]">{s.label}</p>
                <p className={cn("num mt-2 text-[19px] font-medium tracking-tight", s.tone === "success" && "text-success", s.tone === "danger" && "text-danger", s.tone === "warning" && "text-warning")}>{formatSummary(s)}</p>
                {s.change !== undefined && <Trend value={s.change} inverse={/gasto/i.test(s.label)} label={s.changeLabel} className="mt-1.5" />}
              </div>
            ))}
          </div>

          {data.chart && data.chart.data.length > 0 && (
            <Card>
              <CardHeader title={<span className="inline-flex items-center gap-2"><BarChart3 className="size-4 text-subtle" />Gráfica</span>} />
              <div className="px-2 pb-4 pt-3 sm:px-4">
                <Chart spec={data.chart} height={data.chart.kind === "pie" ? 260 : 300} />
              </div>
            </Card>
          )}

          {data.rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong px-5 py-12 text-center text-[13px] text-subtle">Sin datos con estos filtros.</p>
          ) : (
            <DataTable
              tableId={`reporte-${type}`}
              rows={data.rows}
              rowKey={(r) => JSON.stringify(r)}
              columns={columns}
              mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{String(r[data.columns[0]!.key] ?? "")}</p>}
            />
          )}
        </div>
      )}
    </div>
  );
}
