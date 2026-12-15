import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as util from "node:util";
import { z } from "zod";
import { startDiagnosticServer } from "./diagnostic";

// Carga .env si existe (desarrollo). En Hostinger las variables vienen del panel
// y tienen prioridad: nunca se sobrescriben con el archivo.
const envFile = resolve(process.cwd(), ".env");
const parseEnv = (util as { parseEnv?: (s: string) => Record<string, string> }).parseEnv;
if (parseEnv && existsSync(envFile)) {
  for (const [k, v] of Object.entries(parseEnv(readFileSync(envFile, "utf8")))) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.string().url().transform((u) => u.replace(/\/+$/, "")),
  APP_TIMEZONE: z.string().default("America/Guayaquil"),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().min(1),
  DB_SSL: bool,
  DB_SOCKET: z.string().optional().default(""),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(20).default(5),

  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  VAULT_KEY: z
    .string()
    .min(1, "VAULT_KEY es obligatoria")
    .refine(
      (v) => /^[0-9a-f]{64}$/i.test(v.trim()) || Buffer.from(v.trim(), "base64").length === 32,
      "VAULT_KEY debe ser de 32 bytes en base64 (44 caracteres, genera una con npm run gen:keys)",
    ),
  VAULT_KEY_PREVIOUS: z.string().optional().default(""),
  CRON_TOKEN: z.string().min(24, "CRON_TOKEN debe tener al menos 24 caracteres"),

  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(72).default(12),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  AUTO_MIGRATE: bool,

  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().default(465),
  SMTP_SECURE: bool,
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default(""),
  ALERT_EMAIL: z.string().optional().default(""),

  BOOTSTRAP_ADMIN_EMAIL: z.string().optional().default(""),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().optional().default(""),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  console.error("\n❌ Variables de entorno inválidas o faltantes:\n");
  for (const l of lines) console.error(`   • ${l}`);
  console.error("\n   Revisa tu .env o las variables de entorno de Hostinger (ver .env.example).\n");
  if (process.env.NODE_ENV === "production") {
    // En el hosting: mostrar qué falta en el navegador en lugar de un 503 sin explicación.
    startDiagnosticServer("Faltan variables de entorno o tienen un valor no válido", [
      ...lines,
      "Agrégalas en Hostinger → tu App web → Variables de entorno (ver .env.example).",
    ]);
    await new Promise(() => {}); // detiene el resto del arranque
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === "production",
  /** Cookies "secure" solo si la app se sirve por HTTPS. */
  secureCookies: parsed.data.APP_URL.startsWith("https://"),
  appOrigin: new URL(parsed.data.APP_URL).origin,
};
