import express from "express";
import cookieParser from "cookie-parser";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./config/env";
import { pool } from "./db/client";
import { attachSession } from "./middleware/auth";
import { errorHandler, notFoundApi } from "./middleware/errors";
import { apiLimiter, csrfProtection, helmetMiddleware, noIndex, noStore } from "./middleware/security";
import { authRouter } from "./modules/auth/routes";
import { settingsRouter } from "./modules/settings/routes";
import { auditRouter } from "./modules/audit/routes";
import { vaultRouter } from "./modules/vault/routes";
import { clientsRouter } from "./modules/clients/routes";
import { projectsRouter } from "./modules/projects/routes";
import { invoicesRouter, recurringRouter } from "./modules/invoices/routes";
import { expensesRouter } from "./modules/expenses/routes";
import { appsRouter, licensesRouter } from "./modules/apps/routes";
import { remindersRouter } from "./modules/reminders/routes";
import { dashboardRouter } from "./modules/dashboard/routes";
import { reportsRouter } from "./modules/reports/routes";
import { backupRouter } from "./modules/backup/routes";
import { usersRouter } from "./modules/users/routes";
import { cronRouter } from "./modules/cron/routes";
import { searchRouter } from "./modules/search/routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(noIndex);
  app.use(helmetMiddleware);

  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").send("User-agent: *\nDisallow: /\n");
  });

  // ── API ────────────────────────────────────────────────────────────
  const api = express.Router();
  api.use(noStore);
  api.use(apiLimiter);
  api.use(express.json({ limit: "1mb" }));
  api.use(cookieParser());

  api.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ ok: true });
  });

  api.use("/cron", cronRouter);

  api.use(attachSession);
  api.use(csrfProtection);

  api.use("/auth", authRouter);
  api.use("/settings", settingsRouter);
  api.use("/audit", auditRouter);
  api.use("/vault", vaultRouter);
  api.use("/clients", clientsRouter);
  api.use("/projects", projectsRouter);
  api.use("/invoices", invoicesRouter);
  api.use("/recurring", recurringRouter);
  api.use("/expenses", expensesRouter);
  api.use("/apps", appsRouter);
  api.use("/licenses", licensesRouter);
  api.use("/reminders", remindersRouter);
  api.use("/dashboard", dashboardRouter);
  api.use("/reports", reportsRouter);
  api.use("/backup", backupRouter);
  api.use("/users", usersRouter);
  api.use("/search", searchRouter);

  api.use(notFoundApi);
  app.use("/api", api);

  // ── Frontend compilado (React) ─────────────────────────────────────
  const clientDir = findClientDir();
  if (clientDir) {
    app.use(
      "/assets",
      express.static(resolve(clientDir, "assets"), { immutable: true, maxAge: "1y", index: false }),
    );
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }));
    // Cualquier otra ruta GET devuelve la SPA (React Router se encarga).
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(resolve(clientDir, "index.html"));
    });
  } else if (env.isProd) {
    console.warn("⚠️  No se encontró dist/client. ¿Ejecutaste `npm run build`?");
  }

  app.use(errorHandler);
  return app;
}

function findClientDir() {
  const here = dirname(fileURLToPath(import.meta.url));
  return [resolve(process.cwd(), "dist/client"), resolve(here, "../client")].find((p) =>
    existsSync(resolve(p, "index.html")),
  );
}
