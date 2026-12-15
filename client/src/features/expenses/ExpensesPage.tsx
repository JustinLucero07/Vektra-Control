import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Repeat, Wallet } from "lucide-react";
import { toast } from "sonner";
import { EXPENSE_FREQ, PAYMENT_METHODS } from "@shared/enums";
import { expenseSchema } from "@shared/schemas";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Checkbox, FilterSelect, SearchInput, SelectField, TextareaField } from "@/components/ui/Inputs";
import { DataTable } from "@/components/ui/Table";
import { EmptyState, ListSkeleton, Stat } from "@/components/ui/States";
import { FormDialog } from "@/components/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions, useProjectOptions } from "@/lib/queries";
import { todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";

interface Expense {
  id: number; categoryId: number; categoryName: string; categoryColor: string; description: string; vendor: string | null; amount: string;
  date: string; paymentMethod: keyof typeof PAYMENT_METHODS.names | null; isRecurring: boolean; frequency: "mensual" | "anual" | null;
  nextDate: string | null; parentId: number | null; clientId: number | null; projectId: number | null; clientName: string | null; notes: string | null;
}
interface Category { id: number; name: string; color: string }

const monthStart = () => `${todayISO().slice(0, 7)}-01`;

export function ExpensesPage() {
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [period, setPeriod] = useState("mes");
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const cats = useQuery({ queryKey: ["expense-categories"], queryFn: () => api<Category[]>("/expenses/categories/all") });

  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (categoryId) qs.set("categoryId", categoryId);
  if (period === "mes") qs.set("from", monthStart());
  if (period === "anio") qs.set("from", `${todayISO().slice(0, 4)}-01-01`);
  if (period === "recurrentes") qs.set("recurring", "1");
  const { data, isLoading } = useQuery({ queryKey: ["expenses", q, categoryId, period], queryFn: () => api<Expense[]>(`/expenses?${qs}`), placeholderData: (p) => p });

  const byCategory = useMemo(() => {
    const m = new Map<string, { name: string; color: string; total: number }>();
    for (const e of data ?? []) {
      const cur = m.get(e.categoryName) ?? { name: e.categoryName, color: e.categoryColor, total: 0 };
      cur.total += Number(e.amount);
      m.set(e.categoryName, cur);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [data]);
  const total = byCategory.reduce((a, c) => a + c.total, 0);
  const monthlyRecurring = (data ?? []).filter((e) => e.isRecurring).reduce((a, e) => a + Number(e.amount) / (e.frequency === "anual" ? 12 : 1), 0);

  return (
    <div className="animate-fade-up">
      <PageHeader title="Gastos" description="Hosting, dominios, licencias, suscripciones y publicidad." actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo gasto</Button>} />

      <div className="mb-5 grid gap-3 lg:grid-cols-[260px_1fr]">
        <Stat label={period === "mes" ? "Gastos del mes" : period === "anio" ? "Gastos del año" : period === "recurrentes" ? "Recurrentes (≈ mensual)" : "Total filtrado"} value={formatUSD(period === "recurrentes" ? monthlyRecurring : total)} icon={Wallet} />
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <p className="eyebrow text-[10.5px]">Por categoría</p>
          {byCategory.length === 0 ? (
            <p className="mt-3 text-[13px] text-subtle">Sin datos en este período.</p>
          ) : (
            <>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface-3">
                {byCategory.map((c) => (
                  <div key={c.name} style={{ width: `${(c.total / total) * 100}%`, background: c.color }} title={`${c.name}: ${formatUSD(c.total)}`} />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
                {byCategory.map((c) => (
                  <span key={c.name} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                    <span className="size-2 rounded-full" style={{ background: c.color }} />
                    {c.name} <span className="num text-fg">{formatUSD(c.total)}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_200px_200px]">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por descripción o proveedor…" />
        <FilterSelect label="Todas las categorías" value={categoryId} onChange={setCategoryId} options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Todo el historial" value={period} onChange={setPeriod} options={[{ value: "mes", label: "Este mes" }, { value: "anio", label: "Este año" }, { value: "recurrentes", label: "Solo recurrentes" }]} />
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Wallet} title="Sin gastos" description="Registra tus gastos para ver la utilidad real del negocio." />
      ) : (
        <DataTable
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setEditing(r)}
          mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.description}</p>}
          mobileAside={(r) => <span className="num text-[13.5px]">{formatUSD(r.amount)}</span>}
          columns={[
            {
              key: "desc", header: "Descripción",
              cell: (r) => (
                <div className="min-w-0 max-w-[360px]">
                  <p className="flex items-center gap-1.5 truncate font-medium">
                    {r.description}
                    {r.isRecurring && <Repeat className="size-3.5 shrink-0 text-sky" aria-label="Recurrente" />}
                  </p>
                  <p className="truncate text-[12.5px] text-muted">{[r.vendor, r.clientName].filter(Boolean).join(" · ") || "—"}</p>
                </div>
              ),
            },
            { key: "cat", header: "Categoría", cell: (r) => <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted"><span className="size-2 rounded-full" style={{ background: r.categoryColor }} />{r.categoryName}</span> },
            { key: "date", header: "Fecha", cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.date)}</span> },
            { key: "next", header: "Próximo", hideOnMobile: true, cell: (r) => (r.isRecurring && r.nextDate ? <span className="text-[12.5px] text-sky">{formatDate(r.nextDate)}</span> : <span className="text-subtle">—</span>) },
            { key: "amount", header: "Monto", align: "right", hideOnMobile: true, cell: (r) => <span className="num">{formatUSD(r.amount)}</span> },
          ]}
        />
      )}
      {editing && <ExpenseForm expense={editing === "new" ? null : editing} categories={cats.data ?? []} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ExpenseForm({ expense, categories, onClose }: { expense: Expense | null; categories: Category[]; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const clients = useClientOptions();
  const e = expense;
  const f = useForm({
    categoryId: e ? String(e.categoryId) : String(categories[0]?.id ?? ""), description: e?.description ?? "", vendor: e?.vendor ?? "",
    amount: e?.amount ?? "", date: e?.date ?? todayISO(), paymentMethod: e?.paymentMethod ?? "", isRecurring: e?.isRecurring ?? false,
    frequency: e?.frequency ?? "mensual", clientId: e?.clientId ? String(e.clientId) : "", projectId: e?.projectId ? String(e.projectId) : "", notes: e?.notes ?? "",
  });
  const projects = useProjectOptions(f.values.clientId);
  const refresh = () => ["expenses", "dashboard", "reminders"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const save = async () => {
    const ok = await f.submit(expenseSchema, (data) => api(e ? `/expenses/${e.id}` : "/expenses", { method: e ? "PATCH" : "POST", body: data }));
    if (ok) {
      toast.success(e ? "Gasto actualizado" : "Gasto registrado");
      refresh();
      onClose();
    }
  };
  const remove = async () => {
    if (!e || !(await confirm({ title: "¿Eliminar este gasto?", description: e.isRecurring ? "Dejará de generarse cada período. Las ocurrencias anteriores se conservan." : undefined, danger: true, confirmLabel: "Eliminar" }))) return;
    try {
      await api(`/expenses/${e.id}`, { method: "DELETE" });
      refresh();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <FormDialog title={e ? "Editar gasto" : "Nuevo gasto"} onClose={onClose} onSubmit={save} submitting={f.submitting} onDelete={e ? remove : undefined}>
      <Field label="Descripción" className="sm:col-span-2" placeholder="Hostinger Business – 12 meses" {...f.field("description")} />
      <SelectField label="Categoría" options={categories.map((c) => ({ value: c.id, label: c.name }))} {...f.field("categoryId")} />
      <Field label="Proveedor" optional placeholder="Hostinger, Google, Meta…" {...f.field("vendor")} />
      <Field label="Monto (USD)" inputMode="decimal" {...f.field("amount")} />
      <Field label="Fecha" type="date" {...f.field("date")} />
      <SelectField label="Método de pago" optional placeholder="—" options={toOptions(PAYMENT_METHODS)} {...f.field("paymentMethod")} />
      <div className="self-end pb-2.5">
        <Checkbox checked={f.values.isRecurring} onChange={(v) => f.set("isRecurring", v)} label="Es recurrente" description="Se registrará automáticamente cada período." />
      </div>
      {f.values.isRecurring && <SelectField label="Frecuencia" options={toOptions(EXPENSE_FREQ)} {...f.field("frequency")} />}
      <SelectField label="Cliente asociado" optional placeholder="Ninguno (gasto propio)" options={clients.data ?? []} {...f.field("clientId")} onChange={(ev) => { f.set("clientId", ev.target.value); f.set("projectId", ""); }} />
      {f.values.clientId && <SelectField label="Proyecto" optional placeholder="—" options={projects.data ?? []} {...f.field("projectId")} />}
      <TextareaField label="Notas" optional className="sm:col-span-2" rows={2} {...f.field("notes")} />
    </FormDialog>
  );
}
