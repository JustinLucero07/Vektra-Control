import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Plus, Repeat } from "lucide-react";
import { toast } from "sonner";
import { recurringSchema } from "@shared/schemas";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { Checkbox, SelectField } from "@/components/ui/Inputs";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { FormDialog } from "@/components/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatUSD } from "@/lib/format";
import { useClientOptions, useProjectOptions } from "@/lib/queries";
import { todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";

interface Charge {
  id: number; clientId: number; clientName: string; projectId: number | null; projectName: string | null; concept: string; amount: string;
  dayOfMonth: number; dueDays: number; startDate: string; endDate: string | null; isActive: boolean; lastGeneratedPeriod: string | null;
}

export function RecurringTab() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Charge | "new" | null>(null);
  const [running, setRunning] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["recurring"], queryFn: () => api<Charge[]>("/recurring") });
  const mrr = (data ?? []).filter((c) => c.isActive).reduce((a, c) => a + Number(c.amount), 0);

  const runNow = async () => {
    setRunning(true);
    try {
      const r = await api<{ created: number }>("/recurring/run", { method: "POST", body: {} });
      toast.success(r.created ? `Se generaron ${r.created} cobro(s)` : "Todo al día: no había cobros pendientes de generar");
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["recurring"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13.5px] text-muted">
          Ingreso recurrente mensual: <span className="num text-fg">{formatUSD(mrr)}</span>. Se generan solos cada mes en su día de cobro.
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Play className="size-4" />} onClick={runNow} loading={running}>Generar ahora</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo recurrente</Button>
        </div>
      </div>
      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Repeat} title="Sin cobros recurrentes" description="Agrega un plan de mantenimiento desde un proyecto o crea uno aquí." />
      ) : (
        <DataTable
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setEditing(r)}
          mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.concept}</p>}
          mobileAside={(r) => <span className="num text-[13.5px]">{formatUSD(r.amount)}</span>}
          columns={[
            { key: "concept", header: "Concepto", cell: (r) => <div className="min-w-0 max-w-[360px]"><p className="truncate font-medium">{r.concept}</p><p className="truncate text-[12.5px] text-muted">{r.clientName}{r.projectName ? ` · ${r.projectName}` : ""}</p></div> },
            { key: "day", header: "Día", cell: (r) => <span className="text-muted">Día {r.dayOfMonth} de cada mes</span> },
            { key: "last", header: "Último generado", cell: (r) => <span className="num text-[12.5px] text-muted">{r.lastGeneratedPeriod ?? "—"}</span>, hideOnMobile: true },
            { key: "amount", header: "Monto", align: "right", cell: (r) => <span className="num">{formatUSD(r.amount)}</span>, hideOnMobile: true },
            { key: "active", header: "Estado", cell: (r) => <Badge tone={r.isActive ? "success" : "neutral"} dot>{r.isActive ? "Activo" : `Pausado${r.endDate ? ` · ${formatDate(r.endDate)}` : ""}`}</Badge> },
          ]}
        />
      )}
      {editing && <RecurringForm charge={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RecurringForm({ charge, onClose }: { charge: Charge | null; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const clients = useClientOptions();
  const c = charge;
  const f = useForm({
    clientId: c ? String(c.clientId) : "", projectId: c?.projectId ? String(c.projectId) : "", concept: c?.concept ?? "",
    amount: c?.amount ?? "", dayOfMonth: String(c?.dayOfMonth ?? 1), dueDays: String(c?.dueDays ?? 5),
    startDate: c?.startDate ?? todayISO(), endDate: c?.endDate ?? "", isActive: c?.isActive ?? true,
  });
  const projects = useProjectOptions(f.values.clientId);
  const refresh = () => ["recurring", "invoices", "projects", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = async () => {
    const ok = await f.submit(recurringSchema, (data) => api<{ created: number }>(c ? `/recurring/${c.id}` : "/recurring", { method: c ? "PATCH" : "POST", body: data }).then((r) => r.created && toast.info(`Se generaron ${r.created} cobro(s)`)));
    if (ok) {
      toast.success(c ? "Recurrente actualizado" : "Recurrente creado");
      refresh();
      onClose();
    }
  };
  const remove = async () => {
    if (!c || !(await confirm({ title: "¿Eliminar este cobro recurrente?", description: "Los cobros ya emitidos se conservan.", danger: true, confirmLabel: "Eliminar" }))) return;
    try {
      await api(`/recurring/${c.id}`, { method: "DELETE" });
      refresh();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <FormDialog title={c ? "Editar cobro recurrente" : "Nuevo cobro recurrente"} description="Genera un cobro automático cada mes." onClose={onClose} onSubmit={save} submitting={f.submitting} onDelete={c ? remove : undefined}>
      <SelectField label="Cliente" placeholder="Selecciona…" options={clients.data ?? []} {...f.field("clientId")} onChange={(e) => { f.set("clientId", e.target.value); f.set("projectId", ""); }} />
      <SelectField label="Proyecto" optional placeholder="Sin proyecto" options={projects.data ?? []} {...f.field("projectId")} />
      <Field label="Concepto" className="sm:col-span-2" placeholder="Mantenimiento mensual – sitio web" {...f.field("concept")} />
      <Field label="Monto mensual (USD)" inputMode="decimal" {...f.field("amount")} />
      <Field label="Día de cobro (1–28)" type="number" min={1} max={28} {...f.field("dayOfMonth")} />
      <Field label="Días de plazo para pagar" type="number" min={0} max={60} {...f.field("dueDays")} />
      <Field label="Desde" type="date" {...f.field("startDate")} />
      <Field label="Hasta" optional type="date" hint="Vacío = indefinido" {...f.field("endDate")} />
      <div className="self-end pb-2.5">
        <Checkbox checked={f.values.isActive} onChange={(v) => f.set("isActive", v)} label="Activo" />
      </div>
    </FormDialog>
  );
}
