import { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { newUserSchema } from "@shared/schemas";
import { db } from "../../db/client";
import { backupCodes, sessions, users } from "../../db/schema";
import { audit } from "../../lib/audit";
import { badRequest, notFound } from "../../lib/http";
import { paramId } from "../../lib/route";
import { createUser } from "../../lib/users";
import { requireAuth, requireRecentAuth, requireRole } from "../../middleware/auth";
import { parseBody } from "../../middleware/validate";

export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole("admin"));

usersRouter.get("/", async (_req, res) => {
  res.json(
    await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, isActive: users.isActive, totpEnabled: users.totpEnabled, lastLoginAt: users.lastLoginAt, lastLoginIp: users.lastLoginIp, createdAt: users.createdAt })
      .from(users)
      .orderBy(asc(users.name)),
  );
});

usersRouter.post("/", requireRecentAuth, async (req, res) => {
  const input = parseBody(newUserSchema, req);
  try {
    const id = await createUser(input);
    await audit(req, { action: "user.created", entityType: "user", entityId: id, metadata: { email: input.email, role: input.role } });
    res.status(201).json({ id });
  } catch (e) {
    throw badRequest((e as Error).message, { fields: { email: (e as Error).message } });
  }
});

const patchSchema = z.object({ isActive: z.boolean().optional(), role: z.enum(["admin", "assistant"]).optional() });

usersRouter.patch("/:id", requireRecentAuth, async (req, res) => {
  const id = paramId(req);
  if (id === req.user!.id) throw badRequest("No puedes cambiar tu propio rol o desactivarte");
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw notFound("Usuario no encontrado");
  const input = parseBody(patchSchema, req);
  await db.update(users).set(input).where(eq(users.id, id));
  if (input.isActive === false) await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(req, { action: "user.updated", entityType: "user", entityId: id, metadata: { ...input } });
  res.json({ ok: true });
});

/** Reinicia el 2FA de otro usuario (p. ej. perdió el celular): deberá configurarlo al entrar. */
usersRouter.post("/:id/reset-2fa", requireRecentAuth, async (req, res) => {
  const id = paramId(req);
  if (id === req.user!.id) throw badRequest("Para tu propio 2FA usa Seguridad → Cambiar de celular");
  await db.update(users).set({ totpEnabled: false, totpSecretEnc: null, totpPendingEnc: null, totpLastStep: null }).where(eq(users.id, id));
  await db.delete(backupCodes).where(eq(backupCodes.userId, id));
  await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(req, { action: "user.2fa_reset", entityType: "user", entityId: id });
  res.json({ ok: true });
});
