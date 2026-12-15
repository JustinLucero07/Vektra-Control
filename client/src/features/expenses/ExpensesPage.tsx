import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Repeat, Wallet } from "lucide-react";
import { toast } from "sonner";
import { EXPENSE_FREQ, PAYMENT_METHODS } from "@shared/enums";
import { expenseSchema } from "@shared/schemas";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Checkbox, SelectField, TextareaField } from "@/components/ui/Inputs";
import { FilterBar, useUrlFilters, type FilterDef } from "@/components/filters/FilterBar";
import { downloadCsv } from "@/lib/csv";
import { useNewParam } from "@/lib/useNewParam";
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

export function ExpensesPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const cats = useQuery({ queryKey: ["expense-categories"], queryFn: () => api<Category[]>("/expenses/categories/all") });
  const clients = useClientOptions();
  const defs: FilterDef[] = [
    { type: "search", key: "q", placeholder: "Buscar por descripción o proveedor…" },
    { type: "daterange", from: "from", to: "to", label: "Fecha" },
    { type: "select", key: "categoryId", label: "Categoría", options: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })) },
    { type: "select", key: "clientId", label: "Cliente", options: clients.data ?? [] },
    { type: "amount", min: "min", max: "max", label: "Monto" },
    { type: "toggle", key: "recurring", label: "Solo recurrentes" },
  ];
  const filters = useUrlFilters(defs);
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [creating, setCreating] = useNewParam();
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  useEffect(() => {
    if (creating) {
      setEditing("new");
      setCreating(false);
    }
  }, [creating, setCreating]);

  const { data, isLoading } = useQuery({ queryKey: ["expenses", filters.query], queryFn: () => api<Expense[]>(`/expenses?${filters.query}`), placeholderData: (p) => p });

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

  const exportRows = (rows: Expense[]) =>
    downloadCsv(
      `vektra-gastos-${todayISO()}`,
      ["Fecha", "Categoría", "Descripción", "Proveedor", "Método", "Cliente", "Recurrente", "Monto"],
      rows.map((r) => [r.date, r.categoryName, r.description, r.vendor, r.paymentMethod ? PAYMENT_METHODS.names[r.paymentMethod] : "", r.clientName, r.isRecurring ? EXPENSE_FREQ.names[r.frequency ?? "mensual"] : "", Number(r.amount).toFixed(2)]),
    );
  const deleteMany = async (rows: Expense[], clear: () => void) => {
    if (!(await confirm({ title: `¿Eliminar ${rows.length} gasto${rows.length === 1 ? "" : "s"}?`, description: "Esta acción no se puede deshacer.", confirmLabel: "Eliminar", danger: true }))) return;
    for (const r of rows) await api(`/expenses/${r.id}`, { method: "DELETE" }).catch((e) => toast.error(errorMessage(e)));
    toast.success("Gastos eliminados");
    clear();
    ["expenses", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Gastos"
        description="Hosting, dominios, licencias, suscripciones y publicidad."
        actions={
          <>
            <Button variant="secondary" icon={<Download className="size-4" />} disabled={!data?.length} onClick={() => data && exportRows(data)}>Exportar</Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo gasto</Button>
          </>
        }
      />
      <div className="mb-5 grid gap-3 lg:grid-cols-[230px_230px_1fr]">
        <Stat label="Total filtrado" value={formatUSD(total)} icon={Wallet} hint={`${data?.length ?? 0} gasto${data?.length === 1 ? "" : "s"}`} />
        <Stat label="Recurrentes (≈ mes)" value={formatUSD(monthlyRecurring)} icon={Repeat} hint="Suscripciones y renovaciones" />
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <p className="eyebrow text-[10.5px]">Por categoría</p>
          {byCategory.length === 0 ? (
            <p className="mt-3 text-[13px] text-subtle">Sin datos con estos filtros.</p>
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
                    <span className="num text-subtle">{Math.round((c.total / total) * 100)}%</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <FilterBar page="gastos" defs={defs} filters={filters} />

      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Wallet} title={filters.query ? "Sin resultados" : "Sin gastos"} description={filters.query ? "Prueba con otros filtros." : "Registra tus gastos para ver la utilidad real del negocio."} />
      ) : (
        <DataTable
          tableId="gastos"
          rows={data}
          rowKey={(r) => r.id}
          onRowClick={(r) => setEditing(r)}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          bulkActions={(rows, clear) => (
            <>
              <Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} onClick={() => exportRows(rows)}>Exportar</Button>
              <Button variant="danger" size="sm" onClick={() => deleteMany(rows, clear)}>Eliminar</Button>
            </>
          )}
          mobileTitle={(r) => <p className="truncate text-[14px] font-medium">{r.description}</p>}
          mobileAside={(r) => <span className="num text-[13.5px]">{formatUSD(r.amount)}</span>}
          columns={[
            {
              key: "desc", header: "Descripción", sortValue: (r) => r.description,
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
            { key: "cat", header: "Categoría", sortValue: (r) => r.categoryName, cell: (r) => <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted"><span className="size-2 rounded-full" style={{ background: r.categoryColor }} />{r.categoryName}</span> },
            { key: "date", header: "Fecha", sortValue: (r) => r.date, cell: (r) => <span className="text-[12.5px] text-muted">{formatDate(r.date)}</span> },
            { key: "method", header: "Método", sortValue: (r) => r.paymentMethod, hideOnMobile: true, defaultHidden: true, cell: (r) => <span className="text-[12.5px] text-muted">{r.paymentMethod ? PAYMENT_METHODS.names[r.paymentMethod] : "—"}</span> },
            { key: "next", header: "Próximo", sortValue: (r) => r.nextDate, hideOnMobile: true, cell: (r) => (r.isRecurring && r.nextDate ? <span className="text-[12.5px] text-sky">{formatDate(r.nextDate)}</span> : <span className="text-subtle">—</span>) },
            {
              key: "amount", header: "Monto", align: "right", hideOnMobile: true, sortValue: (r) => Number(r.amount),
              cell: (r) => <span className="num">{formatUSD(r.amount)}</span>,
              total: (rows) => <span className="num">{formatUSD(rows.reduce((a, r) => a + Number(r.amount), 0))}</span>,
            },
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
