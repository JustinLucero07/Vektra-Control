import { and, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import type { REMINDER_TYPES } from "@shared/enums";
import { db } from "../../db/client";
import { clients, expenses, invoices, licenses, apps, projects, reminderDismissals, reminders } from "../../db/schema";
import { addDays, today } from "../../lib/dates";
import { fromCents, toCents } from "../../lib/money";

export interface ReminderItem {
  key: string;
  type: (typeof REMINDER_TYPES.values)[number];
  title: string;
  subtitle: string | null;
  dueDate: string;
  daysLeft: number;
  link: string;
  amount?: string;
  manualId?: number;
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/**
 * Lista unificada de vencimientos: dominios, hosting, SSL, licencias, cobros, pagos recurrentes
 * y recordatorios manuales. Incluye vencidos (hasta 60 días atrás; cobros sin límite) y los próximos `days` días.
 */
export async function listReminders(days = 30, opts: { includeExpenses?: boolean } = {}): Promise<ReminderItem[]> {
  const now = today();
  const until = addDays(now, days);
  const since = addDays(now, -60);
  const items: ReminderItem[] = [];
  const push = (i: Omit<ReminderItem, "daysLeft">) => items.push({ ...i, daysLeft: daysBetween(now, i.dueDate) });
  const inRange = (d: string | null): d is string => !!d && d >= since && d <= until;

  const projectRows = await db
    .select({ p: projects, clientName: clients.name })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(and(isNull(projects.deletedAt), isNull(clients.deletedAt)));
  for (const { p, clientName } of projectRows) {
    const sub = `${clientName}${p.domain ? ` · ${p.domain}` : ""}`;
    if (inRange(p.domainRenewalDate)) push({ key: `project:${p.id}:domain:${p.domainRenewalDate}`, type: "dominio", title: `Renovar dominio ${p.domain ?? p.name}`, subtitle: `${clientName}${p.domainRegistrar ? ` · ${p.domainRegistrar}` : ""}`, dueDate: p.domainRenewalDate, link: `/proyectos?id=${p.id}` });
    if (inRange(p.hostingRenewalDate)) push({ key: `project:${p.id}:hosting:${p.hostingRenewalDate}`, type: "hosting", title: `Renovar hosting de ${p.name}`, subtitle: `${sub}${p.hostingProvider ? ` · ${p.hostingProvider}` : ""}`, dueDate: p.hostingRenewalDate, link: `/proyectos?id=${p.id}` });
    if (inRange(p.sslExpiryDate)) push({ key: `project:${p.id}:ssl:${p.sslExpiryDate}`, type: "ssl", title: `Certificado SSL de ${p.domain ?? p.name}`, subtitle: clientName, dueDate: p.sslExpiryDate, link: `/proyectos?id=${p.id}` });
  }

  const licenseRows = await db
    .select({ l: licenses, appName: apps.name, clientName: clients.name })
    .from(licenses)
    .innerJoin(apps, eq(apps.id, licenses.appId))
    .innerJoin(clients, eq(clients.id, licenses.clientId))
    .where(and(isNotNull(licenses.expiresAt), inArray(licenses.status, ["activa", "vencida"])));
  for (const { l, appName, clientName } of licenseRows) {
    if (inRange(l.expiresAt)) push({ key: `license:${l.id}:${l.expiresAt}`, type: "licencia", title: `Licencia de ${appName} vence`, subtitle: `${clientName} · ${l.licenseKey}`, dueDate: l.expiresAt, link: "/apps" });
  }

  const invoiceRows = await db
    .select({ i: invoices, clientName: clients.name })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(and(inArray(invoices.status, ["pendiente", "parcial", "vencido"]), lte(invoices.dueDate, until)));
  for (const { i, clientName } of invoiceRows) {
    const left = fromCents(toCents(i.amount) - toCents(i.amountPaid));
    push({ key: `invoice:${i.id}:${i.dueDate}`, type: "cobro", title: `Cobro ${i.number} – ${i.concept}`, subtitle: clientName, dueDate: i.dueDate, link: `/cobros?id=${i.id}`, amount: left });
  }

  if (opts.includeExpenses) {
    const expenseRows = await db.select().from(expenses).where(and(eq(expenses.isRecurring, true), isNotNull(expenses.nextDate), lte(expenses.nextDate, until)));
    for (const e of expenseRows) {
      if (inRange(e.nextDate)) push({ key: `expense:${e.id}:${e.nextDate}`, type: "gasto", title: `Pago: ${e.description}`, subtitle: e.vendor, dueDate: e.nextDate, link: "/gastos", amount: e.amount });
    }
  }

  const manual = await db
    .select({ r: reminders, clientName: clients.name })
    .from(reminders)
    .leftJoin(clients, eq(clients.id, reminders.clientId))
    .where(and(eq(reminders.status, "pendiente"), lte(reminders.dueDate, until)));
  for (const { r, clientName } of manual) {
    push({ key: `manual:${r.id}`, type: r.type, title: r.title, subtitle: clientName ?? r.notes, dueDate: r.dueDate, link: "/recordatorios", manualId: r.id });
  }

  const dismissed = new Set((await db.select({ k: reminderDismissals.sourceKey }).from(reminderDismissals)).map((d) => d.k));
  return items.filter((i) => !dismissed.has(i.key)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

