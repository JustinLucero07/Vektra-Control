import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, CreditCard, Globe, KeySquare, Lock, Plus, Receipt, Server, StickyNote, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { REMINDER_TYPES } from "@shared/enums";
import { reminderSchema } from "@shared/schemas";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FilterSelect, SelectField, TextareaField } from "@/components/ui/Inputs";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { FormDialog } from "@/components/FormDialog";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions } from "@/lib/queries";
import { daysLabel, plusDays, todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";
import { useNewParam } from "@/lib/useNewParam";

export interface ReminderItem {
  key: string; type: keyof typeof REMINDER_TYPES.names; title: string; subtitle: string | null; dueDate: string; daysLeft: number; link: string; amount?: string; manualId?: number;
}

export const REMINDER_ICONS: Record<ReminderItem["type"], LucideIcon> = {
  dominio: Globe, hosting: Server, ssl: Lock, licencia: KeySquare, cobro: Receipt, gasto: CreditCard, otro: StickyNote,
};

const GROUPS = [
  { label: "Vencidos", test: (d: number) => d < 0, tone: "text-danger" },
  { label: "Próximos 7 días", test: (d: number) => d >= 0 && d <= 7, tone: "text-warning" },
  { label: "Próximos 30 días", test: (d: number) => d > 7 && d <= 30, tone: "text-sky" },
  { label: "Más adelante", test: (d: number) => d > 30, tone: "text-muted" },
];

export function RemindersPage() {
  const qc = useQueryClient();
  const [days, setDays] = useState("60");
  const [type, setType] = useState("");
  const [creating, setCreating] = useNewParam();
  const { data, isLoading } = useQuery({ queryKey: ["reminders", days], queryFn: () => api<ReminderItem[]>(`/reminders?days=${days}`) });
  const items = (data ?? []).filter((i) => !type || i.type === type);

  const done = async (i: ReminderItem) => {
    try {
      await api("/reminders/dismiss", { method: "POST", body: { key: i.key } });
      qc.invalidateQueries({ queryKey: ["reminders"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Marcado como atendido", {
        action: { label: "Deshacer", onClick: () => api("/reminders/undismiss", { method: "POST", body: { key: i.key } }).then(() => qc.invalidateQueries({ queryKey: ["reminders"] })) },
      });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Recordatorios"
        description="Dominios, hosting, SSL, licencias, cobros y pagos que vencen pronto."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nuevo recordatorio</Button>}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-[220px_220px]">
        <FilterSelect label="Todos los tipos" value={type} onChange={setType} options={toOptions(REMINDER_TYPES)} />
        <FilterSelect label="Horizonte" value={days} onChange={(v) => setDays(v || "60")} options={[{ value: "30", label: "Próximos 30 días" }, { value: "60", label: "Próximos 60 días" }, { value: "90", label: "Próximos 90 días" }, { value: "365", label: "Próximo año" }]} />
      </div>
      {isLoading ? (
        <ListSkeleton />
      ) : !items.length ? (
        <EmptyState icon={BellRing} title="Todo al día" description="No hay vencimientos en este período. Las fechas salen de tus proyectos, licencias, cobros y gastos." />
      ) : (
        <div className="space-y-7">
          {GROUPS.map((g) => {
            const rows = items.filter((i) => g.test(i.daysLeft));
            if (!rows.length) return null;
            return (
              <section key={g.label}>
                <h2 className={cn("eyebrow mb-2.5", g.tone)}>{g.label} <span className="num text-subtle">· {rows.length}</span></h2>
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                  {rows.map((i) => <ReminderRow key={i.key} item={i} onDone={() => done(i)} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {creating && <ReminderForm onClose={() => setCreating(false)} />}
    </div>
  );
}

export function ReminderRow({ item: i, onDone, compact, highlight }: { item: ReminderItem; onDone?: () => void; compact?: boolean; highlight?: boolean }) {
  const Icon = REMINDER_ICONS[i.type];
  const tone = i.daysLeft < 0 ? "text-danger bg-danger/10" : i.daysLeft <= 7 ? "text-warning bg-warning/10" : "text-sky bg-sky/10";
  return (
    <li className={cn("flex items-center gap-3", compact ? "px-4 py-3" : "px-4 py-3.5 sm:px-5", highlight && "bg-sky/[0.05]")}>
      <div className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon className="size-4" strokeWidth={1.8} />
      </div>
      <Link to={i.link} className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium hover:text-sky">{i.title}</p>
        <p className="truncate text-[12.5px] text-muted">
          {i.subtitle ? `${i.subtitle} · ` : ""}{formatDate(i.dueDate)}{i.amount ? ` · ${formatUSD(i.amount)}` : ""}
        </p>
      </Link>
      <span className={cn("hidden shrink-0 text-[12px] sm:block", i.daysLeft < 0 ? "text-danger" : i.daysLeft <= 7 ? "text-warning" : "text-muted")}>{daysLabel(i.daysLeft)}</span>
      {onDone && i.type !== "cobro" && (
        <button onClick={onDone} className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-subtle transition-colors hover:border-success/40 hover:text-success" aria-label="Marcar como atendido" title="Marcar como atendido">
          <Check className="size-4" />
        </button>
      )}
    </li>
  );
}

function ReminderForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const clients = useClientOptions();
  const f = useForm({ title: "", dueDate: plusDays(todayISO(), 7), type: "otro", clientId: "", projectId: "", notes: "", status: "pendiente" });
  const save = async () => {
    const ok = await f.submit(reminderSchema, (d) => api("/reminders", { method: "POST", body: d }));
    if (ok) {
      toast.success("Recordatorio creado");
      qc.invalidateQueries({ queryKey: ["reminders"] });
      onClose();
    }
  };
  return (
    <FormDialog title="Nuevo recordatorio" onClose={onClose} onSubmit={save} submitting={f.submitting} size="md">
      <Field label="¿Qué hay que hacer?" className="sm:col-span-2" placeholder="Renovar licencia de Elementor Pro" {...f.field("title")} />
      <Field label="Fecha" type="date" {...f.field("dueDate")} />
      <SelectField label="Tipo" options={toOptions(REMINDER_TYPES)} {...f.field("type")} />
      <SelectField label="Cliente" optional placeholder="—" className="sm:col-span-2" options={clients.data ?? []} {...f.field("clientId")} />
      <TextareaField label="Notas" optional className="sm:col-span-2" rows={2} {...f.field("notes")} />
    </FormDialog>
  );
}
