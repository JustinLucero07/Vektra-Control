import { Router } from "express";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { appSchema, licenseSchema } from "@shared/schemas";
import { db } from "../../db/client";
import { apps, clients, invoices, licenses } from "../../db/schema";
import { audit } from "../../lib/audit";
import { conflict, notFound } from "../../lib/http";
import { today } from "../../lib/dates";
import { changedFields, paramId } from "../../lib/route";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseBody } from "../../middleware/validate";

export const appsRouter = Router();
appsRouter.use(requireAuth);
const adminOnly = requireRole("admin");

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120) || "app";

/** Clave de licencia: VK-XXXX-XXXX-XXXX-XXXX (sin caracteres ambiguos). */
export function generateLicenseKey() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(16);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `VK-${chars.match(/.{4}/g)!.join("-")}`;
}

/** Marca como vencidas las licencias cuya fecha de expiración pasó. */
export async function expireLicenses() {
  await db.update(licenses).set({ status: "vencida" }).where(and(eq(licenses.status, "activa"), sql`${licenses.expiresAt} < ${today()}`));
}

appsRouter.get("/", async (_req, res) => {
  const rows = await db
    .select({
      app: apps,
      sold: sql<number>`(SELECT COUNT(*) FROM licenses l WHERE l.app_id = apps.id)`,
      active: sql<number>`(SELECT COUNT(*) FROM licenses l WHERE l.app_id = apps.id AND l.status = 'activa')`,
      revenue: sql<string>`(SELECT COALESCE(SUM(l.price),0) FROM licenses l WHERE l.app_id = apps.id)`,
    })
    .from(apps)
    .where(isNull(apps.deletedAt))
    .orderBy(asc(apps.name));
  res.json(rows.map((r) => ({ ...r.app, sold: Number(r.sold), active: Number(r.active), revenue: Number(r.revenue).toFixed(2) })));
});

async function uniqueSlug(name: string, exceptId?: number) {
  const base = slugify(name);
  for (let i = 0; ; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    const [hit] = await db.select({ id: apps.id }).from(apps).where(exceptId ? and(eq(apps.slug, slug), ne(apps.id, exceptId)) : eq(apps.slug, slug));
    if (!hit) return slug;
  }
}

appsRouter.post("/", adminOnly, async (req, res) => {
  const input = parseBody(appSchema, req);
  const [r] = await db.insert(apps).values({ ...input, price: input.price ?? "0.00", slug: await uniqueSlug(input.name) });
  await audit(req, { action: "app.create", entityType: "app", entityId: r.insertId, metadata: { name: input.name } });
  res.status(201).json({ id: r.insertId });
});

appsRouter.patch("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(apps).where(and(eq(apps.id, id), isNull(apps.deletedAt)));
  if (!before) throw notFound("App no encontrada");
  const input = parseBody(appSchema, req);
  const patch = { ...input, price: input.price ?? "0.00", slug: before.name === input.name ? before.slug : await uniqueSlug(input.name, id) };
  await db.update(apps).set(patch).where(eq(apps.id, id));
  await audit(req, { action: "app.update", entityType: "app", entityId: id, metadata: { changed: changedFields(before, patch) } });
  res.json({ ok: true });
});

appsRouter.delete("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  await db.update(apps).set({ deletedAt: new Date(), status: "descontinuada" }).where(eq(apps.id, id));
  await audit(req, { action: "app.archive", entityType: "app", entityId: id });
  res.json({ ok: true });
});

// ── Licencias ────────────────────────────────────────────────────────
export const licensesRouter = Router();
licensesRouter.use(requireAuth);

licensesRouter.get("/", async (_req, res) => {
  await expireLicenses();
  const rows = await db
    .select({ license: licenses, appName: apps.name, clientName: clients.name, invoiceNumber: invoices.number })
    .from(licenses)
    .innerJoin(apps, eq(apps.id, licenses.appId))
    .innerJoin(clients, eq(clients.id, licenses.clientId))
    .leftJoin(invoices, eq(invoices.id, licenses.invoiceId))
    .orderBy(desc(licenses.soldAt), desc(licenses.id));
  res.json(rows.map((r) => ({ ...r.license, appName: r.appName, clientName: r.clientName, invoiceNumber: r.invoiceNumber })));
});

licensesRouter.get("/generate-key", adminOnly, (_req, res) => {
  res.json({ licenseKey: generateLicenseKey() });
});

licensesRouter.post("/", adminOnly, async (req, res) => {
  const input = parseBody(licenseSchema, req);
  const licenseKey = input.licenseKey ?? generateLicenseKey();
  const [dupe] = await db.select({ id: licenses.id }).from(licenses).where(eq(licenses.licenseKey, licenseKey));
  if (dupe) throw conflict("Esa clave de licencia ya existe");
  const [r] = await db.insert(licenses).values({ ...input, licenseKey, price: input.price ?? "0.00" });
  await audit(req, { action: "license.create", entityType: "license", entityId: r.insertId });
  res.status(201).json({ id: r.insertId, licenseKey });
});

licensesRouter.patch("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  const [before] = await db.select().from(licenses).where(eq(licenses.id, id));
  if (!before) throw notFound("Licencia no encontrada");
  const input = parseBody(licenseSchema, req);
  const licenseKey = input.licenseKey ?? before.licenseKey;
  const [dupe] = await db.select({ id: licenses.id }).from(licenses).where(and(eq(licenses.licenseKey, licenseKey), ne(licenses.id, id)));
  if (dupe) throw conflict("Esa clave de licencia ya existe");
  const patch = { ...input, licenseKey, price: input.price ?? "0.00" };
  await db.update(licenses).set(patch).where(eq(licenses.id, id));
  await audit(req, { action: "license.update", entityType: "license", entityId: id, metadata: { changed: changedFields(before, patch) } });
  res.json({ ok: true });
});

licensesRouter.delete("/:id", adminOnly, async (req, res) => {
  const id = paramId(req);
  await db.delete(licenses).where(eq(licenses.id, id));
  await audit(req, { action: "license.delete", entityType: "license", entityId: id });
  res.json({ ok: true });
});
