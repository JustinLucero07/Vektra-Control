// Genera db/vektra-control-completo.sql: TODAS las tablas en un solo archivo,
// listo para importar en phpMyAdmin (Hostinger) si prefieres crear las tablas a mano.
// Incluye el registro de migraciones para que la app no intente crearlas otra vez.
// Uso: npm run db:sql
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const dir = "db/migrations";
const journal = JSON.parse(readFileSync(`${dir}/meta/_journal.json`, "utf8"));
const out = [
  "-- ═══════════════════════════════════════════════════════════════════",
  "--  Vektra Control · Esquema completo de la base de datos (MySQL 8 / MariaDB 10.6+)",
  `--  Generado: ${new Date().toISOString().slice(0, 10)} · ${journal.entries.length} migraciones`,
  "--",
  "--  Cómo usarlo en Hostinger:",
  "--   hPanel → Bases de datos → phpMyAdmin → selecciona tu base → Importar → este archivo.",
  "--  (No es obligatorio: con AUTO_MIGRATE=true la app crea las tablas sola al arrancar.)",
  "-- ═══════════════════════════════════════════════════════════════════",
  "",
  "SET NAMES utf8mb4;",
  "SET time_zone = '+00:00';",
  "SET FOREIGN_KEY_CHECKS = 0;",
  "",
];
const inserts = [];
for (const e of journal.entries) {
  const sql = readFileSync(`${dir}/${e.tag}.sql`, "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");
  out.push(`-- ─── Migración ${e.tag} ───────────────────────────────────────`);
  for (const stmt of sql.split("--> statement-breakpoint")) {
    const s = stmt.trim();
    if (s) out.push(s.endsWith(";") ? s : `${s};`, "");
  }
  inserts.push(`  ('${hash}', ${e.when})`);
}
out.push(
  "-- ─── Datos iniciales: categorías de gastos ───────────────────────",
  "INSERT IGNORE INTO `expense_categories` (`name`, `color`) VALUES",
  "  ('Hosting', '#2FA6F2'), ('Dominios', '#22E1E6'), ('Licencias', '#7E6BE6'), ('Suscripciones', '#1C68F1'),",
  "  ('Publicidad', '#F5B544'), ('Herramientas', '#2DD4A3'), ('Otros', '#8691A5');",
  "",
  "-- ─── Registro de migraciones (para que la app sepa que ya están aplicadas) ───",
  "CREATE TABLE IF NOT EXISTS `__migrations` (",
  "  `id` serial PRIMARY KEY,",
  "  `hash` text NOT NULL,",
  "  `created_at` bigint",
  ");",
  "INSERT INTO `__migrations` (`hash`, `created_at`) VALUES",
  inserts.join(",\n") + ";",
  "",
  "SET FOREIGN_KEY_CHECKS = 1;",
  "",
);
writeFileSync("db/vektra-control-completo.sql", out.join("\n"));
console.log(`✓ db/vektra-control-completo.sql (${journal.entries.length} migraciones)`);
