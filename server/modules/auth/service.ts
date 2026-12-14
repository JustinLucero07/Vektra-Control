import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { backupCodes, loginAttempts, users } from "../../db/schema";
import { decrypt, encrypt } from "../../lib/crypto";
import {
  formatBackupCode, generateBackupCodes, hashBackupCode, verifyBackupCode, verifyTotp,
} from "../../lib/totp";

export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 15;
const TOTP_AAD = "user:totp";

export const encryptTotp = (secret: string) => encrypt(secret, TOTP_AAD);
export const decryptTotp = (enc: string) => decrypt(enc, TOTP_AAD);

export const findUserByEmail = async (email: string) =>
  (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];

export const findUserById = async (id: number) =>
  (await db.select().from(users).where(eq(users.id, id)).limit(1))[0];

export async function recordAttempt(email: string, ip: string | null, success: boolean, stage: "password" | "mfa") {
  await db.insert(loginAttempts).values({ email, ip, success, stage, createdAt: new Date() });
}

/**
 * Bloqueo por cuenta: 5 fallos consecutivos (contraseña o 2FA) en menos de
 * 15 minutos bloquean el correo durante 15 minutos desde el último fallo.
 * Funciona igual si el correo no existe, para no revelar qué cuentas hay.
 * Devuelve los minutos que faltan, o 0 si no está bloqueado.
 */
export async function lockMinutesLeft(email: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 3_600_000);
  const rows = await db
    .select({ success: loginAttempts.success, at: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), gte(loginAttempts.createdAt, since)))
    .orderBy(desc(loginAttempts.createdAt), desc(loginAttempts.id))
    .limit(MAX_FAILURES);

  if (rows.length < MAX_FAILURES || rows.some((r) => r.success)) return 0;
  const newest = rows[0]!.at.getTime();
  const oldest = rows[MAX_FAILURES - 1]!.at.getTime();
  if (newest - oldest > LOCK_MINUTES * 60_000) return 0;
  const until = newest + LOCK_MINUTES * 60_000;
  return until > Date.now() ? Math.ceil((until - Date.now()) / 60_000) : 0;
}

export async function countBackupCodesLeft(userId: number) {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(backupCodes)
    .where(and(eq(backupCodes.userId, userId), isNull(backupCodes.usedAt)));
  return Number(row?.n ?? 0);
}

/** Reemplaza todos los códigos de respaldo y devuelve los nuevos en claro (se muestran una sola vez). */
export async function regenerateBackupCodes(userId: number) {
  const codes = generateBackupCodes(10);
  const hashes = await Promise.all(codes.map(hashBackupCode));
  await db.transaction(async (tx) => {
    await tx.delete(backupCodes).where(eq(backupCodes.userId, userId));
    await tx.insert(backupCodes).values(hashes.map((codeHash) => ({ userId, codeHash })));
  });
  return codes.map(formatBackupCode);
}

/** Verifica un código TOTP y, si es válido, guarda el paso usado (anti-reutilización). */
export async function checkTotp(user: typeof users.$inferSelect, code: string) {
  if (!user.totpSecretEnc) return false;
  const step = await verifyTotp(decryptTotp(user.totpSecretEnc), code, user.totpLastStep ?? null);
  if (step === null) return false;
  await db.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
  return true;
}

/** Consume un código de respaldo si coincide con alguno sin usar. */
export async function consumeBackupCode(userId: number, code: string) {
  const rows = await db
    .select()
    .from(backupCodes)
    .where(and(eq(backupCodes.userId, userId), isNull(backupCodes.usedAt)));
  for (const row of rows) {
    if (await verifyBackupCode(code, row.codeHash)) {
      await db.update(backupCodes).set({ usedAt: new Date() }).where(eq(backupCodes.id, row.id));
      return true;
    }
  }
  return false;
}
