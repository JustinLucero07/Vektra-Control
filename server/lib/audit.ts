import type { Request } from "express";
import { db } from "../db/client";
import { auditLogs } from "../db/schema";
import { clientIp, clientUa } from "./request";

interface AuditInput {
  action: string;
  userId?: number | null;
  entityType?: string;
  entityId?: number;
  metadata?: Record<string, unknown>;
}

/** Claves que jamás deben terminar en la auditoría. */
const FORBIDDEN_KEYS = /pass|secret|token|code|key|notes/i;

function scrub(meta?: Record<string, unknown>) {
  if (!meta) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) out[k] = FORBIDDEN_KEYS.test(k) ? "[oculto]" : v;
  return out;
}

/**
 * Registra una acción. Nunca lanza error: si falla, lo informa en consola
 * para no romper la operación principal.
 */
export async function audit(req: Request | null, input: AuditInput) {
  try {
    await db.insert(auditLogs).values({
      action: input.action,
      userId: input.userId !== undefined ? input.userId : (req?.user?.id ?? null),
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: scrub(input.metadata),
      ip: req ? clientIp(req) : null,
      userAgent: req ? clientUa(req) : null,
    });
  } catch (err) {
    console.error("[audit] no se pudo registrar", input.action, err);
  }
}
