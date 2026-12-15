import { existsSync } from "node:fs";
import mysql, { type Pool, type PoolOptions } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../config/env";
import * as schema from "./schema";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/** Sockets Unix habituales de MySQL/MariaDB en hosting compartido (Hostinger, cPanel…). */
const SOCKET_CANDIDATES = [
  "/var/lib/mysql/mysql.sock",
  "/var/run/mysqld/mysqld.sock",
  "/run/mysqld/mysqld.sock",
  "/tmp/mysql.sock",
];

const baseOptions: PoolOptions = {
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: env.DB_CONNECTION_LIMIT,
  waitForConnections: true,
  maxIdle: 2,
  idleTimeout: 60_000,
  enableKeepAlive: true,
  connectTimeout: 10_000,
  timezone: "Z", // todas las fechas en UTC
  dateStrings: ["DATE"], // columnas DATE como "YYYY-MM-DD", sin desfases de zona horaria
  decimalNumbers: false, // DECIMAL como string: nunca perder precisión en montos
  charset: "utf8mb4",
  ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
};

interface Route { label: string; options: PoolOptions }

/** Formas de conectar a probar, en orden. */
function routes(): Route[] {
  if (env.DB_SOCKET) return [{ label: `socket ${env.DB_SOCKET}`, options: { socketPath: env.DB_SOCKET } }];
  const tcp = (host: string): Route => ({
    label: `${host}:${env.DB_PORT}`,
    // MySQL 8 sin TLS necesita la clave pública; solo se permite pedirla en la misma máquina.
    options: { host, port: env.DB_PORT, allowPublicKeyRetrieval: LOCAL_HOSTS.has(host) },
  });
  if (!LOCAL_HOSTS.has(env.DB_HOST)) return [tcp(env.DB_HOST)];
  const sockets = SOCKET_CANDIDATES.filter((p) => existsSync(p)).map((p) => ({ label: `socket ${p}`, options: { socketPath: p } }));
  return [...sockets, tcp(env.DB_HOST), ...(env.DB_HOST === "localhost" ? [tcp("127.0.0.1")] : [])];
}

function createPool(route: Route) {
  const p = mysql.createPool({ ...baseOptions, ...route.options });
  // Las marcas de tiempo por defecto (CURRENT_TIMESTAMP) también en UTC.
  p.on("connection", (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
  return p;
}

const first = routes()[0]!;
export let pool: Pool = createPool(first);
export let db = drizzle(pool, { schema, mode: "default", casing: "snake_case" });
export type DB = typeof db;
export let dbRoute = first.label;

/** Error con el detalle de cada intento de conexión (sin contraseñas). */
export class DbConnectError extends Error {
  constructor(public attempts: { route: string; code: string; message: string }[]) {
    super(`No se pudo conectar a MySQL: ${attempts.map((a) => `${a.route} → ${a.code}`).join("; ")}`);
    const access = attempts.find((a) => a.code === "ER_ACCESS_DENIED_ERROR");
    (this as { code?: string }).code = access ? access.code : attempts[attempts.length - 1]?.code;
  }
}

let ready: Promise<void> | null = null;

/**
 * Prueba las formas de conexión (socket(s) y TCP) y se queda con la primera que funcione.
 * Idempotente: se puede llamar varias veces.
 */
export function initDb() {
  ready ??= (async () => {
    const attempts: DbConnectError["attempts"] = [];
    const list = routes();
    for (let i = 0; i < list.length; i++) {
      const route = list[i]!;
      const candidate = i === 0 ? pool : createPool(route);
      try {
        await candidate.query("SELECT 1");
        if (candidate !== pool) {
          await pool.end().catch(() => {});
          pool = candidate;
          db = drizzle(pool, { schema, mode: "default", casing: "snake_case" });
        }
        dbRoute = route.label;
        if (list.length > 1) console.log(`✓ MySQL conectado por ${route.label}`);
        return;
      } catch (e) {
        const err = e as { code?: string; message?: string };
        attempts.push({ route: route.label, code: err.code ?? "SIN_CODIGO", message: String(err.message ?? e).slice(0, 200) });
        if (candidate !== pool) await candidate.end().catch(() => {});
      }
    }
    ready = null;
    throw new DbConnectError(attempts);
  })();
  return ready;
}
