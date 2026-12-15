import { Router } from "express";
import { and, asc, desc, eq, gte, like, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { categorySchema, expenseSchema } from "@shared/schemas";
import { db } from "../../db/client";
import { clients, expenseCategories, expenses, projects } from "../../db/schema";
import { audit } from "../../lib/audit";
import { addMonths, today } from "../../lib/dates";
import { badRequest, conflict, notFound } from "../../lib/http";
import { changedFields, paramId } from "../../lib/route";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseBody, parseQuery } from "../../middleware/validate";

export const expensesRouter = Router();
expensesRouter.use(requireAuth, requireRole("admin"));

export const DEFAULT_CATEGORIES: [string, string][] = [
  ["Hosting", "#2FA6F2"], ["Dominios", "#22E1E6"], ["Licencias", "#7E6BE6"], ["Suscripciones", "#1C68F1"],
  ["Publicidad", "#F5B544"], ["Herramientas", "#2DD4A3"], ["Otros", "#8691A5"],
];

export async function ensureDefaultCategories() {
  const [row] = await db.select({ n: sql<number>`COUNT(*)` }).from(expenseCategories);
  if (Number(row?.n ?? 0) === 0) {
    await db.insert(expenseCategories).values(DEFAULT_CATEGORIES.map(([name, color]) => ({ name, color })));
  }
}

const step = (freq: "mensual" | "anual" | null) => (freq === "anual" ? 12 : 1);

/** Crea las ocurrencias de los gastos recurrentes cuya próxima fecha ya llegó. */
export async function generateRecurringExpenses() {
  const now = today();
  const templates = await db.select().from(expenses).where(and(eq(expenses.isRecurring, true), lte(expenses.nextDate, now)));
  let created = 0;
  for (const t of templates) {
    let next = t.nextDate!;
    while (next <= now) {
      await db.insert(expenses).values({
        categoryId: t.categoryId, description: t.description, vendor: t.vendor, amount: t.amount, currency: t.currency,
        date: next, paymentMethod: t.paymentMethod, isRecurring: false, parentId: t.id, clientId: t.clientId,
        projectId: t.projectId, notes: t.notes,
      });
      created++;
      next = addMonths(next, step(t.frequency));
    }
    await db.update(expenses).set({ nextDate: next }).where(eq(expenses.id, t.id));
  }
  return created;
}

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  recurring: z.enum(["1"]).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  min: z.coerce.number().min(0).optional(),
  max: z.coerce.number().min(0).optional(),
});

expensesRouter.get("/", async (req, res) => {
  const q = parseQuery(listQuery, req);
  const where: SQL[] = [];
  if (q.categoryId) where.push(eq(expenses.categoryId, q.categoryId));
  if (q.from) where.push(gte(expenses.date, q.from));
  if (q.to) where.push(lte(expenses.date, q.to));
  if (q.recurring) where.push(eq(expenses.isRecurring, true));
  if (q.clientId) where.push(eq(expenses.clientId, q.clientId));
  if (q.min !== undefined) where.push(gte(expenses.amount, q.min.toFixed(2)));
  if (q.max !== undefined) where.push(lte(expenses.amount, q.max.toFixed(2)));
  if (q.q) {
    const term = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(or(like(expenses.description, term), like(expenses.vendor, term))!);
  }
  const rows = await db
    .select({ expense: expenses, categoryName: expenseCategories.name, categoryColor: expenseCategories.color, clientName: clients.name, projectName: projects.name })
    .from(expenses)
    .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .leftJoin(clients, eq(clients.id, expenses.clientId))
    .leftJoin(projects, eq(projects.id, expenses.projectId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(expenses.date), desc(expenses.id))
    .limit(2000);
  res.json(rows.map((r) => ({ ...r.expense, categoryName: r.categoryName, categoryColor: r.categoryColor, clientName: r.clientName, projectName: r.projectName })));
});

function withSchedule(input: z.output<typeof expenseSchema>) {
  return {
    ...input,
    frequency: input.isRecurring ? input.frequency : null,
    nextDate: input.isRecurring ? addMonths(input.date, step(input.frequency)) : null,
  };
}

expensesRouter.post("/", async (req, res) => {
  const input = withSchedule(parseBody(expenseSchema, req));
  const [r] = await db.insert(expenses).values(input);
  if (input.isRecurring) await generateRecurringExpenses();
  await audit(req, { action: "expense.create", entityType: "expense", entityId: r.insertId, metadata: { description: input.description, amount: input.amount } });
  res.status(201).json({ id: r.insertId });
});

expensesRouter.patch("/:id", async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(expenses).where(eq(expenses.id, id));
  if (!before) throw notFound("Gasto no encontrado");
  const parsed = parseBody(expenseSchema, req);
  const input = withSchedule(parsed);
  // Si sigue siendo recurrente y no cambió la fecha/frecuencia, conserva la próxima fecha programada.
  if (input.isRecurring && before.isRecurring && before.date === input.date && before.frequency === input.frequency) {
    input.nextDate = before.nextDate;
  }
  await db.update(expenses).set(input).where(eq(expenses.id, id));
  if (input.isRecurring) await generateRecurringExpenses();
  await audit(req, { action: "expense.update", entityType: "expense", entityId: id, metadata: { changed: changedFields(before, input) } });
  res.json({ ok: true });
});

expensesRouter.delete("/:id", async (req, res) => {
  const id = paramId(req);
  const [e] = await db.select().from(expenses).where(eq(expenses.id, id));
  if (!e) throw notFound("Gasto no encontrado");
  await db.delete(expenses).where(eq(expenses.id, id));
  await audit(req, { action: "expense.delete", entityType: "expense", entityId: id, metadata: { description: e.description, amount: e.amount } });
  res.json({ ok: true });
});

// ── Categorías ───────────────────────────────────────────────────────
expensesRouter.get("/categories/all", async (_req, res) => {
  res.json(await db.select().from(expenseCategories).orderBy(asc(expenseCategories.name)));
});

expensesRouter.post("/categories", async (req, res) => {
  const input = parseBody(categorySchema, req);
  const [exists] = await db.select().from(expenseCategories).where(eq(expenseCategories.name, input.name));
  if (exists) throw conflict("Ya existe esa categoría");
  const [r] = await db.insert(expenseCategories).values(input);
  res.status(201).json({ id: r.insertId });
});

expensesRouter.delete("/categories/:id", async (req, res) => {
  const id = paramId(req);
  const [used] = await db.select({ n: sql<number>`COUNT(*)` }).from(expenses).where(eq(expenses.categoryId, id));
  if (Number(used?.n) > 0) throw badRequest("La categoría tiene gastos: no se puede eliminar");
  await db.delete(expenseCategories).where(eq(expenseCategories.id, id));
  res.json({ ok: true });
});
