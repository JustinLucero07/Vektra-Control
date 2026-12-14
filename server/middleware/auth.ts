import type { NextFunction, Request, Response } from "express";
import type { Role } from "@shared/auth";
import { loadSession, hasRecentReauth } from "../lib/session";
import { forbidden, HttpError, unauthorized } from "../lib/http";

/** Adjunta req.session / req.user si hay una cookie válida (no exige nada). */
export async function attachSession(req: Request, res: Response, next: NextFunction) {
  const loaded = await loadSession(req, res);
  if (loaded) {
    req.session = loaded.session;
    req.user = loaded.user;
  }
  next();
}

/** Exige sesión con el 2FA completado. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.session || !req.user) return next(unauthorized());
  if (!req.session.mfaVerified) return next(new HttpError(401, "Falta verificar el 2FA", "mfa_required"));
  next();
}

/** Exige sesión "a medias": contraseña correcta pero 2FA pendiente. */
export function requirePendingMfa(req: Request, _res: Response, next: NextFunction) {
  if (!req.session || !req.user) return next(unauthorized("Tu sesión expiró, vuelve a iniciar sesión"));
  if (req.session.mfaVerified) return next(new HttpError(400, "La sesión ya está verificada", "already_verified"));
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** Acciones sensibles: exige haber reconfirmado identidad en los últimos 10 min. */
export function requireRecentAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.session || !hasRecentReauth(req.session)) {
    return next(new HttpError(403, "Confirma tu identidad para continuar", "reauth_required"));
  }
  next();
}
