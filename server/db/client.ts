import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../config/env";
import * as schema from "./schema";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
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
