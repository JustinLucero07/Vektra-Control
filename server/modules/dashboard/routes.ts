import { Router } from "express";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, pool } from "../../db/client";
import { clients, expenses, invoices, payments, vaultEntries } from "../../db/schema";
import { addMonths, monthRange, today } from "../../lib/dates";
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

dashboardRouter.get("/", async (req, res) => {
  await syncOverdue();
  const admin = isAdmin(req);
  const now = today();
  const month = monthRange(now);
  const yearStart = `${now.slice(0, 4)}-01-01`;
  const yearEnd = `${now.slice(0, 4)}-12-31`;
  const seriesStart = addMonths(month.start, -11);

  const [incomeMonth, incomeYear, expMonth, expYear] = await Promise.all([
    sumPayments(month.start, month.end),
    sumPayments(yearStart, yearEnd),
    admin ? sumExpenses(month.start, month.end) : Promise.resolve("0.00"),
    admin ? sumExpenses(yearStart, yearEnd) : Promise.resolve("0.00"),
  ]);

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

