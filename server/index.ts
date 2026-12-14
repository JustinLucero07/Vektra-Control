import { env } from "./config/env";
import { createApp } from "./app";
import { pool } from "./db/client";
import { runMigrations } from "./db/migrate";
import { countUsers, createUser } from "./lib/users";
import { purgeExpiredSessions } from "./lib/session";

async function main() {
  if (env.AUTO_MIGRATE) {
    await runMigrations();
    console.log("✓ Migraciones al día");
  }

  // Primer administrador sin consola (solo si la tabla de usuarios está vacía).
  if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD && (await countUsers()) === 0) {
    await createUser({
      email: env.BOOTSTRAP_ADMIN_EMAIL,
      password: env.BOOTSTRAP_ADMIN_PASSWORD,
      name: "Administrador",
      role: "admin",
    });
    console.log(`✓ Administrador creado: ${env.BOOTSTRAP_ADMIN_EMAIL}. BORRA ya las variables BOOTSTRAP_ADMIN_*.`);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`✓ Vektra Control escuchando en el puerto ${env.PORT} (${env.NODE_ENV})`);
  });

  // Limpieza de sesiones vencidas cada hora (timer liviano, sin workers).
  const timer = setInterval(() => purgeExpiredSessions().catch(() => {}), 3_600_000);
  timer.unref();

  const shutdown = () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("❌ No se pudo iniciar la aplicación:", err);
  process.exit(1);
});
