import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../lib/http";

export function notFoundApi(_req: Request, res: Response) {
  res.status(404).json({ error: { message: "Ruta no encontrada", code: "not_found" } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] ??= issue.message;
    }
    return res.status(400).json({
      error: { message: Object.values(fields)[0] ?? "Datos no válidos", code: "validation", fields },
    });
  }
  if (err instanceof HttpError) {
    const fields = (err.details as { fields?: Record<string, string> } | undefined)?.fields;
    return res.status(err.status).json({ error: { message: err.message, code: err.code, details: err.details, fields } });
  }
  // Errores de body JSON malformado o demasiado grande.
  const e = err as { type?: string; status?: number };
  if (e?.type === "entity.parse.failed") {
    return res.status(400).json({ error: { message: "JSON inválido", code: "bad_json" } });
  }
  if (e?.type === "entity.too.large") {
    return res.status(413).json({ error: { message: "Contenido demasiado grande", code: "too_large" } });
  }
  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: { message: "Error interno del servidor", code: "internal" } });
}
