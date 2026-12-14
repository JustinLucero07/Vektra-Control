import { Router, type Request, type Response } from "express";
import { eq } from "drizzle-orm";
import {
  loginSchema, mfaConfirmSchema, mfaVerifySchema, reauthSchema, type MeResponse,
} from "@shared/auth";
import { db } from "../../db/client";
import { users } from "../../db/schema";
import { env } from "../../config/env";
import { audit } from "../../lib/audit";
import { HttpError, unauthorized } from "../../lib/http";
import { fakeVerify, verifyPassword } from "../../lib/password";
import { clientIp } from "../../lib/request";
import { createSession, destroySession, markReauth, REAUTH_WINDOW_MS, rotateSession } from "../../lib/session";
import { newTotpSecret, totpQr, verifyTotp } from "../../lib/totp";
import { requireAuth, requirePendingMfa } from "../../middleware/auth";
import { authLimiter } from "../../middleware/security";
import { parseBody } from "../../middleware/validate";
import {
  checkTotp, consumeBackupCode, countBackupCodesLeft, decryptTotp, encryptTotp, findUserByEmail,
  lockMinutesLeft, recordAttempt, regenerateBackupCodes,
} from "./service";

export const authRouter = Router();

const lockedError = (min: number) =>
  new HttpError(423, `Demasiados intentos fallidos. Cuenta bloqueada ${min} min.`, "locked", { minutes: min });

// ── Estado actual ────────────────────────────────────────────────────
authRouter.get("/me", async (req, res) => {
  if (!req.session || !req.user) throw unauthorized();
  const { session, user } = req;
  const body: MeResponse = {
    stage: session.mfaVerified ? "ok" : user.totpEnabled ? "mfa" : "mfa_setup",
    csrfToken: session.csrfToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      totpEnabled: user.totpEnabled,
      backupCodesLeft: session.mfaVerified ? await countBackupCodesLeft(user.id) : 0,
    },
    session: {
      reauthValidUntil: session.reauthAt
        ? new Date(session.reauthAt.getTime() + REAUTH_WINDOW_MS).toISOString()
        : null,
      idleMinutes: env.SESSION_IDLE_MINUTES,
    },
  };
  res.json(body);
});

// ── Paso 1: contraseña ───────────────────────────────────────────────
authRouter.post("/login", authLimiter, async (req, res) => {
  const { email, password } = parseBody(loginSchema, req);
  const ip = clientIp(req);

  const locked = await lockMinutesLeft(email);
  if (locked) {
    await audit(req, { action: "auth.login.locked", userId: null, metadata: { email } });
    throw lockedError(locked);
  }

  const user = await findUserByEmail(email);
  const ok = user && user.isActive ? await verifyPassword(password, user.passwordHash) : await fakeVerify(password);
  await recordAttempt(email, ip, !!ok, "password");

  if (!ok || !user) {
    await audit(req, { action: "auth.login.failed", userId: user?.id ?? null, metadata: { email } });
    const nowLocked = await lockMinutesLeft(email);
    if (nowLocked) throw lockedError(nowLocked);
    throw new HttpError(401, "Correo o contraseña incorrectos", "invalid_credentials");
  }

  if (req.session) await rotateSession(req, res, req.session.id, user.id, false);
  else await createSession(req, res, user.id, false);
  await audit(req, { action: "auth.login.password_ok", userId: user.id });
  res.json({ stage: user.totpEnabled ? "mfa" : "mfa_setup" });
});

// ── Paso 2a: verificar 2FA (o código de respaldo) ────────────────────
authRouter.post("/mfa/verify", authLimiter, requirePendingMfa, async (req, res) => {
  const user = req.user!;
  if (!user.totpEnabled) throw new HttpError(400, "Primero configura el 2FA", "mfa_setup_required");
  const input = parseBody(mfaVerifySchema, req);

  const locked = await lockMinutesLeft(user.email);
  if (locked) {
    await destroySession(res, req.session!.id);
    throw lockedError(locked);
  }

  let ok = false;
  let usedBackup = false;
  if ("code" in input) ok = await checkTotp(user, input.code);
  else ok = usedBackup = await consumeBackupCode(user.id, input.backupCode);

  await recordAttempt(user.email, clientIp(req), ok, "mfa");
  if (!ok) {
    await audit(req, { action: "auth.mfa.failed", userId: user.id });
    const nowLocked = await lockMinutesLeft(user.email);
    if (nowLocked) {
      await destroySession(res, req.session!.id);
      throw lockedError(nowLocked);
    }
    throw new HttpError(401, "Código incorrecto", "invalid_code");
  }

  await completeLogin(req, res, user.id);
  if (usedBackup) await audit(req, { action: "auth.mfa.backup_used", userId: user.id });
  res.json({ stage: "ok", backupCodesLeft: await countBackupCodesLeft(user.id) });
});

// ── Paso 2b: primera configuración del 2FA (obligatoria) ─────────────
authRouter.post("/mfa/setup", authLimiter, requirePendingMfa, async (req, res) => {
  const user = req.user!;
  if (user.totpEnabled) throw new HttpError(400, "El 2FA ya está configurado", "mfa_already_enabled");
  const secret = newTotpSecret();
  await db.update(users).set({ totpPendingEnc: encryptTotp(secret) }).where(eq(users.id, user.id));
  res.json({ ...(await totpQr(secret, user.email)), secret });
});

authRouter.post("/mfa/setup/confirm", authLimiter, requirePendingMfa, async (req, res) => {
  const user = req.user!;
  if (user.totpEnabled) throw new HttpError(400, "El 2FA ya está configurado", "mfa_already_enabled");
  if (!user.totpPendingEnc) throw new HttpError(400, "Genera primero el código QR", "no_pending_secret");
  const { code } = parseBody(mfaConfirmSchema, req);

  const step = await verifyTotp(decryptTotp(user.totpPendingEnc), code, null);
  if (step === null) {
    await recordAttempt(user.email, clientIp(req), false, "mfa");
    throw new HttpError(401, "El código no coincide. Revisa la hora de tu celular e intenta de nuevo.", "invalid_code");
  }

  await db
    .update(users)
    .set({ totpSecretEnc: user.totpPendingEnc, totpPendingEnc: null, totpEnabled: true, totpLastStep: step })
    .where(eq(users.id, user.id));
  const codes = await regenerateBackupCodes(user.id);
  await recordAttempt(user.email, clientIp(req), true, "mfa");
  await audit(req, { action: "auth.mfa.enabled", userId: user.id });
  await completeLogin(req, res, user.id);
  res.json({ stage: "ok", backupCodes: codes });
});

async function completeLogin(req: Request, res: Response, userId: number) {
  await rotateSession(req, res, req.session!.id, userId, true);
  await db.update(users).set({ lastLoginAt: new Date(), lastLoginIp: clientIp(req) }).where(eq(users.id, userId));
  await audit(req, { action: "auth.login.success", userId });
}

// ── Reconfirmar identidad (para acciones sensibles) ──────────────────
authRouter.post("/reauth", authLimiter, requireAuth, async (req, res) => {
  const user = req.user!;
  const input = parseBody(reauthSchema, req);
  const locked = await lockMinutesLeft(user.email);
  if (locked) throw lockedError(locked);

  const ok = "code" in input ? await checkTotp(user, input.code) : await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    await recordAttempt(user.email, clientIp(req), false, "mfa");
    await audit(req, { action: "auth.reauth.failed" });
    const nowLocked = await lockMinutesLeft(user.email);
    if (nowLocked) {
      await destroySession(res, req.session!.id);
      throw lockedError(nowLocked);
    }
    throw new HttpError(401, "code" in input ? "Código incorrecto" : "Contraseña incorrecta", "invalid_code");
  }
  await markReauth(req.session!.id);
  await audit(req, { action: "auth.reauth", metadata: { method: "code" in input ? "totp" : "password" } });
  res.json({ reauthValidUntil: new Date(Date.now() + REAUTH_WINDOW_MS).toISOString() });
});

// ── Cerrar sesión ────────────────────────────────────────────────────
authRouter.post("/logout", async (req, res) => {
  if (req.session) {
    await audit(req, { action: "auth.logout" });
    await destroySession(res, req.session.id);
  } else {
    await destroySession(res);
  }
  res.json({ ok: true });
});
