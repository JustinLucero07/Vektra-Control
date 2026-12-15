import { Router } from "express";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, pool } from "../../db/client";
import { clients, expenses, invoices, payments, vaultEntries } from "../../db/schema";
import { addDays, addMonths, monthRange, today } from "../../lib/dates";
import { z } from "zod";
import { parseQuery } from "../../middleware/validate";
import { getBusiness } from "../../lib/settings";
import { AUDIT_LABELS } from "@shared/audit";
import { fromCents, toCents } from "../../lib/money";
import { isAdmin } from "../../lib/route";
import { requireAuth } from "../../middleware/auth";
import { syncOverdue } from "../invoices/service";
import { listReminders } from "../reminders/service";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

const sumPayments = async (from: string, to: string) => {
  const [r] = await db.select({ v: sql<string>`COALESCE(SUM(${payments.amount}),0)` }).from(payments).where(and(gte(payments.paidAt, from), lte(payments.paidAt, to)));
  return fromCents(toCents(r?.v));
};
const sumExpenses = async (from: string, to: string) => {
  const [r] = await db.select({ v: sql<string>`COALESCE(SUM(${expenses.amount}),0)` }).from(expenses).where(and(gte(expenses.date, from), lte(expenses.date, to)));
  return fromCents(toCents(r?.v));
};

/**
 * Período completo elegido (mes, trimestre o año en curso) y el período anterior completo.
 * Se usa el período entero (no "hasta hoy") para que coincida con la gráfica: así también
 * cuentan los pagos y gastos registrados con fecha posterior a hoy dentro del mismo período.
 */
function periodRanges(period: "month" | "quarter" | "year", now: string) {
  let start: string;
  if (period === "month") start = `${now.slice(0, 7)}-01`;
  else if (period === "quarter") {
    const q = Math.floor((Number(now.slice(5, 7)) - 1) / 3) * 3 + 1;
    start = `${now.slice(0, 4)}-${String(q).padStart(2, "0")}-01`;
  } else start = `${now.slice(0, 4)}-01-01`;
  const months = period === "month" ? 1 : period === "quarter" ? 3 : 12;
  const end = addDays(addMonths(start, months), -1);
  const prevStart = addMonths(start, -months);
  return { cur: { from: start, to: end }, prev: { from: prevStart, to: addDays(start, -1) } };
}

const pct = (cur: number, prev: number) => (prev === 0 ? (cur === 0 ? 0 : null) : Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10);

dashboardRouter.get("/", async (req, res) => {
  await syncOverdue();
  const admin = isAdmin(req);
  const { period } = parseQuery(z.object({ period: z.enum(["month", "quarter", "year"]).default("month") }), req);
  const now = today();
  const month = monthRange(now);
  const yearStart = `${now.slice(0, 4)}-01-01`;
  const yearEnd = `${now.slice(0, 4)}-12-31`;
  const { cur, prev } = periodRanges(period, now);
  const seriesStart = addMonths(month.start, -11);

  const [incomeMonth, incomeYear, expMonth, expYear] = await Promise.all([
    sumPayments(month.start, month.end),
    sumPayments(yearStart, yearEnd),
    admin ? sumExpenses(month.start, month.end) : Promise.resolve("0.00"),
    admin ? sumExpenses(yearStart, yearEnd) : Promise.resolve("0.00"),
  ]);

  const [pIncome, pPrevIncome, pExp, pPrevExp] = await Promise.all([
    sumPayments(cur.from, cur.to),
    sumPayments(prev.from, prev.to),
    admin ? sumExpenses(cur.from, cur.to) : Promise.resolve("0.00"),
    admin ? sumExpenses(prev.from, prev.to) : Promise.resolve("0.00"),
  ]);
  const ci = Number(pIncome), pi = Number(pPrevIncome), ce = Number(pExp), pe = Number(pPrevExp);

  const [pending] = await db
    .select({
      total: sql<string>`COALESCE(SUM(${invoices.amount} - ${invoices.amountPaid}),0)`,
      count: sql<number>`COUNT(*)`,
      overdue: sql<string>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'vencido' THEN ${invoices.amount} - ${invoices.amountPaid} ELSE 0 END),0)`,
      overdueCount: sql<number>`SUM(CASE WHEN ${invoices.status} = 'vencido' THEN 1 ELSE 0 END)`,
    })
    .from(invoices)
    .where(inArray(invoices.status, ["pendiente", "parcial", "vencido"]));

  const incomeSeries = await db
    .select({ m: sql<string>`DATE_FORMAT(${payments.paidAt}, '%Y-%m')`, v: sql<string>`SUM(${payments.amount})` })
    .from(payments)
    .where(gte(payments.paidAt, seriesStart))
    .groupBy(sql`DATE_FORMAT(${payments.paidAt}, '%Y-%m')`);
  const expenseSeries = admin
    ? await db
        .select({ m: sql<string>`DATE_FORMAT(${expenses.date}, '%Y-%m')`, v: sql<string>`SUM(${expenses.amount})` })
        .from(expenses)
        .where(gte(expenses.date, seriesStart))
        .groupBy(sql`DATE_FORMAT(${expenses.date}, '%Y-%m')`)
    : [];
  const series = Array.from({ length: 12 }, (_, i) => {
    const m = addMonths(seriesStart, i).slice(0, 7);
    return {
      month: m,
      income: Number(incomeSeries.find((r) => r.m === m)?.v ?? 0),
      expenses: Number(expenseSeries.find((r) => r.m === m)?.v ?? 0),
    };
  });

  const openInvoices = await db
    .select({ id: invoices.id, number: invoices.number, concept: invoices.concept, dueDate: invoices.dueDate, status: invoices.status, amount: invoices.amount, amountPaid: invoices.amountPaid, clientName: clients.name })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(inArray(invoices.status, ["pendiente", "parcial", "vencido"]))
    .orderBy(asc(invoices.dueDate))
    .limit(6);

  // Gastos por categoría del período
  const [catRows] = admin
    ? await pool.query(
        `SELECT ec.name, ec.color, SUM(e.amount) total FROM expenses e JOIN expense_categories ec ON ec.id = e.category_id
         WHERE e.date BETWEEN ? AND ? GROUP BY ec.id ORDER BY total DESC`,
        [cur.from, cur.to],
      )
    : [[]];
  // Flujo de caja de los últimos 6 meses: facturado vs. cobrado
  const flowStart = addMonths(month.start, -5);
  const [billedRows] = await pool.query(
    `SELECT DATE_FORMAT(issue_date,'%Y-%m') m, SUM(amount) v FROM invoices WHERE status <> 'anulado' AND issue_date >= ? GROUP BY m`,
    [flowStart],
  );
  const cashflow = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(flowStart, i).slice(0, 7);
    return {
      month: m,
      billed: Number((billedRows as { m: string; v: string }[]).find((r) => r.m === m)?.v ?? 0),
      collected: Number(incomeSeries.find((r) => r.m === m)?.v ?? 0),
    };
  });
  // Actividad reciente (solo admin)
  const [activityRows] = admin
    ? await pool.query(
        `SELECT a.id, a.action, a.entity_type entityType, a.metadata, a.created_at createdAt, u.name userName
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
         WHERE a.action NOT IN ('auth.login.password_ok','system.jobs') ORDER BY a.id DESC LIMIT 8`,
      )
    : [[]];
  const business = await getBusiness();

  const reminders = await listReminders(30, { includeExpenses: admin });
  const renewals = reminders.filter((r) => r.type !== "cobro").slice(0, 8);

  const [countRows] = await pool.query(`SELECT
      (SELECT COUNT(*) FROM clients WHERE deleted_at IS NULL AND status = 'activo') AS clients,
      (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL) AS projects,
      (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL AND status = 'mantenimiento') AS maintenance,
      (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL AND status = 'en_desarrollo') AS inDevelopment,
      (SELECT COALESCE(SUM(amount),0) FROM recurring_charges WHERE is_active = 1) AS mrr`);
  const counts = (countRows as Record<string, string | number>[])[0];
  const [vault] = await db.select({ n: sql<number>`COUNT(*)` }).from(vaultEntries);

  res.json({
    period: {
      key: period,
      from: cur.from,
      to: cur.to,
      income: ci.toFixed(2),
      expenses: admin ? ce.toFixed(2) : null,
      profit: admin ? (ci - ce).toFixed(2) : null,
      change: { income: pct(ci, pi), expenses: admin ? pct(ce, pe) : null, profit: admin ? pct(ci - ce, pi - pe) : null },
    },
    goal: business.monthlyGoal ? { target: business.monthlyGoal, current: incomeMonth } : null,
    categories: (catRows as { name: string; color: string; total: string }[]).map((c) => ({ name: c.name, color: c.color, total: Number(c.total) })),
    cashflow,
    activity: (activityRows as { id: number; action: string; entityType: string | null; metadata: unknown; createdAt: string; userName: string | null }[]).map((a) => {
      const meta = typeof a.metadata === "string" ? JSON.parse(a.metadata) : a.metadata;
      const m = (meta ?? {}) as Record<string, unknown>;
      return {
        id: a.id,
        label: AUDIT_LABELS[a.action] ?? a.action,
        action: a.action,
        detail: (m.title ?? m.name ?? m.number ?? m.description ?? m.concept ?? null) as string | null,
        amount: (m.amount as string | undefined) ?? null,
        userName: a.userName,
        createdAt: a.createdAt,
      };
    }),
    month: { income: incomeMonth, expenses: admin ? expMonth : null, profit: admin ? fromCents(toCents(incomeMonth) - toCents(expMonth)) : null },
    year: { income: incomeYear, expenses: admin ? expYear : null, profit: admin ? fromCents(toCents(incomeYear) - toCents(expYear)) : null },
    pending: {
      total: fromCents(toCents(pending?.total)),
      count: Number(pending?.count ?? 0),
      overdue: fromCents(toCents(pending?.overdue)),
      overdueCount: Number(pending?.overdueCount ?? 0),
    },
    series,
    openInvoices,
    renewals,
    alerts: reminders.filter((r) => r.daysLeft <= 7).length,
    counts: {
      clients: Number(counts?.clients ?? 0),
      projects: Number(counts?.projects ?? 0),
      maintenance: Number(counts?.maintenance ?? 0),
      inDevelopment: Number(counts?.inDevelopment ?? 0),
      mrr: Number(counts?.mrr ?? 0).toFixed(2),
      vault: Number(vault?.n ?? 0),
    },
  });
});


/** Detalle de un mes (al pulsar la gráfica): pagos recibidos y gastos, con totales. */
dashboardRouter.get("/month", async (req, res) => {
  const { m } = parseQuery(z.object({ m: z.string().regex(/^\d{4}-\d{2}$/, "Mes no válido") }), req);
  const from = `${m}-01`;
  const to = addDays(addMonths(from, 1), -1);
  const [payRows] = await pool.query(
    `SELECT pa.id, pa.paid_at paidAt, pa.amount, pa.method, pa.reference, i.id invoiceId, i.number, i.concept, c.name clientName
     FROM payments pa JOIN invoices i ON i.id = pa.invoice_id JOIN clients c ON c.id = i.client_id
     WHERE pa.paid_at BETWEEN ? AND ? ORDER BY pa.paid_at, pa.id`,
    [from, to],
  );
  const [expRows] = isAdmin(req)
    ? await pool.query(
        `SELECT e.id, e.date, e.amount, e.description, e.vendor, ec.name categoryName, ec.color categoryColor
         FROM expenses e JOIN expense_categories ec ON ec.id = e.category_id WHERE e.date BETWEEN ? AND ? ORDER BY e.date, e.id`,
        [from, to],
      )
    : [[]];
  const payments = (payRows as { amount: string }[]).map((p) => ({ ...p, amount: Number(p.amount) }));
  const expenses = (expRows as { amount: string }[]).map((e) => ({ ...e, amount: Number(e.amount) }));
  const income = payments.reduce((a, p) => a + p.amount, 0);
  const spent = expenses.reduce((a, e) => a + e.amount, 0);
  res.json({
    month: m, from, to, today: today(), payments, expenses,
    totals: { income: income.toFixed(2), expenses: isAdmin(req) ? spent.toFixed(2) : null, profit: isAdmin(req) ? (income - spent).toFixed(2) : null },
  });
});
