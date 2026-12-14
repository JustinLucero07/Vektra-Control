import {
  mysqlTable, int, bigint, varchar, char, text, boolean, datetime, json, mysqlEnum, index, uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

const createdAt = () =>
  datetime({ mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`);
const updatedAt = () =>
  datetime({ mode: "date" })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => new Date());

export const users = mysqlTable(
  "users",
  {
    id: int().autoincrement().primaryKey(),
    email: varchar({ length: 190 }).notNull(),
    name: varchar({ length: 120 }).notNull(),
    passwordHash: varchar({ length: 100 }).notNull(),
    role: mysqlEnum(["admin", "assistant"]).notNull().default("admin"),
    /** Secreto TOTP cifrado con VAULT_KEY. */
    totpSecretEnc: text(),
    /** Secreto TOTP en proceso de configuración (aún no confirmado). */
    totpPendingEnc: text(),
    totpEnabled: boolean().notNull().default(false),
    /** Último paso de tiempo TOTP aceptado: impide reutilizar un código. */
    totpLastStep: bigint({ mode: "number" }),
    isActive: boolean().notNull().default(true),
    passwordChangedAt: datetime({ mode: "date" }),
    lastLoginAt: datetime({ mode: "date" }),
    lastLoginIp: varchar({ length: 45 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const backupCodes = mysqlTable(
  "backup_codes",
  {
    id: int().autoincrement().primaryKey(),
    userId: int().notNull().references(() => users.id, { onDelete: "cascade" }),
    codeHash: varchar({ length: 100 }).notNull(),
    usedAt: datetime({ mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [index("backup_codes_user_idx").on(t.userId)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    /** HMAC-SHA256(SESSION_SECRET, token). El token real solo vive en la cookie. */
    id: char({ length: 64 }).primaryKey(),
    userId: int().notNull().references(() => users.id, { onDelete: "cascade" }),
    mfaVerified: boolean().notNull().default(false),
    csrfToken: char({ length: 64 }).notNull(),
    reauthAt: datetime({ mode: "date" }),
    ip: varchar({ length: 45 }),
    userAgent: varchar({ length: 255 }),
    createdAt: createdAt(),
    lastActivityAt: datetime({ mode: "date" }).notNull(),
    expiresAt: datetime({ mode: "date" }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const loginAttempts = mysqlTable(
  "login_attempts",
  {
    id: bigint({ mode: "number" }).autoincrement().primaryKey(),
    email: varchar({ length: 190 }).notNull(),
    ip: varchar({ length: 45 }),
    success: boolean().notNull(),
    stage: mysqlEnum(["password", "mfa"]).notNull().default("password"),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_email_idx").on(t.email, t.createdAt), index("login_attempts_ip_idx").on(t.ip, t.createdAt)],
);

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: bigint({ mode: "number" }).autoincrement().primaryKey(),
    userId: int().references(() => users.id, { onDelete: "set null" }),
    action: varchar({ length: 64 }).notNull(),
    entityType: varchar({ length: 40 }),
    entityId: int(),
    ip: varchar({ length: 45 }),
    userAgent: varchar({ length: 255 }),
    metadata: json().$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_created_idx").on(t.createdAt),
    index("audit_entity_idx").on(t.entityType, t.entityId),
    index("audit_user_idx").on(t.userId),
    index("audit_action_idx").on(t.action),
  ],
);

export const settings = mysqlTable("settings", {
  key: varchar({ length: 64 }).primaryKey(),
  value: json().$type<unknown>().notNull(),
  updatedAt: updatedAt(),
});
