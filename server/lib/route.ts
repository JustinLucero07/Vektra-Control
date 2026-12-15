import type { Request } from "express";
import { badRequest } from "./http";

/** Lee un parámetro :id numérico de la ruta. */
export function paramId(req: Request, name = "id") {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n <= 0) throw badRequest("Identificador no válido");
  return n;
}

export const isAdmin = (req: Request) => req.user?.role === "admin";

/** Lista de campos que cambiaron (para la auditoría, sin valores). */
export function changedFields<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  return Object.keys(after).filter((k) => String(before[k] ?? "") !== String(after[k as keyof T] ?? ""));
}
