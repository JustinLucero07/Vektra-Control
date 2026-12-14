// Aplica las migraciones pendientes de db/migrations a la base de datos.
// Uso: npm run db:migrate
import { runMigrations } from "../server/db/migrate";
import { pool } from "../server/db/client";

try {
  await runMigrations();
  console.log("✓ Migraciones aplicadas correctamente");
} catch (err) {
  console.error("❌ Error al migrar:", err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
