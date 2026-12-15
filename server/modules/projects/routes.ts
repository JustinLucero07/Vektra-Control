import { Router } from "express";
import { and, asc, desc, eq, isNull, like, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { projectSchema } from "@shared/schemas";
import { PROJECT_STATUS } from "@shared/enums";
import { db } from "../../db/client";
import { clients, projects, recurringCharges } from "../../db/schema";
import { audit } from "../../lib/audit";
import { notFound } from "../../lib/http";
import { today } from "../../lib/dates";
import { changedFields, paramId } from "../../lib/route";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseBody, parseQuery } from "../../middleware/validate";
import { generateRecurringInvoices } from "../invoices/service";

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

const active = isNull(projects.deletedAt);

projectsRouter.get("/options", async (_req, res) => {
  res.json(
    await db
      .select({ id: projects.id, name: projects.name, clientId: projects.clientId, clientName: clients.name })
      .from(projects)
      .innerJoin(clients, eq(clients.id, projects.clientId))
      .where(active)
      .orderBy(asc(projects.name)),
  );
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(PROJECT_STATUS.values).optional(),
  clientId: z.coerce.number().int().positive().optional(),
});

projectsRouter.get("/", async (req, res) => {
  const q = parseQuery(listQuery, req);
  const where: SQL[] = [active];
  if (q.status) where.push(eq(projects.status, q.status));
  if (q.clientId) where.push(eq(projects.clientId, q.clientId));
  if (q.q) {
    const term = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(or(like(projects.name, term), like(projects.domain, term), like(projects.url, term), like(projects.technology, term), like(clients.name, term))!);
  }
  const rows = await db
    .select({ project: projects, clientName: clients.name })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .where(and(...where))
    .orderBy(desc(projects.updatedAt))
    .limit(1000);
  const plans = await db.select().from(recurringCharges).where(eq(recurringCharges.isActive, true));
  res.json(
    rows.map(({ project, clientName }) => {
      const plan = plans.find((p) => p.projectId === project.id);
      return { ...project, clientName, maintenanceFee: plan?.amount ?? null, maintenanceDay: plan?.dayOfMonth ?? null };
    }),
  );
});

/** Crea, actualiza o desactiva el cargo recurrente de mantenimiento del proyecto. */
async function syncMaintenance(projectId: number, clientId: number, name: string, fee: string | null, day: number) {
  const [plan] = await db.select().from(recurringCharges).where(and(eq(recurringCharges.projectId, projectId), eq(recurringCharges.isActive, true)));
  if (fee && Number(fee) > 0) {
    if (plan) {
      await db.update(recurringCharges).set({ amount: fee, dayOfMonth: day, clientId }).where(eq(recurringCharges.id, plan.id));
    } else {
      await db.insert(recurringCharges).values({
        clientId, projectId, concept: `Mantenimiento mensual – ${name}`, amount: fee, dayOfMonth: day, startDate: today(),
      });
    }
    await generateRecurringInvoices();
  } else if (plan) {
    await db.update(recurringCharges).set({ isActive: false, endDate: today() }).where(eq(recurringCharges.id, plan.id));
  }
}

projectsRouter.post("/", async (req, res) => {
  const { maintenanceFee, maintenanceDay, ...input } = parseBody(projectSchema, req);
  const [r] = await db.insert(projects).values({ ...input, price: input.price ?? "0.00" });
  await syncMaintenance(r.insertId, input.clientId, input.name, maintenanceFee, maintenanceDay);
  await audit(req, { action: "project.create", entityType: "project", entityId: r.insertId, metadata: { name: input.name } });
  res.status(201).json({ id: r.insertId });
});

projectsRouter.patch("/:id", async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(projects).where(and(eq(projects.id, id), active));
  if (!before) throw notFound("Proyecto no encontrado");
  const { maintenanceFee, maintenanceDay, ...input } = parseBody(projectSchema, req);
  const patch = { ...input, price: input.price ?? "0.00" };
  await db.update(projects).set(patch).where(eq(projects.id, id));
  await syncMaintenance(id, input.clientId, input.name, maintenanceFee, maintenanceDay);
  await audit(req, { action: "project.update", entityType: "project", entityId: id, metadata: { name: input.name, changed: changedFields(before, patch) } });
  res.json({ ok: true });
});

projectsRouter.delete("/:id", requireRole("admin"), async (req, res) => {
  const id = paramId(req);
  const [p] = await db.select().from(projects).where(and(eq(projects.id, id), active));
  if (!p) throw notFound("Proyecto no encontrado");
  await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, id));
  await db.update(recurringCharges).set({ isActive: false, endDate: today() }).where(eq(recurringCharges.projectId, id));
  await audit(req, { action: "project.archive", entityType: "project", entityId: id, metadata: { name: p.name } });
  res.json({ ok: true });
});
