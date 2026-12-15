import { Router } from "express";
import { and, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { vaultSchema } from "@shared/schemas";
import { VAULT_TYPES } from "@shared/enums";
import { db } from "../../db/client";
import { clients, projects, tags, vaultEntries, vaultEntryTags } from "../../db/schema";
import { audit } from "../../lib/audit";
import { decrypt, encrypt } from "../../lib/crypto";
import { badRequest, forbidden, notFound } from "../../lib/http";
import { changedFields, isAdmin, paramId } from "../../lib/route";
import { requireAuth, requireRecentAuth, requireRole } from "../../middleware/auth";
import { parseBody, parseQuery } from "../../middleware/validate";

export const vaultRouter = Router();
vaultRouter.use(requireAuth);

/** El AAD liga cada valor cifrado a su registro y campo: no se puede mover a otra entrada. */
const aad = (id: number, field: "secret" | "notes") => `vault:${id}:${field}`;

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(VAULT_TYPES.values).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  tag: z.string().trim().max(40).optional(),
});

const baseSelect = {
  id: vaultEntries.id,
  title: vaultEntries.title,
  type: vaultEntries.type,
  clientId: vaultEntries.clientId,
  projectId: vaultEntries.projectId,
  url: vaultEntries.url,
  username: vaultEntries.username,
  hasNotes: sql<number>`(${vaultEntries.notesEnc} IS NOT NULL)`,
  assistantVisible: vaultEntries.assistantVisible,
  lastRevealedAt: vaultEntries.lastRevealedAt,
  updatedAt: vaultEntries.updatedAt,
  clientName: clients.name,
  projectName: projects.name,
};

async function tagsFor(ids: number[]) {
  if (!ids.length) return new Map<number, string[]>();
  const rows = await db
    .select({ entryId: vaultEntryTags.entryId, name: tags.name })
    .from(vaultEntryTags)
    .innerJoin(tags, eq(tags.id, vaultEntryTags.tagId))
    .where(inArray(vaultEntryTags.entryId, ids));
  const map = new Map<number, string[]>();
  for (const r of rows) map.set(r.entryId, [...(map.get(r.entryId) ?? []), r.name]);
  return map;
}

async function setTags(entryId: number, names: string[]) {
  const clean = [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))];
  await db.delete(vaultEntryTags).where(eq(vaultEntryTags.entryId, entryId));
  if (!clean.length) return;
  await db.insert(tags).ignore().values(clean.map((name) => ({ name })));
  const rows = await db.select({ id: tags.id }).from(tags).where(inArray(tags.name, clean));
  await db.insert(vaultEntryTags).values(rows.map((r) => ({ entryId, tagId: r.id })));
}

async function loadEntry(id: number, req: Parameters<typeof isAdmin>[0]) {
  const [row] = await db.select().from(vaultEntries).where(eq(vaultEntries.id, id)).limit(1);
  if (!row) throw notFound("Acceso no encontrado");
  if (!isAdmin(req) && !row.assistantVisible) throw notFound("Acceso no encontrado");
  return row;
}

// ── Listado y búsqueda (nunca incluye secretos) ──────────────────────
vaultRouter.get("/", async (req, res) => {
  const q = parseQuery(listQuery, req);
  const where: SQL[] = [];
  if (!isAdmin(req)) where.push(eq(vaultEntries.assistantVisible, true));
  if (q.type) where.push(eq(vaultEntries.type, q.type));
  if (q.clientId) where.push(eq(vaultEntries.clientId, q.clientId));
  if (q.projectId) where.push(eq(vaultEntries.projectId, q.projectId));
  if (q.tag) {
    where.push(sql`EXISTS (SELECT 1 FROM vault_entry_tags vt JOIN tags t ON t.id = vt.tag_id WHERE vt.entry_id = vault_entries.id AND t.name = ${q.tag.toLowerCase()})`);
  }
  if (q.q) {
    const term = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(
      or(
        like(vaultEntries.title, term),
        like(vaultEntries.username, term),
        like(vaultEntries.url, term),
        like(clients.name, term),
        like(clients.company, term),
        like(projects.name, term),
        like(projects.domain, term),
        sql`EXISTS (SELECT 1 FROM vault_entry_tags vt JOIN tags t ON t.id = vt.tag_id WHERE vt.entry_id = vault_entries.id AND t.name LIKE ${term})`,
      )!,
    );
  }
  const rows = await db
    .select(baseSelect)
    .from(vaultEntries)
    .leftJoin(clients, eq(clients.id, vaultEntries.clientId))
    .leftJoin(projects, eq(projects.id, vaultEntries.projectId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(vaultEntries.updatedAt))
    .limit(500);
  const tagMap = await tagsFor(rows.map((r) => r.id));
  res.json(rows.map((r) => ({ ...r, hasNotes: !!Number(r.hasNotes), tags: tagMap.get(r.id) ?? [] })));
});

vaultRouter.get("/tags", async (_req, res) => {
  res.json(await db.select().from(tags).orderBy(tags.name));
});

// ── Crear ────────────────────────────────────────────────────────────
vaultRouter.post("/", requireRole("admin"), async (req, res) => {
  const input = parseBody(vaultSchema, req);
  if (!input.secret) throw badRequest("La contraseña o key es obligatoria", { fields: { secret: "Obligatorio" } });
  const id = await db.transaction(async (tx) => {
    const [r] = await tx.insert(vaultEntries).values({
      title: input.title,
      type: input.type,
      clientId: input.clientId,
      projectId: input.projectId,
      url: input.url,
      username: input.username,
      assistantVisible: input.assistantVisible,
      secretEnc: "",
      createdBy: req.user!.id,
    });
    const newId = r.insertId;
    await tx
      .update(vaultEntries)
      .set({
        secretEnc: encrypt(input.secret, aad(newId, "secret")),
        notesEnc: input.notes?.trim() ? encrypt(input.notes, aad(newId, "notes")) : null,
      })
      .where(eq(vaultEntries.id, newId));
    return newId;
  });
  await setTags(id, input.tags);
  await audit(req, { action: "vault.create", entityType: "vault", entityId: id, metadata: { title: input.title } });
  res.status(201).json({ id });
});

// ── Editar (contraseña vacía = conservar la actual) ──────────────────
vaultRouter.patch("/:id", requireRole("admin"), async (req, res) => {
  const id = paramId(req);
  const before = await loadEntry(id, req);
  const input = parseBody(vaultSchema, req);
  const patch = {
    title: input.title,
    type: input.type,
    clientId: input.clientId,
    projectId: input.projectId,
    url: input.url,
    username: input.username,
    assistantVisible: input.assistantVisible,
  };
  const changed = changedFields(before, patch);
  const extra: Partial<typeof vaultEntries.$inferInsert> = {};
  if (input.secret) {
    extra.secretEnc = encrypt(input.secret, aad(id, "secret"));
    changed.push("contraseña");
  }
  if (input.notes !== undefined) {
    extra.notesEnc = input.notes.trim() ? encrypt(input.notes, aad(id, "notes")) : null;
    changed.push("notas");
  }
  await db.update(vaultEntries).set({ ...patch, ...extra }).where(eq(vaultEntries.id, id));
  await setTags(id, input.tags);
  await audit(req, { action: "vault.update", entityType: "vault", entityId: id, metadata: { title: input.title, changed } });
  res.json({ ok: true });
});

vaultRouter.delete("/:id", requireRole("admin"), requireRecentAuth, async (req, res) => {
  const id = paramId(req);
  const entry = await loadEntry(id, req);
  await db.delete(vaultEntries).where(eq(vaultEntries.id, id));
  await audit(req, { action: "vault.delete", entityType: "vault", entityId: id, metadata: { title: entry.title } });
  res.json({ ok: true });
});

// ── Revelar / copiar: exige identidad reconfirmada (10 min) y se audita ──
const revealSchema = z.object({ purpose: z.enum(["view", "copy", "edit"]).default("view") });

vaultRouter.post("/:id/reveal", requireRecentAuth, async (req, res) => {
  const id = paramId(req);
  const { purpose } = parseBody(revealSchema, req);
  if (purpose === "edit" && !isAdmin(req)) throw forbidden();
  const entry = await loadEntry(id, req);
  let secret: string;
  let notes: string | null;
  try {
    secret = decrypt(entry.secretEnc, aad(id, "secret"));
    notes = entry.notesEnc ? decrypt(entry.notesEnc, aad(id, "notes")) : null;
  } catch (err) {
    console.error("[vault] no se pudo descifrar", id, err);
    throw badRequest("No se pudo descifrar. ¿Cambió la VAULT_KEY del servidor?");
  }
  await db.update(vaultEntries).set({ lastRevealedAt: new Date() }).where(eq(vaultEntries.id, id));
  await audit(req, {
    action: purpose === "copy" ? "vault.copy" : "vault.reveal",
    entityType: "vault",
    entityId: id,
    metadata: { title: entry.title },
  });
  res.json({ secret, notes });
});
