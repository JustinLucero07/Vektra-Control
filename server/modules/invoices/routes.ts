import { Router } from "express";
import { and, desc, eq, gte, like, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { invoiceSchema, paymentSchema, recurringSchema } from "@shared/schemas";
import { INVOICE_STATUS } from "@shared/enums";
import { db } from "../../db/client";
import { clients, invoices, payments, projects, recurringCharges, users } from "../../db/schema";
import { audit } from "../../lib/audit";
import { badRequest, notFound } from "../../lib/http";
import { toCents } from "../../lib/money";
import { changedFields, paramId } from "../../lib/route";
import { requireAuth, requireRole } from "../../middleware/auth";
import { getBusiness } from "../../lib/settings";
import { parseBody, parseQuery } from "../../middleware/validate";
import { computeStatus, generateRecurringInvoices, insertInvoice, refreshInvoice, syncOverdue } from "./service";

export const invoicesRouter = Router();
invoicesRouter.use(requireAuth);
const adminOnly = requireRole("admin");

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.union([z.enum(INVOICE_STATUS.values), z.literal("abiertos")]).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  min: z.coerce.number().min(0).optional(),
  max: z.coerce.number().min(0).optional(),
});

invoicesRouter.get("/", async (req, res) => {
  await syncOverdue();
  const q = parseQuery(listQuery, req);
  const where: SQL[] = [];
  if (q.status === "abiertos") where.push(sql`${invoices.status} IN ('pendiente','parcial','vencido')`);
  else if (q.status) where.push(eq(invoices.status, q.status));
  if (q.clientId) where.push(eq(invoices.clientId, q.clientId));
  if (q.from) where.push(gte(invoices.issueDate, q.from));
  if (q.to) where.push(lte(invoices.issueDate, q.to));
  if (q.projectId) where.push(eq(invoices.projectId, q.projectId));
  if (q.min !== undefined) where.push(gte(invoices.amount, q.min.toFixed(2)));
  if (q.max !== undefined) where.push(lte(invoices.amount, q.max.toFixed(2)));
  if (q.q) {
    const term = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(or(like(invoices.number, term), like(invoices.concept, term), like(clients.name, term))!);
  }
  const rows = await db
    .select({ invoice: invoices, clientName: clients.name, projectName: projects.name })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(invoices.issueDate), desc(invoices.id))
    .limit(1000);
  res.json(rows.map((r) => ({ ...r.invoice, clientName: r.clientName, projectName: r.projectName })));
});

invoicesRouter.get("/options", async (_req, res) => {
  res.json(
    await db
      .select({ id: invoices.id, number: invoices.number, concept: invoices.concept, clientId: invoices.clientId })
      .from(invoices)
      .orderBy(desc(invoices.id))
      .limit(500),
  );
});

invoicesRouter.get("/:id", async (req, res) => {
  const id = paramId(req);
  const [row] = await db
    .select({ invoice: invoices, clientName: clients.name, clientEmail: clients.email, clientPhone: clients.phone, clientWhatsapp: clients.whatsapp, projectName: projects.name })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .where(eq(invoices.id, id));
  if (!row) throw notFound("Cobro no encontrado");
  const pays = await db
    .select({ payment: payments, userName: users.name })
    .from(payments)
    .leftJoin(users, eq(users.id, payments.createdBy))
    .where(eq(payments.invoiceId, id))
    .orderBy(desc(payments.paidAt), desc(payments.id));
  res.json({ ...row.invoice, clientName: row.clientName, clientEmail: row.clientEmail, clientPhone: row.clientPhone, clientWhatsapp: row.clientWhatsapp, projectName: row.projectName, payments: pays.map((p) => ({ ...p.payment, userName: p.userName })) });
});

invoicesRouter.post("/", adminOnly, async (req, res) => {
  const input = parseBody(invoiceSchema, req);
  const { id, number } = await insertInvoice({ ...input, currency: "USD" });
  await audit(req, { action: "invoice.create", entityType: "invoice", entityId: id, metadata: { number, amount: input.amount } });
  res.status(201).json({ id, number });
});

invoicesRouter.patch("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!before) throw notFound("Cobro no encontrado");
  const input = parseBody(invoiceSchema, req);
  if (toCents(input.amount) < toCents(before.amountPaid)) {
    throw badRequest("El monto no puede ser menor a lo ya abonado", { fields: { amount: `Ya se abonaron $${before.amountPaid}` } });
  }
  await db.update(invoices).set(input).where(eq(invoices.id, id));
  await refreshInvoice(id);
  await audit(req, { action: "invoice.update", entityType: "invoice", entityId: id, metadata: { number: before.number, changed: changedFields(before, input) } });
  res.json({ ok: true });
});

/** Anular / reactivar (no se borran cobros con abonos). */
invoicesRouter.post("/:id/cancel", adminOnly, async (req, res) => {
  const id = paramId(req);
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!inv) throw notFound("Cobro no encontrado");
  const cancel = inv.status !== "anulado";
  await db
    .update(invoices)
    .set({ status: cancel ? "anulado" : computeStatus(inv.amount, inv.amountPaid, inv.dueDate) })
    .where(eq(invoices.id, id));
  await audit(req, { action: cancel ? "invoice.cancel" : "invoice.restore", entityType: "invoice", entityId: id, metadata: { number: inv.number } });
  res.json({ ok: true });
});

invoicesRouter.delete("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!inv) throw notFound("Cobro no encontrado");
  if (toCents(inv.amountPaid) > 0) throw badRequest("Tiene abonos registrados: anúlalo en vez de eliminarlo");
  await db.delete(invoices).where(eq(invoices.id, id));
  await audit(req, { action: "invoice.delete", entityType: "invoice", entityId: id, metadata: { number: inv.number } });
  res.json({ ok: true });
});

// ── Abonos (el asistente también puede registrarlos) ─────────────────
invoicesRouter.post("/:id/payments", async (req, res) => {
  const id = paramId(req);
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!inv) throw notFound("Cobro no encontrado");
  if (inv.status === "anulado") throw badRequest("El cobro está anulado");
  const input = parseBody(paymentSchema, req);
  const remaining = toCents(inv.amount) - toCents(inv.amountPaid);
  if (toCents(input.amount) > remaining) {
    throw badRequest("El abono supera el saldo pendiente", { fields: { amount: `Saldo pendiente: $${(remaining / 100).toFixed(2)}` } });
  }
  const [r] = await db.insert(payments).values({ ...input, invoiceId: id, createdBy: req.user!.id });
  await refreshInvoice(id);
  await audit(req, { action: "payment.create", entityType: "invoice", entityId: id, metadata: { number: inv.number, amount: input.amount, method: input.method } });
  res.status(201).json({ id: r.insertId });
});

invoicesRouter.delete("/payments/:paymentId", adminOnly, async (req, res) => {
  const pid = paramId(req, "paymentId");
  const [p] = await db.select().from(payments).where(eq(payments.id, pid));
  if (!p) throw notFound("Abono no encontrado");
  await db.delete(payments).where(eq(payments.id, pid));
  await refreshInvoice(p.invoiceId);
  await audit(req, { action: "payment.delete", entityType: "invoice", entityId: p.invoiceId, metadata: { amount: p.amount } });
  res.json({ ok: true });
});

/** Datos para imprimir el recibo de un abono (PDF desde el navegador). */
invoicesRouter.get("/payments/:paymentId/receipt", async (req, res) => {
  const pid = paramId(req, "paymentId");
  const [row] = await db
    .select({ payment: payments, invoice: invoices, client: clients, projectName: projects.name })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .where(eq(payments.id, pid));
  if (!row) throw notFound("Abono no encontrado");
  // Número de recibo: año + id del abono (estable y único).
  const receiptNumber = `R-${row.payment.paidAt.slice(0, 4)}-${String(row.payment.id).padStart(5, "0")}`;
  res.json({
    receiptNumber,
    payment: row.payment,
    invoice: { number: row.invoice.number, concept: row.invoice.concept, amount: row.invoice.amount, amountPaid: row.invoice.amountPaid, status: row.invoice.status, issueDate: row.invoice.issueDate, dueDate: row.invoice.dueDate },
    client: { name: row.client.name, company: row.client.company, idType: row.client.idType, idNumber: row.client.idNumber, email: row.client.email, phone: row.client.phone, address: row.client.address, city: row.client.city },
    projectName: row.projectName,
    business: await getBusiness(),
  });
});

// ── Cobros recurrentes ───────────────────────────────────────────────
export const recurringRouter = Router();
recurringRouter.use(requireAuth, adminOnly);

recurringRouter.get("/", async (_req, res) => {
  const rows = await db
    .select({ charge: recurringCharges, clientName: clients.name, projectName: projects.name })
    .from(recurringCharges)
    .innerJoin(clients, eq(clients.id, recurringCharges.clientId))
    .leftJoin(projects, eq(projects.id, recurringCharges.projectId))
    .orderBy(desc(recurringCharges.isActive), clients.name);
  res.json(rows.map((r) => ({ ...r.charge, clientName: r.clientName, projectName: r.projectName })));
});

recurringRouter.post("/", async (req, res) => {
  const input = parseBody(recurringSchema, req);
  const [r] = await db.insert(recurringCharges).values(input);
  const created = await generateRecurringInvoices();
  await audit(req, { action: "recurring.create", entityType: "recurring", entityId: r.insertId, metadata: { concept: input.concept, amount: input.amount } });
  res.status(201).json({ id: r.insertId, created });
});

recurringRouter.patch("/:id", async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(recurringCharges).where(eq(recurringCharges.id, id));
  if (!before) throw notFound("Cobro recurrente no encontrado");
  const input = parseBody(recurringSchema, req);
  await db.update(recurringCharges).set(input).where(eq(recurringCharges.id, id));
  const created = await generateRecurringInvoices();
  await audit(req, { action: "recurring.update", entityType: "recurring", entityId: id, metadata: { changed: changedFields(before, input) } });
  res.json({ ok: true, created });
});

recurringRouter.delete("/:id", async (req, res) => {
  const id = paramId(req);
  const [c] = await db.select().from(recurringCharges).where(eq(recurringCharges.id, id));
  if (!c) throw notFound("Cobro recurrente no encontrado");
  await db.delete(recurringCharges).where(eq(recurringCharges.id, id)); // los cobros ya emitidos se conservan
  await audit(req, { action: "recurring.delete", entityType: "recurring", entityId: id, metadata: { concept: c.concept } });
  res.json({ ok: true });
});

recurringRouter.post("/run", async (req, res) => {
  const created = await generateRecurringInvoices();
  await audit(req, { action: "recurring.run", metadata: { created } });
  res.json({ created });
});
