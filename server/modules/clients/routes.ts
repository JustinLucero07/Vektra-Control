import { Router } from "express";
import { and, asc, desc, eq, isNull, like, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { clientSchema } from "@shared/schemas";
import { CLIENT_STATUS } from "@shared/enums";
import { db } from "../../db/client";
import { clients, invoices, licenses, apps, payments, projects, vaultEntries } from "../../db/schema";
import { audit } from "../../lib/audit";
import { notFound } from "../../lib/http";
import { changedFields, isAdmin, paramId } from "../../lib/route";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseBody, parseQuery } from "../../middleware/validate";

export const clientsRouter = Router();
clientsRouter.use(requireAuth);

const active = isNull(clients.deletedAt);

clientsRouter.get("/options", async (_req, res) => {
  res.json(
    await db.select({ id: clients.id, name: clients.name, company: clients.company }).from(clients).where(active).orderBy(asc(clients.name)),
  );
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(CLIENT_STATUS.values).optional(),
  debt: z.enum(["1"]).optional(),
});

clientsRouter.get("/", async (req, res) => {
  const q = parseQuery(listQuery, req);
  const where: SQL[] = [active];
  if (q.status) where.push(eq(clients.status, q.status));
  if (q.q) {
    const term = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(or(like(clients.name, term), like(clients.company, term), like(clients.idNumber, term), like(clients.email, term), like(clients.phone, term))!);
  }
  const rows = await db
    .select({
      id: clients.id, name: clients.name, company: clients.company, idType: clients.idType, idNumber: clients.idNumber,
      email: clients.email, phone: clients.phone, whatsapp: clients.whatsapp, city: clients.city, status: clients.status,
      createdAt: clients.createdAt,
      projectsCount: sql<number>`(SELECT COUNT(*) FROM projects p WHERE p.client_id = clients.id AND p.deleted_at IS NULL)`,
      balance: sql<string>`(SELECT COALESCE(SUM(i.amount - i.amount_paid), 0) FROM invoices i WHERE i.client_id = clients.id AND i.status IN ('pendiente','parcial','vencido'))`,
    })
    .from(clients)
    .where(and(...where))
    .orderBy(asc(clients.name))
    .limit(1000);
  const out = rows.map((r) => ({ ...r, projectsCount: Number(r.projectsCount), balance: Number(r.balance).toFixed(2) }));
  res.json(q.debt ? out.filter((r) => Number(r.balance) > 0) : out);
});

/** Ficha completa: datos + historial de proyectos, cobros, pagos, licencias y accesos. */
clientsRouter.get("/:id", async (req, res) => {
  const id = paramId(req);
  const [client] = await db.select().from(clients).where(and(eq(clients.id, id), active));
  if (!client) throw notFound("Cliente no encontrado");
  const [projectRows, invoiceRows, paymentRows, licenseRows, vaultCount] = await Promise.all([
    db.select().from(projects).where(and(eq(projects.clientId, id), isNull(projects.deletedAt))).orderBy(desc(projects.createdAt)),
    db.select().from(invoices).where(eq(invoices.clientId, id)).orderBy(desc(invoices.issueDate), desc(invoices.id)),
    db
      .select({ id: payments.id, amount: payments.amount, paidAt: payments.paidAt, method: payments.method, reference: payments.reference, invoiceId: payments.invoiceId, invoiceNumber: invoices.number, concept: invoices.concept })
      .from(payments)
      .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
      .where(eq(invoices.clientId, id))
      .orderBy(desc(payments.paidAt), desc(payments.id)),
    db
      .select({ id: licenses.id, licenseKey: licenses.licenseKey, status: licenses.status, soldAt: licenses.soldAt, expiresAt: licenses.expiresAt, price: licenses.price, appName: apps.name })
      .from(licenses)
      .innerJoin(apps, eq(apps.id, licenses.appId))
      .where(eq(licenses.clientId, id)),
    db
      .select({ n: sql<number>`COUNT(*)` })
      .from(vaultEntries)
      .where(isAdmin(req) ? eq(vaultEntries.clientId, id) : and(eq(vaultEntries.clientId, id), eq(vaultEntries.assistantVisible, true))),
  ]);
  const billed = invoiceRows.filter((i) => i.status !== "anulado");
  res.json({
    client,
    projects: projectRows,
    invoices: invoiceRows,
    payments: paymentRows,
    licenses: licenseRows,
    vaultCount: Number(vaultCount[0]?.n ?? 0),
    totals: {
      billed: billed.reduce((a, i) => a + Number(i.amount), 0).toFixed(2),
      paid: paymentRows.reduce((a, p) => a + Number(p.amount), 0).toFixed(2),
      pending: billed.reduce((a, i) => a + Number(i.amount) - Number(i.amountPaid), 0).toFixed(2),
    },
  });
});

clientsRouter.post("/", async (req, res) => {
  const input = parseBody(clientSchema, req);
  const [r] = await db.insert(clients).values({ ...input, country: input.country ?? "Ecuador" });
  await audit(req, { action: "client.create", entityType: "client", entityId: r.insertId, metadata: { name: input.name } });
  res.status(201).json({ id: r.insertId });
});

clientsRouter.patch("/:id", async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(clients).where(and(eq(clients.id, id), active));
  if (!before) throw notFound("Cliente no encontrado");
  const input = parseBody(clientSchema, req);
  await db.update(clients).set(input).where(eq(clients.id, id));
  await audit(req, { action: "client.update", entityType: "client", entityId: id, metadata: { name: input.name, changed: changedFields(before, input) } });
  res.json({ ok: true });
});

/** Archiva el cliente (borrado suave): su historial se conserva. */
clientsRouter.delete("/:id", requireRole("admin"), async (req, res) => {
  const id = paramId(req);
  const [c] = await db.select().from(clients).where(and(eq(clients.id, id), active));
  if (!c) throw notFound("Cliente no encontrado");
  await db.update(clients).set({ deletedAt: new Date(), status: "inactivo" }).where(eq(clients.id, id));
  await audit(req, { action: "client.archive", entityType: "client", entityId: id, metadata: { name: c.name } });
  res.json({ ok: true });
});
