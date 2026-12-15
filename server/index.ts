import { env } from "./config/env";
import { createApp } from "./app";
import { dbRoute, initDb, pool } from "./db/client";
import { runMigrations } from "./db/migrate";
import { countUsers, createUser } from "./lib/users";
import { runJobs } from "./jobs";
import { ensureDefaultCategories } from "./modules/expenses/routes";
import { explainStartupError, startDiagnosticServer } from "./config/diagnostic";

class BootstrapError extends Error {
  code = "BOOTSTRAP_ADMIN";
  constructor(public reasons: string[]) {
    super(reasons.join("; "));
  }
}

async function main() {
  await initDb();
  if (env.AUTO_MIGRATE) {
    await runMigrations();
    console.log("✓ Migraciones al día");
  }

  // Primer administrador sin consola (solo si la tabla de usuarios está vacía).
  if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD && (await countUsers()) === 0) {
    try {
      await createUser({
        email: env.BOOTSTRAP_ADMIN_EMAIL,
        password: env.BOOTSTRAP_ADMIN_PASSWORD,
        name: "Administrador",
        role: "admin",
      });
    } catch (e) {
      const issues = (e as { issues?: { message: string }[] }).issues;
      throw new BootstrapError(issues ? issues.map((i) => i.message) : [(e as Error).message]);
    }
    console.log(`✓ Administrador creado: ${env.BOOTSTRAP_ADMIN_EMAIL}. BORRA ya las variables BOOTSTRAP_ADMIN_*.`);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`✓ Vektra Control escuchando en el puerto ${env.PORT} (${env.NODE_ENV})`);
  });

  await ensureDefaultCategories();

  // Tareas programadas: al arrancar y cada 6 horas (además del cron de hPanel).
  const jobs = (src: "startup" | "timer") => runJobs(src).catch((e) => console.error("[jobs]", e));
  setTimeout(() => jobs("startup"), 10_000).unref();
  setInterval(() => jobs("timer"), 6 * 3_600_000).unref();

  const shutdown = () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("❌ No se pudo iniciar la aplicación:", err);
  if (env.isProd) {
    const { title, lines } = explainStartupError(err, {
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      name: env.DB_NAME,
      route: dbRoute,
      passwordLength: env.DB_PASSWORD.length,
      passwordHasSpaces: env.DB_PASSWORD !== env.DB_PASSWORD.trim(),
    });
    startDiagnosticServer(title, lines);
  } else {
    process.exit(1);
  }
});
