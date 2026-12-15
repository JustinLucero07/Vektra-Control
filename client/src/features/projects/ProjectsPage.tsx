import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FolderKanban, Plus } from "lucide-react";
import { toast } from "sonner";
import { PROJECT_STATUS, PROJECT_TYPES } from "@shared/enums";
import { projectSchema } from "@shared/schemas";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { SelectField, TextareaField } from "@/components/ui/Inputs";
import { FilterBar, useUrlFilters, type FilterDef } from "@/components/filters/FilterBar";
import { ProjectIcon } from "@/components/ProjectIcon";
import { useNewParam } from "@/lib/useNewParam";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { FormDialog } from "@/components/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { formatUSD } from "@/lib/format";
import { toOptions, useClientOptions } from "@/lib/queries";
import { daysUntil, DueDate, ProjectStatus, todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";

export interface Project {
  id: number; clientId: number; clientName: string; name: string; type: keyof typeof PROJECT_TYPES.names; status: string;
  url: string | null; technology: string | null; domain: string | null; domainRegistrar: string | null; hostingProvider: string | null;
  domainRenewalDate: string | null; hostingRenewalDate: string | null; sslExpiryDate: string | null; price: string;
  startDate: string | null; deliveredAt: string | null; notes: string | null; maintenanceFee: string | null; maintenanceDay: number | null;
}

/** Próxima renovación (la más cercana entre dominio, hosting y SSL). */
const nextRenewal = (p: Project) => [p.domainRenewalDate, p.hostingRenewalDate, p.sslExpiryDate].filter(Boolean).sort()[0] ?? null;

const nextRenewalDays = (p: Project) => {
  const d = nextRenewal(p);
  return d ? daysUntil(d) : null;
};

export function ProjectsPage() {
  const [params, setParams] = useSearchParams();
  const clients = useClientOptions();
  const defs: FilterDef[] = [
    { type: "search", key: "q", placeholder: "Buscar por nombre, dominio, tecnología o cliente…" },
    { type: "select", key: "status", label: "Estado", options: toOptions(PROJECT_STATUS) },
    { type: "select", key: "type", label: "Tipo", options: toOptions(PROJECT_TYPES) },
    { type: "select", key: "clientId", label: "Cliente", options: clients.data ?? [] },
    { type: "toggle", key: "renewal", label: "Renueva en 30 días" },
  ];
  const filters = useUrlFilters(defs);
  const apiQuery = filters.query.replace(/(^|&)renewal=1(&|$)/, "$1renewal=30$2");
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [creating, setCreating] = useNewParam();
  const { data, isLoading } = useQuery({ queryKey: ["projects", apiQuery], queryFn: () => api<Project[]>(`/projects?${apiQuery}`), placeholderData: (p) => p });

  // Abrir directamente un proyecto desde un enlace (?id=…)
  useEffect(() => {
    const id = Number(params.get("id"));
    if (id && data) {
      const p = data.find((x) => x.id === id);
      if (p) setEditing(p);
      params.delete("id");
      setParams(params, { replace: true });
    }
  }, [data, params, setParams]);
  useEffect(() => {
    if (creating) {
      setEditing("new");
      setCreating(false);
    }
  }, [creating, setCreating]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Proyectos"
        description="Webs, tiendas y apps de tus clientes, con sus renovaciones y mantenimiento."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo proyecto</Button>}
      />
      <FilterBar page="proyectos" defs={defs} filters={filters} />
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={FolderKanban} title={filters.query ? "Sin resultados" : "Sin proyectos"} description={filters.query ? "Prueba con otros filtros." : "Registra las webs y apps de tus clientes para controlar sus renovaciones."} action={!filters.query && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo proyecto</Button>} />
      ) : (
        <DataTable
          tableId="proyectos"
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setEditing(r)}
          mobileTitle={(r) => (
            <div className="flex items-center gap-2.5">
              <ProjectIcon project={r} size="sm" />
              <p className="truncate text-[14px] font-medium">{r.name} <span className="text-muted">· {r.clientName}</span></p>
            </div>
          )}
          mobileAside={(r) => <ProjectStatus s={r.status} />}
          columns={[
            {
              key: "name", header: "Proyecto", sortValue: (r) => r.name,
              cell: (r) => (
                <div className="flex min-w-0 items-center gap-3">
                  <ProjectIcon project={r} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {r.name}
                      {r.url && (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="text-subtle hover:text-sky" aria-label="Abrir sitio">
                          <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </p>
                    <p className="truncate text-[12.5px] text-muted">{r.clientName} · {PROJECT_TYPES.names[r.type]}{r.technology ? ` · ${r.technology}` : ""}</p>
                  </div>
                </div>
              ),
            },
            { key: "domain", header: "Dominio", sortValue: (r) => r.domain, cell: (r) => <span className="text-muted">{r.domain ?? "—"}</span> },
            { key: "hosting", header: "Hosting", sortValue: (r) => r.hostingProvider, cell: (r) => <span className="text-muted">{r.hostingProvider ?? "—"}</span>, hideOnMobile: true, defaultHidden: true },
            { key: "renewal", header: "Próx. renovación", sortValue: (r) => nextRenewalDays(r), cell: (r) => <DueDate date={nextRenewal(r)} /> },
            {
              key: "price", header: "Precio", align: "right", sortValue: (r) => Number(r.price), hideOnMobile: true, defaultHidden: true,
              cell: (r) => <span className="num">{formatUSD(r.price)}</span>,
              total: (rows) => <span className="num">{formatUSD(rows.reduce((a, r) => a + Number(r.price), 0))}</span>,
            },
            {
              key: "maint", header: "Mantenimiento", align: "right", sortValue: (r) => Number(r.maintenanceFee ?? 0), hideOnMobile: true,
              cell: (r) => (r.maintenanceFee ? <span className="num">{formatUSD(r.maintenanceFee)}/mes</span> : <span className="text-subtle">—</span>),
              total: (rows) => <span className="num">{formatUSD(rows.reduce((a, r) => a + Number(r.maintenanceFee ?? 0), 0))}/mes</span>,
            },
            { key: "status", header: "Estado", sortValue: (r) => r.status, cell: (r) => <ProjectStatus s={r.status} />, hideOnMobile: true },
          ]}
        />
      )}
      {editing && <ProjectForm project={editing === "new" ? null : editing} defaultClientId={filters.values.clientId} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function ProjectForm({ project, defaultClientId, onClose }: { project: Project | null; defaultClientId?: string; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { user } = useUser();
  const clients = useClientOptions();
  const p = project;
  const f = useForm({
    clientId: p ? String(p.clientId) : defaultClientId ?? "", name: p?.name ?? "", type: p?.type ?? "web", status: p?.status ?? "en_desarrollo",
    url: p?.url ?? "", technology: p?.technology ?? "", domain: p?.domain ?? "", domainRegistrar: p?.domainRegistrar ?? "",
    hostingProvider: p?.hostingProvider ?? "", domainRenewalDate: p?.domainRenewalDate ?? "", hostingRenewalDate: p?.hostingRenewalDate ?? "",
    sslExpiryDate: p?.sslExpiryDate ?? "", price: p && Number(p.price) ? p.price : "", startDate: p?.startDate ?? (p ? "" : todayISO()),
    deliveredAt: p?.deliveredAt ?? "", notes: p?.notes ?? "", maintenanceFee: p?.maintenanceFee ?? "", maintenanceDay: String(p?.maintenanceDay ?? 1),
  });
  const refresh = () => ["projects", "invoices", "client", "dashboard", "reminders", "options"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const save = async () => {
    const ok = await f.submit(projectSchema, (data) => api(p ? `/projects/${p.id}` : "/projects", { method: p ? "PATCH" : "POST", body: data }));
    if (ok) {
      toast.success(p ? "Proyecto actualizado" : "Proyecto creado");
      refresh();
      onClose();
    }
  };
  const remove = async () => {
    if (!p || !(await confirm({ title: `¿Archivar «${p.name}»?`, description: "Se detiene su cobro de mantenimiento. Los cobros ya emitidos se conservan.", confirmLabel: "Archivar", danger: true }))) return;
    try {
      await api(`/projects/${p.id}`, { method: "DELETE" });
      toast.success("Proyecto archivado");
      refresh();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const day = Number(f.values.maintenanceDay) || 1;
  const todayDay = Number(todayISO().slice(8));

  return (
    <FormDialog title={p ? "Editar proyecto" : "Nuevo proyecto"} onClose={onClose} onSubmit={save} submitting={f.submitting} onDelete={p && user.role === "admin" ? remove : undefined} deleteLabel="Archivar">
      <SelectField label="Cliente" placeholder="Selecciona…" options={clients.data ?? []} {...f.field("clientId")} />
      <Field label="Nombre del proyecto" {...f.field("name")} />
      <SelectField label="Tipo" options={toOptions(PROJECT_TYPES)} {...f.field("type")} />
      <SelectField label="Estado" options={toOptions(PROJECT_STATUS)} {...f.field("status")} />
      <Field label="URL" optional placeholder="https://…" inputMode="url" {...f.field("url")} />
      <Field label="Tecnología" optional placeholder="WordPress, React, Laravel…" {...f.field("technology")} />

      <Divider>Dominio y hosting</Divider>
      <Field label="Dominio" optional placeholder="cliente.com" {...f.field("domain")} />
      <Field label="Registrador del dominio" optional placeholder="Hostinger, GoDaddy, NIC.ec…" {...f.field("domainRegistrar")} />
      <Field label="Proveedor de hosting" optional {...f.field("hostingProvider")} />
      <Field label="Renovación del dominio" optional type="date" {...f.field("domainRenewalDate")} />
      <Field label="Renovación del hosting" optional type="date" {...f.field("hostingRenewalDate")} />
      <Field label="Vencimiento del SSL" optional type="date" {...f.field("sslExpiryDate")} />

      <Divider>Precio y mantenimiento</Divider>
      <Field label="Precio del desarrollo (USD)" optional inputMode="decimal" placeholder="0.00" {...f.field("price")} />
      <Field label="Fecha de inicio" optional type="date" {...f.field("startDate")} />
      <Field label="Fecha de entrega" optional type="date" {...f.field("deliveredAt")} />
      <Field
        label="Mantenimiento mensual (USD)"
        optional
        inputMode="decimal"
        placeholder="Vacío = sin plan"
        hint={f.values.maintenanceFee ? `Se genera un cobro automático cada mes${!p?.maintenanceFee && day < todayDay ? " (el primero, el próximo mes)" : ""}.` : undefined}
        {...f.field("maintenanceFee")}
      />
      {f.values.maintenanceFee && <Field label="Día de cobro (1–28)" type="number" min={1} max={28} {...f.field("maintenanceDay")} />}
      <TextareaField label="Notas" optional className="sm:col-span-2" {...f.field("notes")} />
    </FormDialog>
  );
}

const Divider = ({ children }: { children: string }) => <p className="eyebrow mt-2 border-t border-line pt-4 sm:col-span-2">{children}</p>;
