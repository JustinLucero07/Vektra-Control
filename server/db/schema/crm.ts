import {
  mysqlTable, int, varchar, text, boolean, datetime, date, mysqlEnum, index, uniqueIndex, primaryKey,
} from "drizzle-orm/mysql-core";
import { CLIENT_STATUS, ID_TYPES, PROJECT_STATUS, PROJECT_TYPES, VAULT_TYPES } from "../../../shared/enums";
import { amount, createdAt, deletedAt, updatedAt } from "./_common";
import { users } from "./auth";

export const clients = mysqlTable(
  "clients",
  {
    id: int().autoincrement().primaryKey(),
    name: varchar({ length: 150 }).notNull(),
    company: varchar({ length: 150 }),
    idType: mysqlEnum(ID_TYPES.values),
    idNumber: varchar({ length: 20 }),
    email: varchar({ length: 190 }),
    phone: varchar({ length: 30 }),
    whatsapp: varchar({ length: 30 }),
    address: varchar({ length: 255 }),
    city: varchar({ length: 80 }),
    country: varchar({ length: 80 }).default("Ecuador"),
    notes: text(),
    status: mysqlEnum(CLIENT_STATUS.values).notNull().default("activo"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("clients_name_idx").on(t.name), index("clients_id_number_idx").on(t.idNumber)],
);

export const projects = mysqlTable(
  "projects",
  {
    id: int().autoincrement().primaryKey(),
    clientId: int().notNull().references(() => clients.id),
    name: varchar({ length: 150 }).notNull(),
    type: mysqlEnum(PROJECT_TYPES.values).notNull().default("web"),
    status: mysqlEnum(PROJECT_STATUS.values).notNull().default("en_desarrollo"),
    url: varchar({ length: 500 }),
    technology: varchar({ length: 120 }),
    domain: varchar({ length: 190 }),
    domainRegistrar: varchar({ length: 120 }),
    hostingProvider: varchar({ length: 120 }),
    domainRenewalDate: date({ mode: "string" }),
    hostingRenewalDate: date({ mode: "string" }),
    sslExpiryDate: date({ mode: "string" }),
    price: amount().notNull().default("0.00"),
    startDate: date({ mode: "string" }),
    deliveredAt: date({ mode: "string" }),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("projects_client_idx").on(t.clientId),
    index("projects_domain_renewal_idx").on(t.domainRenewalDate),
    index("projects_hosting_renewal_idx").on(t.hostingRenewalDate),
  ],
);

export const vaultEntries = mysqlTable(
  "vault_entries",
  {
    id: int().autoincrement().primaryKey(),
    title: varchar({ length: 150 }).notNull(),
    type: mysqlEnum(VAULT_TYPES.values).notNull(),
    clientId: int().references(() => clients.id, { onDelete: "set null" }),
    projectId: int().references(() => projects.id, { onDelete: "set null" }),
    url: varchar({ length: 500 }),
    username: varchar({ length: 190 }),
    /** Contraseña / key cifrada con AES-256-GCM. */
    secretEnc: text().notNull(),
    /** Notas cifradas con AES-256-GCM. */
    notesEnc: text(),
    assistantVisible: boolean().notNull().default(false),
    lastRevealedAt: datetime({ mode: "date" }),
    createdBy: int().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("vault_client_idx").on(t.clientId),
    index("vault_project_idx").on(t.projectId),
    index("vault_title_idx").on(t.title),
  ],
);

export const tags = mysqlTable(
  "tags",
  {
    id: int().autoincrement().primaryKey(),
    name: varchar({ length: 40 }).notNull(),
    color: varchar({ length: 7 }).notNull().default("#2FA6F2"),
  },
  (t) => [uniqueIndex("tags_name_uq").on(t.name)],
);

export const vaultEntryTags = mysqlTable(
  "vault_entry_tags",
  {
    entryId: int().notNull().references(() => vaultEntries.id, { onDelete: "cascade" }),
    tagId: int().notNull().references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.tagId] })],
);
