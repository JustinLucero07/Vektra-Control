import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, Receipt } from "lucide-react";
import { INVOICE_STATUS } from "@shared/enums";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { FilterSelect, SearchInput } from "@/components/ui/Inputs";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton, Stat } from "@/components/ui/States";
import { api } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions } from "@/lib/queries";
import { DueDate, InvoiceStatus } from "@/lib/status";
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

function InvoicesTab() {
  const { user } = useUser();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState(params.get("estado") ?? "");
  const [clientId, setClientId] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(Number(params.get("id")) || null);
  const clients = useClientOptions();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (params.get("id")) {
      params.delete("id");
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  const qs = new URLSearchParams();
  if (debounced) qs.set("q", debounced);
  if (status) qs.set("status", status);
  if (clientId) qs.set("clientId", clientId);
  const { data, isLoading } = useQuery({ queryKey: ["invoices", debounced, status, clientId], queryFn: () => api<Invoice[]>(`/invoices?${qs}`), placeholderData: (p) => p });

  const stats = useMemo(() => {
    const open = (data ?? []).filter((i) => ["pendiente", "parcial", "vencido"].includes(i.status));
    const sum = (rows: Invoice[]) => rows.reduce((a, i) => a + Number(i.amount) - Number(i.amountPaid), 0);
    return { open: sum(open), overdue: sum(open.filter((i) => i.status === "vencido")), count: open.length };
  }, [data]);

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Por cobrar" value={formatUSD(stats.open)} hint={`${stats.count} cobro${stats.count === 1 ? "" : "s"} abiertos`} />
        <Stat label="Vencido" value={formatUSD(stats.overdue)} tone={stats.overdue > 0 ? "danger" : undefined} />
        {user.role === "admin" && (
          <div className="col-span-2 flex items-center justify-end lg:col-span-1">
            <Button size="lg" className="w-full lg:w-auto" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nuevo cobro</Button>
          </div>
        )}
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_210px_220px]">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por número, concepto o cliente…" />
        <FilterSelect label="Todos los estados" value={status} onChange={setStatus} options={STATUS_FILTERS} />
        <FilterSelect label="Todos los clientes" value={clientId} onChange={setClientId} options={clients.data ?? []} />
      </div>
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Receipt} title="Sin cobros" description="Los cobros de mantenimiento se generan solos cada mes. También puedes crear cobros manuales." />
      ) : (
        <DataTable
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setOpenId(r.id)}
          mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.clientName} <span className="text-muted">· {r.concept}</span></p>}
          mobileAside={(r) => (
            <div className="space-y-1">
              <p className="num text-[13.5px]">{formatUSD(r.amount)}</p>
              <InvoiceStatus s={r.status} />
            </div>
          )}
          columns={[
            { key: "number", header: "Número", cell: (r) => <span className="num text-[12.5px] text-muted">{r.number}</span> },
            {
              key: "client", header: "Cliente / concepto", hideOnMobile: true,
              cell: (r) => (
                <div className="min-w-0 max-w-[340px]">
                  <p className="truncate font-medium">{r.clientName}</p>
                  <p className="truncate text-[12.5px] text-muted">{r.concept}</p>
                </div>
              ),
            },
            { key: "issue", header: "Emisión", cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.issueDate)}</span>, hideOnMobile: true },
            { key: "due", header: "Vence", cell: (r) => (["pagado", "anulado"].includes(r.status) ? <span className="text-[12.5px] text-subtle">{formatDate(r.dueDate)}</span> : <DueDate date={r.dueDate} warnDays={7} />) },
            { key: "amount", header: "Monto", align: "right", hideOnMobile: true, cell: (r) => <span className="num">{formatUSD(r.amount)}</span> },
            {
              key: "balance", header: "Saldo", align: "right", hideOnMobile: true,
              cell: (r) => {
                const b = r.status === "anulado" ? 0 : Number(r.amount) - Number(r.amountPaid);
                return <span className={cn("num", b > 0 ? "text-fg" : "text-subtle")}>{formatUSD(b)}</span>;
              },
            },
            { key: "status", header: "Estado", cell: (r) => <InvoiceStatus s={r.status} />, hideOnMobile: true },
          ]}
        />
      )}
      {creating && <InvoiceForm onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />}
      {openId && <InvoiceDetail id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

