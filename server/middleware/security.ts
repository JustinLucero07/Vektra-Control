import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env";
import { safeEqual } from "../lib/crypto";
import { HttpError } from "../lib/http";

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "default-src": ["'self'"],
      "script-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:"],
      "font-src": ["'self'"],
      "connect-src": ["'self'"],
      "frame-ancestors": ["'none'"],
      "form-action": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "upgrade-insecure-requests": env.secureCookies ? [] : null,
    },
  },
  strictTransportSecurity: env.secureCookies ? { maxAge: 31_536_000, includeSubDomains: false } : false,
  referrerPolicy: { policy: "no-referrer" },
  crossOriginEmbedderPolicy: false,
});

/** Panel privado: que ningún buscador lo indexe. */
export function noIndex(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  next();
}

/** Las respuestas de la API nunca se guardan en caché (pueden contener datos sensibles). */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Protección CSRF en dos capas para métodos que modifican datos:
 *  1. El Origin (o Referer) debe ser exactamente APP_URL.
 *  2. Con sesión, la cabecera X-CSRF-Token debe coincidir con el token de la sesión.
 * (Además la cookie es sameSite=strict.)
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get("origin") ?? (req.get("referer") ? safeOrigin(req.get("referer")!) : null);
  if (origin !== env.appOrigin) {
    return next(new HttpError(403, "Origen de la solicitud no permitido", "bad_origin"));
  }
  if (req.session) {
    const sent = req.get("x-csrf-token") ?? "";
    if (!safeEqual(sent, req.session.csrfToken)) {
      return next(new HttpError(403, "Token CSRF inválido. Recarga la página.", "bad_csrf"));
    }
  }
  next();
}

function safeOrigin(url: string) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const limitHandler = (message: string) => (_req: Request, _res: Response, next: NextFunction) =>
  next(new HttpError(429, message, "rate_limited"));

/** Límite general de la API. */
export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: limitHandler("Demasiadas solicitudes. Espera un momento."),
});

/** Límite estricto para login / 2FA / reconfirmación, por IP. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: limitHandler("Demasiados intentos desde esta conexión. Intenta en 15 minutos."),
});
