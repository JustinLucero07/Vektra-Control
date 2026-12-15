import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { CLIENT_STATUS } from "@shared/enums";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { FilterSelect, SearchInput } from "@/components/ui/Inputs";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { formatUSD } from "@/lib/format";
import { toOptions } from "@/lib/queries";
import { ClientStatus } from "@/lib/status";
import { ClientForm, type Client } from "./ClientForm";

type Row = Client & { projectsCount: number; balance: string };

export function ClientsPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams();
  if (debounced) params.set("q", debounced);
  if (status) params.set("status", status);
  const { data, isLoading } = useQuery({ queryKey: ["clients", debounced, status], queryFn: () => api<Row[]>(`/clients?${params}`), placeholderData: (p) => p });

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Clientes"
        description="Contactos, datos de facturación e historial de cada cliente."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nuevo cliente</Button>}
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_200px]">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, empresa, RUC, correo o teléfono…" />
        <FilterSelect label="Todos los estados" value={status} onChange={setStatus} options={toOptions(CLIENT_STATUS)} />
      </div>
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState
          icon={Users}
          title={debounced || status ? "Sin resultados" : "Aún no tienes clientes"}
          description={debounced || status ? "Prueba con otra búsqueda." : "Registra tu primer cliente para asociarle proyectos, accesos y cobros."}
          action={!debounced && !status && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Agregar cliente</Button>}
        />
      ) : (
        <DataTable
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/clientes/${r.id}`)}
          mobileTitle={(r) => (
            <p className="truncate text-[14px] font-medium">
              {r.name} {r.company && <span className="text-muted">· {r.company}</span>}
            </p>
          )}
          mobileAside={(r) => (Number(r.balance) > 0 ? <span className="num text-[13px] text-warning">{formatUSD(r.balance)}</span> : null)}
          columns={[
            {
              key: "name", header: "Cliente",
              cell: (r) => (
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.name}</p>
                  {r.company && <p className="truncate text-[12.5px] text-muted">{r.company}</p>}
                </div>
              ),
            },
            { key: "id", header: "RUC / Cédula", cell: (r) => <span className="num text-[12.5px] text-muted">{r.idNumber ?? "—"}</span>, hideOnMobile: true },
            { key: "contact", header: "Contacto", cell: (r) => <span className="text-muted">{r.phone ?? r.email ?? "—"}</span> },
            { key: "projects", header: "Proyectos", align: "right", cell: (r) => <span className="num">{r.projectsCount}</span>, hideOnMobile: true },
            { key: "balance", header: "Saldo", align: "right", cell: (r) => <span className={`num ${Number(r.balance) > 0 ? "text-warning" : "text-subtle"}`}>{formatUSD(r.balance)}</span>, hideOnMobile: true },
            { key: "status", header: "Estado", cell: (r) => <ClientStatus s={r.status} /> },
          ]}
        />
      )}
      {creating && <ClientForm onClose={() => setCreating(false)} onSaved={(id) => navigate(`/clientes/${id}`)} />}
    </div>
  );
}
