import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, Download, Plus, Receipt } from "lucide-react";
import { INVOICE_STATUS } from "@shared/enums";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/Confirm";
import { FilterBar, useUrlFilters, type FilterDef } from "@/components/filters/FilterBar";
import { downloadCsv } from "@/lib/csv";
import { useNewParam } from "@/lib/useNewParam";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton, Stat } from "@/components/ui/States";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions, useProjectOptions } from "@/lib/queries";
import { DueDate, InvoiceStatus, todayISO } from "@/lib/status";
import { InvoiceDetail, InvoiceForm, type Invoice } from "./InvoiceDialogs";
import { RecurringTab } from "./RecurringTab";

export function InvoicesPage() {
  const { user } = useUser();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "recurrentes" && user.role === "admin" ? "recurrentes" : "cobros";
  return (
    <div className="animate-fade-up">
      <PageHeader title="Cobros y pagos" description="Facturas, abonos parciales y mantenimientos mensuales automáticos." />
      {user.role === "admin" && (
        <div className="mb-6 flex gap-6 border-b border-line">
          {[["cobros", "Cobros"], ["recurrentes", "Recurrentes"]].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setParams(k === "cobros" ? {} : { tab: k! }, { replace: true })}
              className={cn("relative pb-3 text-[13.5px] font-medium", tab === k ? "text-fg" : "text-muted hover:text-fg")}
            >
              {label}
              {tab === k && <span className="brand-gradient absolute inset-x-0 -bottom-px h-[2px] rounded-full" />}
            </button>
          ))}
        </div>
      )}
      {tab === "cobros" ? <InvoicesTab /> : <RecurringTab />}
    </div>
  );
}

const STATUS_FILTERS = [{ value: "abiertos", label: "Por cobrar (abiertos)" }, ...toOptions(INVOICE_STATUS)];
const balance = (r: Invoice) => (r.status === "anulado" ? 0 : Number(r.amount) - Number(r.amountPaid));

function InvoicesTab() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const clients = useClientOptions();
  const projects = useProjectOptions();
  const defs: FilterDef[] = [
    { type: "search", key: "q", placeholder: "Buscar por número, concepto o cliente…" },
    { type: "select", key: "status", label: "Estado", options: STATUS_FILTERS },
    { type: "select", key: "clientId", label: "Cliente", options: clients.data ?? [] },
    { type: "select", key: "projectId", label: "Proyecto", options: projects.data ?? [] },
    { type: "daterange", from: "from", to: "to", label: "Emisión" },
    { type: "amount", min: "min", max: "max", label: "Monto" },
  ];
  const filters = useUrlFilters(defs);
  const [creating, setCreating] = useNewParam();
  const [openId, setOpenId] = useState<number | null>(Number(params.get("id")) || null);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());

  // Compatibilidad con enlaces antiguos (?estado=abiertos) y apertura directa (?id=…)
  useEffect(() => {
    const estado = params.get("estado");
    if (params.get("id") || estado) {
      const next = new URLSearchParams(params);
      next.delete("id");
      if (estado) {
        next.delete("estado");
        next.set("status", estado);
      }
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  const { data, isLoading } = useQuery({ queryKey: ["invoices", filters.query], queryFn: () => api<Invoice[]>(`/invoices?${filters.query}`), placeholderData: (p) => p });

  const stats = useMemo(() => {
    const rows = data ?? [];
    const open = rows.filter((i) => ["pendiente", "parcial", "vencido"].includes(i.status));
    const sum = (r: Invoice[]) => r.reduce((a, i) => a + balance(i), 0);
    const billed = rows.filter((i) => i.status !== "anulado").reduce((a, i) => a + Number(i.amount), 0);
    const collected = rows.filter((i) => i.status !== "anulado").reduce((a, i) => a + Number(i.amountPaid), 0);
    return { open: sum(open), overdue: sum(open.filter((i) => i.status === "vencido")), count: open.length, billed, collected };
  }, [data]);

  const exportRows = (rows: Invoice[]) =>
    downloadCsv(
      `vektra-cobros-${todayISO()}`,
      ["Número", "Cliente", "Proyecto", "Concepto", "Emisión", "Vence", "Estado", "Monto", "Pagado", "Saldo"],
      rows.map((r) => [r.number, r.clientName, r.projectName, r.concept, r.issueDate, r.dueDate, INVOICE_STATUS.names[r.status as keyof typeof INVOICE_STATUS.names], Number(r.amount).toFixed(2), Number(r.amountPaid).toFixed(2), balance(r).toFixed(2)]),
    );

  const cancelMany = async (rows: Invoice[], clear: () => void) => {
    const target = rows.filter((r) => r.status !== "anulado" && r.status !== "pagado");
    if (!target.length) return toast.info("No hay cobros abiertos en la selección");
    if (!(await confirm({ title: `¿Anular ${target.length} cobro${target.length === 1 ? "" : "s"}?`, description: "Podrás reactivarlos después desde su detalle.", confirmLabel: "Anular", danger: true }))) return;
    let ok = 0;
    for (const r of target) {
      try {
        await api(`/invoices/${r.id}/cancel`, { method: "POST", body: {} });
        ok++;
      } catch (e) {
        toast.error(`${r.number}: ${errorMessage(e)}`);
      }
    }
    toast.success(`${ok} cobro${ok === 1 ? "" : "s"} anulado${ok === 1 ? "" : "s"}`);
    clear();
    ["invoices", "dashboard", "clients"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Por cobrar" value={formatUSD(stats.open)} hint={`${stats.count} cobro${stats.count === 1 ? "" : "s"} abiertos`} />
        <Stat label="Vencido" value={formatUSD(stats.overdue)} tone={stats.overdue > 0 ? "danger" : undefined} />
        <Stat label="Facturado (filtro)" value={formatUSD(stats.billed)} />
        <Stat label="Cobrado (filtro)" value={formatUSD(stats.collected)} tone="success" />
      </div>
      <div className="mb-3 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} disabled={!data?.length} onClick={() => data && exportRows(data)}>Exportar CSV</Button>
        {isAdmin && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setCreating(true)}>Nuevo cobro</Button>}
      </div>
      <FilterBar page="cobros" defs={defs} filters={filters} />
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Receipt} title={filters.query ? "Sin resultados" : "Sin cobros"} description={filters.query ? "Prueba con otros filtros." : "Los cobros de mantenimiento se generan solos cada mes. También puedes crear cobros manuales."} />
      ) : (
        <DataTable
          tableId="cobros"
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setOpenId(r.id)}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          bulkActions={(rows, clear) => (
            <>
              <Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} onClick={() => exportRows(rows)}>Exportar</Button>
              {isAdmin && <Button variant="danger" size="sm" icon={<Ban className="size-3.5" />} onClick={() => cancelMany(rows, clear)}>Anular</Button>}
            </>
          )}
          mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.clientName} <span className="text-muted">· {r.concept}</span></p>}
          mobileAside={(r) => (
            <div className="space-y-1">
              <p className="num text-[13.5px]">{formatUSD(r.amount)}</p>
              <InvoiceStatus s={r.status} />
            </div>
          )}
          columns={[
            { key: "number", header: "Número", sortValue: (r) => r.number, cell: (r) => <span className="num text-[12.5px] text-muted">{r.number}</span> },
            {
              key: "client", header: "Cliente / concepto", label: "Cliente", hideOnMobile: true, sortValue: (r) => r.clientName,
              cell: (r) => (
                <div className="flex min-w-0 max-w-[340px] items-center gap-2.5">
                  <Avatar name={r.clientName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.clientName}</p>
                    <p className="truncate text-[12.5px] text-muted">{r.concept}</p>
                  </div>
                </div>
              ),
            },
            { key: "project", header: "Proyecto", sortValue: (r) => r.projectName, cell: (r) => <span className="text-muted">{r.projectName ?? "—"}</span>, hideOnMobile: true, defaultHidden: true },
            { key: "issue", header: "Emisión", sortValue: (r) => r.issueDate, cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.issueDate)}</span>, hideOnMobile: true },
            { key: "due", header: "Vence", sortValue: (r) => r.dueDate, cell: (r) => (["pagado", "anulado"].includes(r.status) ? <span className="text-[12.5px] text-subtle">{formatDate(r.dueDate)}</span> : <DueDate date={r.dueDate} warnDays={7} />) },
            {
              key: "amount", header: "Monto", align: "right", hideOnMobile: true, sortValue: (r) => Number(r.amount),
              cell: (r) => <span className="num">{formatUSD(r.amount)}</span>,
              total: (rows) => <span className="num">{formatUSD(rows.filter((r) => r.status !== "anulado").reduce((a, r) => a + Number(r.amount), 0))}</span>,
            },
            {
              key: "paid", header: "Pagado", align: "right", hideOnMobile: true, defaultHidden: true, sortValue: (r) => Number(r.amountPaid),
              cell: (r) => <span className="num text-success">{formatUSD(r.amountPaid)}</span>,
              total: (rows) => <span className="num text-success">{formatUSD(rows.reduce((a, r) => a + Number(r.amountPaid), 0))}</span>,
            },
            {
              key: "balance", header: "Saldo", align: "right", hideOnMobile: true, sortValue: balance,
              cell: (r) => <span className={cn("num", balance(r) > 0 ? "text-fg" : "text-subtle")}>{formatUSD(balance(r))}</span>,
              total: (rows) => <span className="num">{formatUSD(rows.reduce((a, r) => a + balance(r), 0))}</span>,
            },
            { key: "status", header: "Estado", sortValue: (r) => r.status, cell: (r) => <InvoiceStatus s={r.status} />, hideOnMobile: true },
          ]}
        />
      )}
      {creating && <InvoiceForm onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />}
      {openId && <InvoiceDetail id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
