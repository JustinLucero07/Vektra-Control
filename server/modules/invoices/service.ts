import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { invoices, payments, recurringCharges } from "../../db/schema";
import { addDays, nextPeriod, today } from "../../lib/dates";
import { fromCents, toCents } from "../../lib/money";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Status = (typeof invoices.$inferSelect)["status"];

/** Siguiente número correlativo del año: VK-2026-0001, VK-2026-0002… */
export async function nextInvoiceNumber(tx: Tx | typeof db, issueDate: string) {
  const year = issueDate.slice(0, 4);
  const prefix = `VK-${year}-`;
  const [row] = await tx
    .select({ max: sql<string | null>`MAX(${invoices.number})` })
    .from(invoices)
    .where(sql`${invoices.number} LIKE ${prefix + "%"}`);
  const last = row?.max ? Number(row.max.slice(prefix.length)) : 0;
  return `${prefix}${String(last + 1).padStart(4, "0")}`;
}

/** Inserta un cobro con número correlativo (reintenta si dos se crean a la vez). */
export async function insertInvoice(values: Omit<typeof invoices.$inferInsert, "number">) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const number = await nextInvoiceNumber(tx, values.issueDate);
        const [r] = await tx.insert(invoices).values({ ...values, number, status: computeStatus(values.amount, "0", values.dueDate) });
        return { id: r.insertId, number };
      });
    } catch (e) {
      const err = e as { cause?: { code?: string }; code?: string; message?: string };
      const code = err.cause?.code ?? err.code;
      if (code === "ER_DUP_ENTRY" && String(err.message ?? (err.cause as Error)?.message).includes("invoices_number_uq")) continue;
      throw e;
    }
  }
  throw new Error("No se pudo generar el número de cobro");
}

export function computeStatus(amount: string, paid: string, dueDate: string, current?: Status): Status {
  if (current === "anulado") return "anulado";
  if (toCents(paid) >= toCents(amount)) return "pagado";
  if (dueDate < today()) return "vencido";
  return toCents(paid) > 0 ? "parcial" : "pendiente";
}

/** Recalcula lo pagado y el estado de un cobro a partir de sus abonos. */
export async function refreshInvoice(id: number) {
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!inv) return;
  const [sum] = await db
    .select({ total: sql<string>`COALESCE(SUM(${payments.amount}), 0)` })
    .from(payments)
    .where(eq(payments.invoiceId, id));
  const paid = fromCents(toCents(sum?.total));
  await db
    .update(invoices)
    .set({ amountPaid: paid, status: computeStatus(inv.amount, paid, inv.dueDate, inv.status) })
    .where(eq(invoices.id, id));
}

/** Marca como vencidos los cobros cuya fecha límite ya pasó. */
export async function syncOverdue() {
  await db
    .update(invoices)
    .set({ status: "vencido" })
    .where(and(inArray(invoices.status, ["pendiente", "parcial"]), lt(invoices.dueDate, today())));
}

/**
 * Genera los cobros de los cargos recurrentes (mantenimientos) hasta el mes actual.
 * Idempotente: el índice único (cargo, mes) impide duplicados aunque se ejecute varias veces.
 */
export async function generateRecurringInvoices() {
  const now = today();
  const currentPeriod = now.slice(0, 7);
  const charges = await db.select().from(recurringCharges).where(eq(recurringCharges.isActive, true));
  let created = 0;

  for (const c of charges) {
    let period = c.lastGeneratedPeriod ? nextPeriod(c.lastGeneratedPeriod) : c.startDate.slice(0, 7);
    let lastDone = c.lastGeneratedPeriod;
    while (period <= currentPeriod) {
      const issueDate = `${period}-${String(c.dayOfMonth).padStart(2, "0")}`;
      if (issueDate < c.startDate) {
        // El primer mes empieza después del día de cobro: se cobra desde el mes siguiente.
        lastDone = period;
        period = nextPeriod(period);
        continue;
      }
      if (c.endDate && issueDate > c.endDate) break;
      if (issueDate > now) break; // aún no llega el día de cobro de este mes
      const [exists] = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(and(eq(invoices.recurringChargeId, c.id), eq(invoices.period, period)));
      if (!exists) {
        await insertInvoice({
          clientId: c.clientId,
          projectId: c.projectId,
          concept: `${c.concept} (${period})`,
          amount: c.amount,
          currency: c.currency,
          issueDate,
          dueDate: addDays(issueDate, c.dueDays),
          recurringChargeId: c.id,
          period,
        });
        created++;
      }
      lastDone = period;
      period = nextPeriod(period);
    }
    if (lastDone !== c.lastGeneratedPeriod) {
      await db.update(recurringCharges).set({ lastGeneratedPeriod: lastDone }).where(eq(recurringCharges.id, c.id));
    }
  }
  return created;
}
