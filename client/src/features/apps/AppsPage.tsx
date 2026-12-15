import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, GitBranch, KeySquare, Package, Plus, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { APP_STATUS, LICENSE_STATUS } from "@shared/enums";
import { appSchema, licenseSchema } from "@shared/schemas";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { SelectField, TextareaField } from "@/components/ui/Inputs";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { FormDialog } from "@/components/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions } from "@/lib/queries";
import { AppStatus, DueDate, LicenseStatus, todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";

interface App { id: number; name: string; slug: string; description: string | null; version: string | null; price: string; demoUrl: string | null; repoUrl: string | null; status: string; sold: number; active: number; revenue: string }
interface License { id: number; appId: number; appName: string; clientId: number; clientName: string; licenseKey: string; soldAt: string; price: string; status: string; expiresAt: string | null; invoiceId: number | null; invoiceNumber: string | null; notes: string | null }

export function AppsPage() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const [editingApp, setEditingApp] = useState<App | "new" | null>(null);
  const [editingLic, setEditingLic] = useState<License | "new" | null>(null);
  const apps = useQuery({ queryKey: ["apps"], queryFn: () => api<App[]>("/apps") });
  const lics = useQuery({ queryKey: ["licenses"], queryFn: () => api<License[]>("/licenses") });

  return (
    <div className="space-y-8 animate-fade-up">
      <PageHeader
        title="Apps y licencias"
        description="Tus productos a la venta y las licencias vendidas a cada cliente."
        actions={isAdmin && (
          <>
            <Button variant="secondary" icon={<KeySquare className="size-4" />} onClick={() => setEditingLic("new")} disabled={!apps.data?.length}>Vender licencia</Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setEditingApp("new")}>Nueva app</Button>
          </>
        )}
      />
      {apps.isLoading ? (
        <ListSkeleton rows={2} />
      ) : !apps.data?.length ? (
        <EmptyState icon={Package} title="Aún no tienes apps registradas" description="Registra los sistemas que vendes para controlar versiones, precios y licencias." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {apps.data.map((a) => (
            <button key={a.id} onClick={() => isAdmin && setEditingApp(a)} className="group flex flex-col rounded-2xl border border-line bg-surface p-5 text-left transition-colors hover:border-line-strong">
              <div className="flex items-start justify-between gap-3">
                <div className="grid size-10 place-items-center rounded-xl border border-line bg-surface-2 text-sky"><Package className="size-[18px]" strokeWidth={1.8} /></div>
                <AppStatus s={a.status} />
              </div>
              <h3 className="mt-4 text-[15px] font-semibold tracking-tight">{a.name} {a.version && <span className="num text-[12px] font-normal text-subtle">v{a.version}</span>}</h3>
              <p className="mt-1 line-clamp-2 min-h-[2.6em] text-[12.5px] text-muted">{a.description ?? "Sin descripción"}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-[12px]">
                <div><p className="text-subtle">Precio</p><p className="num text-fg">{formatUSD(a.price)}</p></div>
                <div><p className="text-subtle">Licencias</p><p className="num text-fg">{a.active}/{a.sold}</p></div>
                <div><p className="text-subtle">Vendido</p><p className="num text-success">{formatUSD(a.revenue)}</p></div>
              </div>
              {(a.demoUrl || a.repoUrl) && (
                <div className="mt-3 flex gap-3 text-[12px]">
                  {a.demoUrl && <a href={a.demoUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sky hover:text-cyan"><ExternalLink className="size-3" />Demo</a>}
                  {a.repoUrl && <a href={a.repoUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sky hover:text-cyan"><GitBranch className="size-3" />Repositorio</a>}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      <section>
        <h2 className="mb-3 text-[15px] font-semibold tracking-tight">Licencias vendidas</h2>
        {lics.isLoading ? (
          <ListSkeleton rows={3} />
        ) : !lics.data?.length ? (
          <p className="rounded-2xl border border-dashed border-line-strong px-5 py-8 text-center text-[13px] text-subtle">Sin licencias vendidas todavía.</p>
        ) : (
          <DataTable
            rows={lics.data}
            rowKey={(r) => r.id}
            onRowClick={isAdmin ? (r) => setEditingLic(r) : undefined}
            mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.appName} <span className="text-muted">· {r.clientName}</span></p>}
            mobileAside={(r) => <LicenseStatus s={r.status} />}
            columns={[
              { key: "app", header: "App / cliente", cell: (r) => <div className="min-w-0"><p className="truncate font-medium">{r.appName}</p><p className="truncate text-[12.5px] text-muted">{r.clientName}</p></div> },
              { key: "key", header: "Clave", cell: (r) => <KeyCell value={r.licenseKey} /> },
              { key: "sold", header: "Vendida", hideOnMobile: true, cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.soldAt)}</span> },
              { key: "exp", header: "Vence", cell: (r) => (r.expiresAt ? <DueDate date={r.expiresAt} /> : <span className="text-[12.5px] text-subtle">De por vida</span>) },
              { key: "price", header: "Precio", align: "right", hideOnMobile: true, cell: (r) => <span className="num">{formatUSD(r.price)}</span> },
              { key: "status", header: "Estado", hideOnMobile: true, cell: (r) => <LicenseStatus s={r.status} /> },
            ]}
          />
        )}
      </section>
      {editingApp && <AppForm app={editingApp === "new" ? null : editingApp} onClose={() => setEditingApp(null)} />}
      {editingLic && <LicenseForm license={editingLic === "new" ? null : editingLic} apps={apps.data ?? []} onClose={() => setEditingLic(null)} />}
    </div>
  );
}

function KeyCell({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex items-center gap-1">
      <span className="num text-[12px] text-muted">{value}</span>
      <button
        onClick={async (e) => {
          e.stopPropagation();
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }}
        className="grid size-6 place-items-center rounded text-subtle hover:text-fg"
        aria-label="Copiar clave"
      >
        {done ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
      </button>
    </span>
  );
}

function AppForm({ app, onClose }: { app: App | null; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const f = useForm({ name: app?.name ?? "", description: app?.description ?? "", version: app?.version ?? "", price: app && Number(app.price) ? app.price : "", demoUrl: app?.demoUrl ?? "", repoUrl: app?.repoUrl ?? "", status: app?.status ?? "activa" });
  const save = async () => {
    const ok = await f.submit(appSchema, (d) => api(app ? `/apps/${app.id}` : "/apps", { method: app ? "PATCH" : "POST", body: d }));
    if (ok) {
      toast.success(app ? "App actualizada" : "App creada");
      qc.invalidateQueries({ queryKey: ["apps"] });
      onClose();
    }
  };
  const remove = async () => {
    if (!app || !(await confirm({ title: `¿Archivar ${app.name}?`, description: "Las licencias vendidas se conservan.", danger: true, confirmLabel: "Archivar" }))) return;
    try {
      await api(`/apps/${app.id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["apps"] });
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <FormDialog title={app ? "Editar app" : "Nueva app"} onClose={onClose} onSubmit={save} submitting={f.submitting} onDelete={app ? remove : undefined} deleteLabel="Archivar">
      <Field label="Nombre" {...f.field("name")} />
      <Field label="Versión" optional placeholder="1.0.0" {...f.field("version")} />
      <TextareaField label="Descripción" optional className="sm:col-span-2" {...f.field("description")} />
      <Field label="Precio (USD)" optional inputMode="decimal" {...f.field("price")} />
      <SelectField label="Estado" options={toOptions(APP_STATUS)} {...f.field("status")} />
      <Field label="Enlace de demo" optional inputMode="url" {...f.field("demoUrl")} />
      <Field label="Repositorio" optional inputMode="url" {...f.field("repoUrl")} />
    </FormDialog>
  );
}

function LicenseForm({ license, apps, onClose }: { license: License | null; apps: App[]; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const clients = useClientOptions();
  const l = license;
  const f = useForm({
    appId: l ? String(l.appId) : String(apps[0]?.id ?? ""), clientId: l ? String(l.clientId) : "", licenseKey: l?.licenseKey ?? "",
    soldAt: l?.soldAt ?? todayISO(), price: l?.price ?? apps[0]?.price ?? "", status: l?.status ?? "activa", expiresAt: l?.expiresAt ?? "", invoiceId: l?.invoiceId ? String(l.invoiceId) : "", notes: l?.notes ?? "",
  });
  const refresh = () => ["licenses", "apps", "client", "reminders"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = async () => {
    const ok = await f.submit(licenseSchema, (d) => api<{ licenseKey?: string }>(l ? `/licenses/${l.id}` : "/licenses", { method: l ? "PATCH" : "POST", body: d }).then((r) => !l && toast.success(`Licencia ${r.licenseKey} creada`)));
    if (ok) {
      if (l) toast.success("Licencia actualizada");
      refresh();
      onClose();
    }
  };
  const remove = async () => {
    if (!l || !(await confirm({ title: "¿Eliminar esta licencia?", danger: true, confirmLabel: "Eliminar" }))) return;
    await api(`/licenses/${l.id}`, { method: "DELETE" }).catch((e) => toast.error(errorMessage(e)));
    refresh();
    onClose();
  };
  return (
    <FormDialog title={l ? "Editar licencia" : "Vender licencia"} onClose={onClose} onSubmit={save} submitting={f.submitting} onDelete={l ? remove : undefined}>
      <SelectField
        label="App"
        options={apps.map((a) => ({ value: a.id, label: a.name }))}
        {...f.field("appId")}
        onChange={(e) => {
          f.set("appId", e.target.value);
          const a = apps.find((x) => x.id === Number(e.target.value));
          if (a && !l) f.set("price", a.price);
        }}
      />
      <SelectField label="Cliente" placeholder="Selecciona…" options={clients.data ?? []} {...f.field("clientId")} />
      <div className="space-y-1.5 sm:col-span-2">
        <Field label="Clave de licencia" optional placeholder="Vacío = se genera automáticamente" className="[&_input]:num" {...f.field("licenseKey")} />
        <button type="button" onClick={async () => f.set("licenseKey", (await api<{ licenseKey: string }>("/licenses/generate-key")).licenseKey)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky hover:text-cyan">
          <Wand2 className="size-3.5" /> Generar clave
        </button>
      </div>
      <Field label="Fecha de venta" type="date" {...f.field("soldAt")} />
      <Field label="Precio (USD)" optional inputMode="decimal" {...f.field("price")} />
      <SelectField label="Estado" options={toOptions(LICENSE_STATUS)} {...f.field("status")} />
      <Field label="Vencimiento" optional type="date" hint="Vacío = de por vida" {...f.field("expiresAt")} />
      <TextareaField label="Notas" optional className="sm:col-span-2" rows={2} {...f.field("notes")} />
    </FormDialog>
  );
}
