import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { reminderSchema } from "@shared/schemas";
import { db } from "../../db/client";
import { clients, reminderDismissals, reminders } from "../../db/schema";
import { audit } from "../../lib/audit";
import { notFound } from "../../lib/http";
import { isAdmin, paramId } from "../../lib/route";
import { requireAuth } from "../../middleware/auth";
import { parseBody, parseQuery } from "../../middleware/validate";
import { syncOverdue } from "../invoices/service";
import { listReminders } from "./service";

export const remindersRouter = Router();
remindersRouter.use(requireAuth);

remindersRouter.get("/", async (req, res) => {
  const { days } = parseQuery(z.object({ days: z.coerce.number().int().min(1).max(365).default(60) }), req);
  await syncOverdue();
  res.json(await listReminders(days, { includeExpenses: isAdmin(req) }));
});

/** Recordatorios manuales completados o descartados (historial). */
remindersRouter.get("/manual", async (_req, res) => {
  const rows = await db
    .select({ r: reminders, clientName: clients.name })
    .from(reminders)
    .leftJoin(clients, eq(clients.id, reminders.clientId))
    .orderBy(reminders.dueDate);
  res.json(rows.map((x) => ({ ...x.r, clientName: x.clientName })));
});

remindersRouter.post("/", async (req, res) => {
  const input = parseBody(reminderSchema, req);
  const [r] = await db.insert(reminders).values(input);
  await audit(req, { action: "reminder.create", entityType: "reminder", entityId: r.insertId });
  res.status(201).json({ id: r.insertId });
});

remindersRouter.patch("/:id", async (req, res) => {
  const id = paramId(req);
  const input = parseBody(reminderSchema, req);
  const [r] = await db.select().from(reminders).where(eq(reminders.id, id));
  if (!r) throw notFound("Recordatorio no encontrado");
  await db.update(reminders).set(input).where(eq(reminders.id, id));
  await audit(req, { action: "reminder.update", entityType: "reminder", entityId: id, metadata: { status: input.status } });
  res.json({ ok: true });
});

remindersRouter.delete("/:id", async (req, res) => {
  const id = paramId(req);
  await db.delete(reminders).where(eq(reminders.id, id));
  await audit(req, { action: "reminder.delete", entityType: "reminder", entityId: id });
  res.json({ ok: true });
});

const keySchema = z.object({ key: z.string().min(3).max(120) });

/** Marca un vencimiento automático (o manual) como atendido. */
remindersRouter.post("/dismiss", async (req, res) => {
  const { key } = parseBody(keySchema, req);
  const manual = key.match(/^manual:(\d+)$/);
  if (manual) {
    await db.update(reminders).set({ status: "hecho" }).where(eq(reminders.id, Number(manual[1])));
  } else {
    await db.insert(reminderDismissals).ignore().values({ sourceKey: key, userId: req.user!.id, dismissedAt: new Date() });
  }
  await audit(req, { action: "reminder.done", metadata: { item: key } });
  res.json({ ok: true });
});

remindersRouter.post("/undismiss", async (req, res) => {
  const { key } = parseBody(keySchema, req);
  const manual = key.match(/^manual:(\d+)$/);
  if (manual) await db.update(reminders).set({ status: "pendiente" }).where(eq(reminders.id, Number(manual[1])));
  else await db.delete(reminderDismissals).where(eq(reminderDismissals.sourceKey, key));
  res.json({ ok: true });
});
