// Datos de ejemplo para desarrollo. Se niega a correr en producción.
// Uso: npm run db:seed   (los datos de cada módulo se agregan en las siguientes fases)
import { pool } from "../server/db/client";
import { env } from "../server/config/env";

if (env.isProd) {
  console.error("❌ El seed está desactivado en producción (NODE_ENV=production).");
  process.exit(1);
}
console.log("ℹ️  Aún no hay datos de ejemplo: se agregan con los módulos de clientes, cobros, etc.");
await pool.end();
