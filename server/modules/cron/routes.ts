import { Router } from "express";
import { env } from "../../config/env";
import { safeEqual } from "../../lib/crypto";
import { HttpError } from "../../lib/http";
import { runJobs } from "../../jobs";

/**
 * Endpoint para el cron de hPanel. Protegido con CRON_TOKEN:
 *   curl -fsS -H "Authorization: Bearer TOKEN" https://panel.../api/cron/run
 *   o  https://panel.../api/cron/run?token=TOKEN   (para wget)
 */
export const cronRouter = Router();

cronRouter.all("/run", async (req, res) => {
  const header = req.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const token = header || String(req.query.token ?? "");
  if (!token || !safeEqual(token, env.CRON_TOKEN)) throw new HttpError(401, "Token inválido", "unauthorized");
  res.json({ ok: true, ...(await runJobs("cron")) });
});
