import { Router } from "express";
import { and, desc, eq, gte, like, lte, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db/client";
import { auditLogs, users } from "../../db/schema";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseQuery } from "../../middleware/validate";
import { endOfDay, startOfDay } from "../../lib/dates";

export const auditRouter = Router();
auditRouter.use(requireAuth, requireRole("admin"));

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
  action: z.string().trim().max(64).optional(),
  userId: z.coerce.number().int().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

auditRouter.get("/", async (req, res) => {
  const q = parseQuery(querySchema, req);
  const where: SQL[] = [];
  if (q.action) where.push(like(auditLogs.action, `${q.action}%`));
  if (q.userId) where.push(eq(auditLogs.userId, q.userId));
  if (q.from) where.push(gte(auditLogs.createdAt, startOfDay(q.from)));
  if (q.to) where.push(lte(auditLogs.createdAt, endOfDay(q.to)));
  const cond = where.length ? and(...where) : undefined;

  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        ip: auditLogs.ip,
        userAgent: auditLogs.userAgent,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
        userName: users.name,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(cond)
      .orderBy(desc(auditLogs.id))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize),
    db.select({ n: sql<number>`count(*)` }).from(auditLogs).where(cond),
  ]);
  res.json({ items: rows, total: Number(total?.n ?? 0), page: q.page, pageSize: q.pageSize });
});
