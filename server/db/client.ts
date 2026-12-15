import { existsSync } from "node:fs";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../config/env";
import * as schema from "./schema";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * En hosting compartido (Hostinger) el usuario MySQL suele tener permiso solo como
 * 'usuario'@'localhost' por socket Unix, no por TCP. Si DB_HOST es localhost y existe
 * el socket, se usa automáticamente. DB_SOCKET permite indicarlo a mano.
 */
const SOCKET_CANDIDATES = [
  "/var/run/mysqld/mysqld.sock",
  "/run/mysqld/mysqld.sock",
  "/var/lib/mysql/mysql.sock",
  "/tmp/mysql.sock",
];
export const dbSocketPath =
  env.DB_SOCKET || (env.DB_HOST === "localhost" ? SOCKET_CANDIDATES.find((p) => existsSync(p)) : undefined);

export const pool = mysql.createPool({
  ...(dbSocketPath ? { socketPath: dbSocketPath } : { host: env.DB_HOST, port: env.DB_PORT }),
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: env.DB_CONNECTION_LIMIT,
  waitForConnections: true,
  maxIdle: 2,
  idleTimeout: 60_000,
  enableKeepAlive: true,
  timezone: "Z", // todas las fechas en UTC
  dateStrings: ["DATE"], // columnas DATE como "YYYY-MM-DD", sin desfases de zona horaria
  decimalNumbers: false, // DECIMAL como string: nunca perder precisión en montos
  charset: "utf8mb4",
  ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
  // MySQL 8 (caching_sha2_password) sin TLS necesita la clave pública del servidor.
  // Solo se permite pedirla si la BD está en la misma máquina (no hay red que interceptar).
  allowPublicKeyRetrieval: LOCAL_HOSTS.has(env.DB_HOST),
});

// Las marcas de tiempo por defecto (CURRENT_TIMESTAMP) también en UTC.
pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

export const db = drizzle(pool, { schema, mode: "default", casing: "snake_case" });
export type DB = typeof db;
