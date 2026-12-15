import { Router } from "express";
import { and, desc, eq, ne } from "drizzle-orm";
import { changePasswordSchema, mfaConfirmSchema, profileSchema } from "@shared/auth";
import { businessSchema } from "@shared/schemas";
import { getBusiness, setSetting } from "../../lib/settings";
import { requireRole } from "../../middleware/auth";
import { db } from "../../db/client";
import { loginAttempts, sessions, users } from "../../db/schema";
import { audit } from "../../lib/audit";
import { conflict, HttpError, notFound } from "../../lib/http";
import { hashPassword, verifyPassword } from "../../lib/password";
import { revokeOtherSessions, rotateSession } from "../../lib/session";
import { newTotpSecret, totpQr, verifyTotp } from "../../lib/totp";
import { requireAuth, requireRecentAuth } from "../../middleware/auth";
import { authLimiter } from "../../middleware/security";
import { parseBody } from "../../middleware/validate";
import { decryptTotp, encryptTotp, regenerateBackupCodes } from "../auth/service";

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

// ── Perfil ───────────────────────────────────────────────────────────
settingsRouter.patch("/profile", async (req, res) => {
  const { name, email } = parseBody(profileSchema, req);
  const user = req.user!;
  if (email !== user.email) {
    const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, email), ne(users.id, user.id)));
    if (taken) throw conflict("Ese correo ya está en uso");
  }
  await db.update(users).set({ name, email }).where(eq(users.id, user.id));
  await audit(req, {
    action: "user.profile.updated",
    entityType: "user",
    entityId: user.id,
    metadata: { changed: [name !== user.name && "nombre", email !== user.email && "correo"].filter(Boolean) },
  });
  res.json({ ok: true });
});

// ── Contraseña ───────────────────────────────────────────────────────
settingsRouter.post("/password", authLimiter, async (req, res) => {
  const { currentPassword, newPassword } = parseBody(changePasswordSchema, req);
  const user = req.user!;
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    await audit(req, { action: "auth.reauth.failed", metadata: { context: "password_change" } });
    throw new HttpError(400, "La contraseña actual no es correcta", "validation", undefined);
  }
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date() })
    .where(eq(users.id, user.id));
  // Cierra todas las demás sesiones y renueva la actual.
  await revokeOtherSessions(user.id, req.session!.id);
  await rotateSession(req, res, req.session!.id, user.id, true);
  await audit(req, { action: "auth.password.changed", entityType: "user", entityId: user.id });
  res.json({ ok: true });
});

// ── 2FA ──────────────────────────────────────────────────────────────
settingsRouter.post("/mfa/backup-codes", requireRecentAuth, async (req, res) => {
  const codes = await regenerateBackupCodes(req.user!.id);
  await audit(req, { action: "auth.backup_codes.regenerated" });
  res.json({ backupCodes: codes });
});

/** Reconfigurar el 2FA (p. ej. cambio de celular). El 2FA actual sigue activo hasta confirmar. */
settingsRouter.post("/mfa/reconfigure", requireRecentAuth, async (req, res) => {
  const user = req.user!;
  const secret = newTotpSecret();
  await db.update(users).set({ totpPendingEnc: encryptTotp(secret) }).where(eq(users.id, user.id));
  res.json({ ...(await totpQr(secret, user.email)), secret });
});

settingsRouter.post("/mfa/reconfigure/confirm", authLimiter, requireRecentAuth, async (req, res) => {
  const user = req.user!;
  if (!user.totpPendingEnc) throw new HttpError(400, "Genera primero el código QR", "no_pending_secret");
  const { code } = parseBody(mfaConfirmSchema, req);
  const step = await verifyTotp(decryptTotp(user.totpPendingEnc), code, null);
  if (step === null) throw new HttpError(400, "El código no coincide con el nuevo QR", "invalid_code");
  await db
    .update(users)
    .set({ totpSecretEnc: user.totpPendingEnc, totpPendingEnc: null, totpEnabled: true, totpLastStep: step })
    .where(eq(users.id, user.id));
  const codes = await regenerateBackupCodes(user.id);
  await audit(req, { action: "auth.mfa.reconfigured" });
  res.json({ backupCodes: codes });
});

// ── Sesiones activas ─────────────────────────────────────────────────
settingsRouter.get("/sessions", async (req, res) => {
  const rows = await db
    .select({
      id: sessions.id,
      ip: sessions.ip,
      userAgent: sessions.userAgent,
      createdAt: sessions.createdAt,
      lastActivityAt: sessions.lastActivityAt,
      mfaVerified: sessions.mfaVerified,
    })
    .from(sessions)
    .where(eq(sessions.userId, req.user!.id))
    .orderBy(desc(sessions.lastActivityAt));
  res.json(rows.map((r) => ({ ...r, id: r.id.slice(0, 16), current: r.id === req.session!.id })));
});

settingsRouter.delete("/sessions/:id", async (req, res) => {
  const prefix = String(req.params.id ?? "");
  if (!/^[0-9a-f]{16}$/.test(prefix)) throw notFound("Sesión no encontrada");
  const mine = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, req.user!.id));
  const target = mine.find((s) => s.id.startsWith(prefix));
  if (!target) throw notFound("Sesión no encontrada");
  if (target.id === req.session!.id) throw new HttpError(400, "Para cerrar esta sesión usa «Cerrar sesión»");
  await db.delete(sessions).where(eq(sessions.id, target.id));
  await audit(req, { action: "session.revoked" });
  res.json({ ok: true });
});

settingsRouter.post("/sessions/revoke-others", async (req, res) => {
  await revokeOtherSessions(req.user!.id, req.session!.id);
  await audit(req, { action: "session.revoked_all" });
  res.json({ ok: true });
});

// ── Intentos de acceso recientes ─────────────────────────────────────
settingsRouter.get("/login-attempts", async (req, res) => {
  const base = db
    .select({
      id: loginAttempts.id,
      email: loginAttempts.email,
      ip: loginAttempts.ip,
      success: loginAttempts.success,
      stage: loginAttempts.stage,
      createdAt: loginAttempts.createdAt,
    })
    .from(loginAttempts);
  const rows =
    req.user!.role === "admin"
      ? await base.orderBy(desc(loginAttempts.createdAt)).limit(50)
      : await base.where(eq(loginAttempts.email, req.user!.email)).orderBy(desc(loginAttempts.createdAt)).limit(50);
  res.json(rows);
});

// ── Datos del negocio (para PDFs, recibos y meta mensual) ────────────
settingsRouter.get("/business", async (_req, res) => {
  res.json(await getBusiness());
});

settingsRouter.put("/business", requireRole("admin"), async (req, res) => {
  const input = parseBody(businessSchema, req);
  await setSetting("business", input);
  await audit(req, { action: "settings.business.updated" });
  res.json({ ok: true });
});
