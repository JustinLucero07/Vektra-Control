import { useState } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { CLIENT_STATUS } from "@shared/enums";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { FilterBar, useUrlFilters, type FilterDef } from "@/components/filters/FilterBar";
import { api } from "@/lib/api";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions } from "@/lib/queries";
import { ClientStatus } from "@/lib/status";
import { useNewParam } from "@/lib/useNewParam";
import { ClientForm, type Client } from "./ClientForm";

type Row = Client & { projectsCount: number; balance: string };

const DEFS: FilterDef[] = [
  { type: "search", key: "q", placeholder: "Buscar por nombre, empresa, RUC, correo o teléfono…" },
  { type: "select", key: "status", label: "Estado", options: toOptions(CLIENT_STATUS) },
  { type: "toggle", key: "debt", label: "Con saldo pendiente" },
];

export function ClientsPage() {
  const navigate = useNavigate();
  const filters = useUrlFilters(DEFS);
  const [creating, setCreating] = useNewParam();
  const { data, isLoading } = useQuery({ queryKey: ["clients", filters.query], queryFn: () => api<Row[]>(`/clients?${filters.query}`), placeholderData: (p) => p });
  const filtered = !!filters.query;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Clientes"
        description="Contactos, datos de facturación e historial de cada cliente."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nuevo cliente</Button>}
      />
      <FilterBar page="clientes" defs={DEFS} filters={filters} />
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState
          icon={Users}
          title={filtered ? "Sin resultados" : "Aún no tienes clientes"}
          description={filtered ? "Prueba con otros filtros." : "Registra tu primer cliente para asociarle proyectos, accesos y cobros."}
          action={!filtered && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Agregar cliente</Button>}
        />
      ) : (
        <DataTable
          tableId="clientes"
          rows={data}
          rowKey={(r) => r.id}
          initialSort={{ key: "name", dir: "asc" }}
          onRowClick={(r) => navigate(`/clientes/${r.id}`)}
          mobileTitle={(r) => (
            <div className="flex items-center gap-2.5">
              <Avatar name={r.name} size="sm" />
              <p className="truncate text-[14px] font-medium">{r.name} {r.company && <span className="text-muted">· {r.company}</span>}</p>
            </div>
          )}
          mobileAside={(r) => (Number(r.balance) > 0 ? <span className="num text-[13px] text-warning">{formatUSD(r.balance)}</span> : null)}
          columns={[
            {
              key: "name", header: "Cliente", sortValue: (r) => r.name,
              cell: (r) => (
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.name}</p>
                    {r.company && <p className="truncate text-[12.5px] text-muted">{r.company}</p>}
                  </div>
                </div>
              ),
            },
            { key: "id", header: "RUC / Cédula", sortValue: (r) => r.idNumber, cell: (r) => <span className="num text-[12.5px] text-muted">{r.idNumber ?? "—"}</span>, hideOnMobile: true },
            { key: "contact", header: "Contacto", cell: (r) => <span className="text-muted">{r.phone ?? r.email ?? "—"}</span> },
            { key: "city", header: "Ciudad", sortValue: (r) => r.city, cell: (r) => <span className="text-muted">{r.city ?? "—"}</span>, hideOnMobile: true, defaultHidden: true },
            { key: "since", header: "Cliente desde", sortValue: (r) => r.createdAt, cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.createdAt)}</span>, hideOnMobile: true, defaultHidden: true },
            { key: "projects", header: "Proyectos", align: "right", sortValue: (r) => r.projectsCount, cell: (r) => <span className="num">{r.projectsCount}</span>, hideOnMobile: true, total: (rows) => <span className="num">{rows.reduce((a, r) => a + r.projectsCount, 0)}</span> },
            {
              key: "balance", header: "Saldo", align: "right", sortValue: (r) => Number(r.balance), hideOnMobile: true,
              cell: (r) => <span className={`num ${Number(r.balance) > 0 ? "text-warning" : "text-subtle"}`}>{formatUSD(r.balance)}</span>,
              total: (rows) => <span className="num">{formatUSD(rows.reduce((a, r) => a + Number(r.balance), 0))}</span>,
            },
            { key: "status", header: "Estado", sortValue: (r) => r.status, cell: (r) => <ClientStatus s={r.status} /> },
          ]}
        />
      )}
      {creating && <ClientForm onClose={() => setCreating(false)} onSaved={(id) => navigate(`/clientes/${id}`)} />}
    </div>
  );
}
