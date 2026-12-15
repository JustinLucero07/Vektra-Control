import { lt } from "drizzle-orm";
import { db } from "../db/client";
import { loginAttempts, notificationLog } from "../db/schema";
import { audit } from "../lib/audit";
import { formatDateEs } from "../lib/format";
import { mailConfigured, sendMail } from "../lib/mailer";
import { purgeExpiredSessions } from "../lib/session";
import { expireLicenses } from "../modules/apps/routes";
import { generateRecurringExpenses } from "../modules/expenses/routes";
import { generateRecurringInvoices, syncOverdue } from "../modules/invoices/service";
import { listReminders, type ReminderItem } from "../modules/reminders/service";
import { env } from "../config/env";

let running: Promise<JobSummary> | null = null;

export interface JobSummary {
  invoicesCreated: number;
  expensesCreated: number;
  emailSent: boolean;
  alerts: number;
  ranAt: string;
}

const threshold = (d: number) => (d < 0 ? "vencido" : d <= 1 ? "1d" : d <= 7 ? "7d" : d <= 30 ? "30d" : null);

/** Envía un solo correo-resumen con los vencimientos que crucen un umbral nuevo (30, 7, 1 días o vencido). */
async function sendReminderDigest() {
  if (!mailConfigured()) return { sent: false, count: 0 };
  const items = await listReminders(30, { includeExpenses: true });
  const already = await db.select().from(notificationLog);
  const sent = new Set(already.map((n) => `${n.sourceKey}|${n.threshold}`));
  const due: (ReminderItem & { th: string })[] = [];
  for (const i of items) {
    const th = threshold(i.daysLeft);
    if (th && !sent.has(`${i.key}|${th}`)) due.push({ ...i, th });
  }
  if (!due.length) return { sent: false, count: 0 };

  const when = (d: number) => (d < 0 ? `venció hace ${-d} día${d === -1 ? "" : "s"}` : d === 0 ? "vence HOY" : `vence en ${d} día${d === 1 ? "" : "s"}`);
  const rows = due
    .map(
      (i) => `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #1e2633;color:${i.daysLeft < 0 ? "#F2576B" : i.daysLeft <= 7 ? "#F5B544" : "#E8ECF3"};white-space:nowrap">${when(i.daysLeft)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #1e2633;color:#E8ECF3">${escapeHtml(i.title)}<br><span style="color:#8691A5;font-size:12px">${escapeHtml(i.subtitle ?? "")} · ${formatDateEs(i.dueDate)}${i.amount ? ` · $${i.amount}` : ""}</span></td>
      </tr>`,
    )
    .join("");
  const html = `<div style="background:#07090E;padding:24px;font-family:Inter,Segoe UI,Arial,sans-serif">
    <div style="max-width:600px;margin:0 auto;background:#0D1118;border:1px solid #1E2633;border-radius:14px;overflow:hidden">
      <div style="padding:20px 24px;border-bottom:1px solid #1E2633"><strong style="color:#E8ECF3;font-size:16px">Vektra Control</strong>
      <span style="color:#8691A5;font-size:13px"> · ${due.length} vencimiento${due.length === 1 ? "" : "s"} por atender</span></div>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
      <div style="padding:16px 24px"><a href="${env.APP_URL}/recordatorios" style="color:#2FA6F2">Abrir recordatorios →</a></div>
    </div></div>`;
  const text = due.map((i) => `- ${when(i.daysLeft)}: ${i.title} (${i.subtitle ?? ""}) ${i.dueDate}`).join("\n");
  await sendMail(`Vektra Control · ${due.length} vencimiento${due.length === 1 ? "" : "s"} próximos`, html, text);
  await db.insert(notificationLog).ignore().values(due.map((i) => ({ sourceKey: i.key, threshold: i.th, sentAt: new Date() })));
  return { sent: true, count: due.length };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Tareas programadas. Las llama el cron de hPanel, el temporizador interno y el arranque. */
export function runJobs(source: "cron" | "timer" | "startup" | "manual"): Promise<JobSummary> {
  running ??= (async () => {
    try {
      const invoicesCreated = await generateRecurringInvoices();
      await syncOverdue();
      await expireLicenses();
      const expensesCreated = await generateRecurringExpenses();
      let mail = { sent: false, count: 0 };
      try {
        mail = await sendReminderDigest();
      } catch (e) {
        console.error("[jobs] error enviando correo:", e);
      }
      await purgeExpiredSessions();
      await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, new Date(Date.now() - 90 * 86_400_000)));
      const summary = { invoicesCreated, expensesCreated, emailSent: mail.sent, alerts: mail.count, ranAt: new Date().toISOString() };
      if (invoicesCreated || expensesCreated || mail.sent || source === "cron") {
        await audit(null, { action: "system.jobs", userId: null, metadata: { source, ...summary } });
      }
      return summary;
    } finally {
      running = null;
    }
  })();
  return running;
}
