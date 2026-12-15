import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Copy, FileText, Mail, MessageCircle, Pencil, RotateCcw, Send, Trash2, X } from "lucide-react";
import { useQuery as useBusinessQuery } from "@tanstack/react-query";
import type { Business } from "@shared/schemas";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { toast } from "sonner";
import { PAYMENT_METHODS } from "@shared/enums";
import { invoiceSchema, paymentSchema } from "@shared/schemas";
import { FormDialog } from "@/components/FormDialog";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { SelectField, TextareaField } from "@/components/ui/Inputs";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { formatDate, formatUSD } from "@/lib/format";
import { toOptions, useClientOptions, useProjectOptions } from "@/lib/queries";
import { InvoiceStatus, plusDays, todayISO } from "@/lib/status";
import { useForm } from "@/lib/useForm";

export interface Invoice {
  id: number; number: string; clientId: number; clientName: string; projectId: number | null; projectName: string | null;
  concept: string; amount: string; amountPaid: string; currency: string; issueDate: string; dueDate: string; status: string;
  recurringChargeId: number | null; period: string | null; notes: string | null;
  clientEmail?: string | null; clientPhone?: string | null; clientWhatsapp?: string | null;
}
interface Payment { id: number; amount: string; paidAt: string; method: keyof typeof PAYMENT_METHODS.names; reference: string | null; notes: string | null; userName: string | null }

const useRefreshBilling = () => {
  const qc = useQueryClient();
  return () => ["invoices", "invoice", "client", "clients", "dashboard", "reminders"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
};

export function InvoiceForm({ invoice, onClose, onCreated }: { invoice?: Invoice; onClose: () => void; onCreated?: (id: number) => void }) {
  const refresh = useRefreshBilling();
  const clients = useClientOptions();
  const today = todayISO();
  const f = useForm({
    clientId: invoice ? String(invoice.clientId) : "", projectId: invoice?.projectId ? String(invoice.projectId) : "",
    concept: invoice?.concept ?? "", amount: invoice?.amount ?? "", issueDate: invoice?.issueDate ?? today,
    dueDate: invoice?.dueDate ?? plusDays(today, 7), notes: invoice?.notes ?? "",
  });
  const projects = useProjectOptions(f.values.clientId);
  const save = async () => {
    let id = invoice?.id;
    const ok = await f.submit(invoiceSchema, async (data) => {
      const r = await api<{ id: number; number: string }>(invoice ? `/invoices/${invoice.id}` : "/invoices", { method: invoice ? "PATCH" : "POST", body: data });
      if (!invoice) {
        id = r.id;
        toast.success(`Cobro ${r.number} creado`);
      } else toast.success("Cobro actualizado");
    });
    if (ok) {
      refresh();
      onClose();
      if (!invoice && id) onCreated?.(id);
    }
  };
  return (
    <FormDialog title={invoice ? `Editar ${invoice.number}` : "Nuevo cobro"} description="Moneda: USD." onClose={onClose} onSubmit={save} submitting={f.submitting}>
      <SelectField label="Cliente" placeholder="Selecciona…" options={clients.data ?? []} {...f.field("clientId")} onChange={(e) => { f.set("clientId", e.target.value); f.set("projectId", ""); }} />
      <SelectField label="Proyecto" optional placeholder="Sin proyecto" options={projects.data ?? []} {...f.field("projectId")} />
      <Field label="Concepto" className="sm:col-span-2" placeholder="Desarrollo de sitio web – 50% anticipo" {...f.field("concept")} />
      <Field label="Monto (USD)" inputMode="decimal" placeholder="0.00" {...f.field("amount")} />
      <div className="hidden sm:block" />
      <Field label="Fecha de emisión" type="date" {...f.field("issueDate")} />
      <Field label="Fecha límite de pago" type="date" {...f.field("dueDate")} />
      <TextareaField label="Notas" optional className="sm:col-span-2" rows={2} {...f.field("notes")} />
    </FormDialog>
  );
}

export function InvoiceDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const refresh = useRefreshBilling();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { data: inv, isLoading } = useQuery({ queryKey: ["invoice", id], queryFn: () => api<Invoice & { payments: Payment[] }>(`/invoices/${id}`) });

  const remaining = inv ? Math.max(0, Number(inv.amount) - Number(inv.amountPaid)) : 0;
  const pct = inv ? Math.min(100, (Number(inv.amountPaid) / Number(inv.amount)) * 100) : 0;
  const run = async (fn: () => Promise<unknown>, msg: string, close = false) => {
    try {
      await fn();
      toast.success(msg);
      refresh();
      if (close) onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (editing && inv) return <InvoiceForm invoice={inv} onClose={() => setEditing(false)} />;

  return (
    <Dialog open onClose={onClose} size="lg" title={inv ? `Cobro ${inv.number}` : "Cobro"} description={inv ? `${inv.clientName}${inv.projectName ? ` · ${inv.projectName}` : ""}` : undefined}>
      {isLoading || !inv ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-2" />
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-line bg-surface-2/50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14px] font-medium">{inv.concept}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">Emitido {formatDate(inv.issueDate)} · vence {formatDate(inv.dueDate)}</p>
              </div>
              <InvoiceStatus s={inv.status} />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <p className="eyebrow text-[10px]">Pagado</p>
                <p className="num text-[20px] text-success">{formatUSD(inv.amountPaid)}</p>
              </div>
              <div className="text-right">
                <p className="eyebrow text-[10px]">Total</p>
                <p className="num text-[20px]">{formatUSD(inv.amount)}</p>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
            {inv.notes && <p className="mt-3 whitespace-pre-wrap text-[12.5px] text-muted">{inv.notes}</p>}
          </div>

          <div>
            <h3 className="eyebrow mb-2">Abonos</h3>
            {inv.payments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-[13px] text-subtle">Aún no hay abonos registrados.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {inv.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="num text-[13.5px] text-success">{formatUSD(p.amount)}</p>
                      <p className="truncate text-[12px] text-muted">
                        {formatDate(p.paidAt)} · {PAYMENT_METHODS.names[p.method]}{p.reference ? ` · ${p.reference}` : ""}{p.userName ? ` · ${p.userName}` : ""}
                      </p>
                    </div>
                    <a
                      href={`/imprimir/recibo/${p.id}`}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-sky hover:bg-surface-3"
                      title="Recibo en PDF"
                    >
                      <FileText className="size-3.5" /> Recibo
                    </a>
                    {isAdmin && (
                      <button
                        onClick={async () => (await confirm({ title: "¿Eliminar este abono?", danger: true, confirmLabel: "Eliminar" })) && run(() => api(`/invoices/payments/${p.id}`, { method: "DELETE" }), "Abono eliminado")}
                        className="grid size-7 place-items-center rounded-md text-subtle hover:bg-surface-3 hover:text-danger"
                        aria-label="Eliminar abono"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {remaining > 0 && inv.status !== "anulado" && <PaymentForm invoiceId={inv.id} remaining={remaining} onDone={refresh} />}

          {(isAdmin || remaining > 0) && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {remaining > 0 && inv.status !== "anulado" && <PaymentReminder inv={inv} remaining={remaining} />}
              {isAdmin && <Button variant="secondary" size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>Editar</Button>}
              {isAdmin && <Button variant="secondary" size="sm" icon={inv.status === "anulado" ? <RotateCcw className="size-3.5" /> : <Ban className="size-3.5" />} onClick={() => run(() => api(`/invoices/${inv.id}/cancel`, { method: "POST", body: {} }), inv.status === "anulado" ? "Cobro reactivado" : "Cobro anulado")}>
                {inv.status === "anulado" ? "Reactivar" : "Anular"}
              </Button>}
              {isAdmin && Number(inv.amountPaid) === 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-danger hover:text-danger"
                  icon={<Trash2 className="size-3.5" />}
                  onClick={async () => (await confirm({ title: `¿Eliminar ${inv.number}?`, danger: true, confirmLabel: "Eliminar" })) && run(() => api(`/invoices/${inv.id}`, { method: "DELETE" }), "Cobro eliminado", true)}
                >
                  Eliminar
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

function PaymentForm({ invoiceId, remaining, onDone }: { invoiceId: number; remaining: number; onDone: () => void }) {
  const f = useForm({ amount: remaining.toFixed(2), paidAt: todayISO(), method: "transferencia", reference: "", notes: "" });
  const save = async () => {
    const ok = await f.submit(paymentSchema, (data) => api(`/invoices/${invoiceId}/payments`, { method: "POST", body: data }));
    if (ok) {
      toast.success("Abono registrado");
      onDone();
    }
  };
  return (
    <form
      className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className="text-[13.5px] font-medium sm:col-span-2">Registrar abono <span className="font-normal text-muted">· saldo {formatUSD(remaining)}</span></p>
      <Field label="Monto (USD)" inputMode="decimal" {...f.field("amount")} />
      <Field label="Fecha" type="date" {...f.field("paidAt")} />
      <SelectField label="Método" options={toOptions(PAYMENT_METHODS)} {...f.field("method")} />
      <Field label="Referencia" optional placeholder="N.º de transferencia" {...f.field("reference")} />
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" loading={f.submitting}>Registrar abono</Button>
      </div>
    </form>
  );
}


/** Mensaje de recordatorio de pago listo para WhatsApp, correo o copiar. */
function PaymentReminder({ inv, remaining }: { inv: Invoice; remaining: number }) {
  const { data: business } = useBusinessQuery({ queryKey: ["business"], queryFn: () => api<Business>("/settings/business"), staleTime: 300_000 });
  const firstName = inv.clientName.split(" ")[0];
  const overdue = inv.status === "vencido";
  const message = [
    `Hola ${firstName}, te saluda ${business?.name ?? "VektraSystems"}.`,
    overdue
      ? `Te recordamos que el cobro ${inv.number} (${inv.concept}) venció el ${formatDate(inv.dueDate)} y tiene un saldo pendiente de ${formatUSD(remaining)}.`
      : `Te recordamos que el cobro ${inv.number} (${inv.concept}) por ${formatUSD(remaining)} vence el ${formatDate(inv.dueDate)}.`,
    business?.paymentInfo ? `\nDatos para el pago:\n${business.paymentInfo}` : "",
    "\nCuando realices el pago, por favor envíanos el comprobante. ¡Gracias!",
  ].filter(Boolean).join("\n");
  const phone = (inv.clientWhatsapp ?? inv.clientPhone ?? "").replace(/\D/g, "").replace(/^0/, "593");
  const subject = `${overdue ? "Pago vencido" : "Recordatorio de pago"} · ${inv.number}`;

  return (
    <Popover
      className="w-[250px]"
      trigger={({ toggle }) => <Button variant="secondary" size="sm" icon={<Send className="size-3.5" />} onClick={toggle}>Recordar pago</Button>}
    >
      {(close) => (
        <div>
          {phone ? (
            <MenuItem icon={<MessageCircle className="size-4 text-success" />} onClick={() => { window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank", "noopener"); close(); }}>
              Enviar por WhatsApp
            </MenuItem>
          ) : (
            <p className="px-2.5 py-2 text-[12px] text-subtle">Agrega un teléfono al cliente para usar WhatsApp.</p>
          )}
          {inv.clientEmail && (
            <MenuItem icon={<Mail className="size-4 text-sky" />} onClick={() => { window.location.href = `mailto:${inv.clientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`; close(); }}>
              Enviar por correo
            </MenuItem>
          )}
          <MenuItem icon={<Copy className="size-4" />} onClick={async () => { await navigator.clipboard.writeText(message); toast.success("Mensaje copiado"); close(); }}>
            Copiar mensaje
          </MenuItem>
        </div>
      )}
    </Popover>
  );
}
