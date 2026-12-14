/**
 * Sesiones propias guardadas en MySQL.
 *
 * - La cookie lleva un token aleatorio de 256 bits. En la BD solo se guarda
 *   HMAC(SESSION_SECRET, token): una copia de la BD no sirve para suplantar sesiones.
 * - Una sesión "a medias" (contraseña correcta, sin 2FA) dura 10 minutos y solo
 *   permite completar el 2FA.
 * - Al completar el 2FA se emite una sesión NUEVA (evita fijación de sesión).
 */
import type { Request, Response, CookieOptions } from "express";
import { and, eq, lt, ne } from "drizzle-orm";
import { db } from "../db/client";
import { sessions, users } from "../db/schema";
import { env } from "../config/env";
import { hmac, randomHex, randomToken } from "./crypto";
import { clientIp, clientUa } from "./request";

export const COOKIE_NAME = env.secureCookies ? "__Host-vk_sid" : "vk_sid";
const PENDING_MFA_MINUTES = 10;
const ACTIVITY_WRITE_EVERY_MS = 60_000;
export const REAUTH_WINDOW_MS = 10 * 60_000;

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.secureCookies,
  sameSite: "strict",
  path: "/",
});

export type SessionRow = typeof sessions.$inferSelect;
export type UserRow = typeof users.$inferSelect;

export async function createSession(req: Request, res: Response, userId: number, mfaVerified: boolean) {
  const token = randomToken(32);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + (mfaVerified ? env.SESSION_MAX_HOURS * 3_600_000 : PENDING_MFA_MINUTES * 60_000),
  );
  const row = {
    id: hmac(token),
    userId,
    mfaVerified,
    csrfToken: randomHex(32),
    reauthAt: mfaVerified ? now : null,
    ip: clientIp(req),
    userAgent: clientUa(req),
    createdAt: now,
    lastActivityAt: now,
    expiresAt,
  };
  await db.insert(sessions).values(row);
  res.cookie(COOKIE_NAME, token, cookieOptions());
  return row as SessionRow;
}

/** Emite una sesión nueva reemplazando la actual (evita fijación de sesión). Un solo Set-Cookie. */
export async function rotateSession(req: Request, res: Response, oldId: string, userId: number, mfaVerified: boolean) {
  await db.delete(sessions).where(eq(sessions.id, oldId));
  return createSession(req, res, userId, mfaVerified);
}

export async function destroySession(res: Response, sessionId?: string) {
  if (sessionId) await db.delete(sessions).where(eq(sessions.id, sessionId));
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

/** Carga la sesión de la cookie, validando expiración absoluta e inactividad. */
export async function loadSession(req: Request, res: Response) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token || typeof token !== "string" || token.length > 100) return null;
  const id = hmac(token);

  const [found] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);
  if (!found) {
    res.clearCookie(COOKIE_NAME, cookieOptions());
    return null;
  }

  const { session, user } = found;
  const now = Date.now();
  const idleLimit = session.lastActivityAt.getTime() + env.SESSION_IDLE_MINUTES * 60_000;
  const passwordChangedAfter = user.passwordChangedAt && user.passwordChangedAt > session.createdAt;

  if (session.expiresAt.getTime() < now || idleLimit < now || !user.isActive || passwordChangedAfter) {
    await destroySession(res, session.id);
    return null;
  }

  // Registrar actividad (como máximo una escritura por minuto por sesión).
  if (now - session.lastActivityAt.getTime() > ACTIVITY_WRITE_EVERY_MS) {
    session.lastActivityAt = new Date(now);
    await db.update(sessions).set({ lastActivityAt: session.lastActivityAt }).where(eq(sessions.id, session.id));
  }
  return { session, user };
}

export const markReauth = (sessionId: string) =>
  db.update(sessions).set({ reauthAt: new Date() }).where(eq(sessions.id, sessionId));

export const hasRecentReauth = (s: SessionRow) =>
  !!s.reauthAt && Date.now() - s.reauthAt.getTime() < REAUTH_WINDOW_MS;

export const revokeOtherSessions = (userId: number, keepId: string) =>
  db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepId)));

export const purgeExpiredSessions = () => db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
