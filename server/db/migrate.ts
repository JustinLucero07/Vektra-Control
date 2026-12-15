import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { db, initDb } from "./client";

/** Busca la carpeta db/migrations tanto en desarrollo (tsx) como compilado (dist/server). */
function migrationsFolder() {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(process.cwd(), "db/migrations"),
    resolve(here, "../../db/migrations"),
    resolve(here, "../db/migrations"),
  ];
  const found = candidates.find((p) => existsSync(resolve(p, "meta/_journal.json")));
  if (!found) throw new Error("No se encontró la carpeta db/migrations");
  return found;
}

export async function runMigrations() {
  await initDb();
  const folder = migrationsFolder();
  await migrate(db, { migrationsFolder: folder, migrationsTable: "__migrations" });
}
