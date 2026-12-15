import {
  mysqlTable, int, varchar, text, boolean, char, date, tinyint, mysqlEnum, index, uniqueIndex, type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { APP_STATUS, EXPENSE_FREQ, INVOICE_STATUS, LICENSE_STATUS, PAYMENT_METHODS } from "../../../shared/enums";
import { amount, createdAt, deletedAt, updatedAt } from "./_common";
import { users } from "./auth";
import { clients, projects } from "./crm";

export const recurringCharges = mysqlTable(
  "recurring_charges",
  {
    id: int().autoincrement().primaryKey(),
    clientId: int().notNull().references(() => clients.id),
    projectId: int().references(() => projects.id, { onDelete: "set null" }),
    concept: varchar({ length: 255 }).notNull(),
    amount: amount().notNull(),
    currency: char({ length: 3 }).notNull().default("USD"),
    dayOfMonth: tinyint().notNull().default(1),
    dueDays: tinyint().notNull().default(5),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }),
    isActive: boolean().notNull().default(true),
    lastGeneratedPeriod: char({ length: 7 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("recurring_client_idx").on(t.clientId), index("recurring_project_idx").on(t.projectId)],
);

export const invoices = mysqlTable(
  "invoices",
  {
    id: int().autoincrement().primaryKey(),
    number: varchar({ length: 20 }).notNull(),
    clientId: int().notNull().references(() => clients.id),
    projectId: int().references(() => projects.id, { onDelete: "set null" }),
    concept: varchar({ length: 255 }).notNull(),
    amount: amount().notNull(),
    currency: char({ length: 3 }).notNull().default("USD"),
    issueDate: date({ mode: "string" }).notNull(),
    dueDate: date({ mode: "string" }).notNull(),
    status: mysqlEnum(INVOICE_STATUS.values).notNull().default("pendiente"),
    amountPaid: amount().notNull().default("0.00"),
    recurringChargeId: int().references(() => recurringCharges.id, { onDelete: "set null" }),
    /** Mes facturado ("YYYY-MM") de un cobro recurrente: impide duplicados. */
    period: char({ length: 7 }),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("invoices_number_uq").on(t.number),
    uniqueIndex("invoices_recurring_period_uq").on(t.recurringChargeId, t.period),
    index("invoices_client_idx").on(t.clientId),
    index("invoices_status_due_idx").on(t.status, t.dueDate),
    index("invoices_issue_idx").on(t.issueDate),
  ],
);

export const payments = mysqlTable(
  "payments",
  {
    id: int().autoincrement().primaryKey(),
    invoiceId: int().notNull().references(() => invoices.id, { onDelete: "cascade" }),
    amount: amount().notNull(),
    paidAt: date({ mode: "string" }).notNull(),
    method: mysqlEnum(PAYMENT_METHODS.values).notNull(),
    reference: varchar({ length: 120 }),
    notes: text(),
    createdBy: int().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("payments_invoice_idx").on(t.invoiceId), index("payments_paid_idx").on(t.paidAt)],
);

export const expenseCategories = mysqlTable(
  "expense_categories",
  {
    id: int().autoincrement().primaryKey(),
    name: varchar({ length: 60 }).notNull(),
    color: varchar({ length: 7 }).notNull().default("#2FA6F2"),
  },
  (t) => [uniqueIndex("expense_categories_name_uq").on(t.name)],
);

export const expenses = mysqlTable(
  "expenses",
  {
    id: int().autoincrement().primaryKey(),
    categoryId: int().notNull().references(() => expenseCategories.id),
    description: varchar({ length: 255 }).notNull(),
    vendor: varchar({ length: 120 }),
    amount: amount().notNull(),
    currency: char({ length: 3 }).notNull().default("USD"),
    date: date({ mode: "string" }).notNull(),
    paymentMethod: mysqlEnum(PAYMENT_METHODS.values),
    isRecurring: boolean().notNull().default(false),
    frequency: mysqlEnum(EXPENSE_FREQ.values),
    /** Próxima fecha en que se generará automáticamente (solo plantillas recurrentes). */
    nextDate: date({ mode: "string" }),
    parentId: int().references((): AnyMySqlColumn => expenses.id, { onDelete: "set null" }),
    clientId: int().references(() => clients.id, { onDelete: "set null" }),
    projectId: int().references(() => projects.id, { onDelete: "set null" }),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("expenses_date_idx").on(t.date), index("expenses_category_idx").on(t.categoryId), index("expenses_next_idx").on(t.isRecurring, t.nextDate)],
);

export const apps = mysqlTable(
  "apps",
  {
    id: int().autoincrement().primaryKey(),
    name: varchar({ length: 120 }).notNull(),
    slug: varchar({ length: 140 }).notNull(),
    description: text(),
    version: varchar({ length: 30 }),
    price: amount().notNull().default("0.00"),
    demoUrl: varchar({ length: 500 }),
    repoUrl: varchar({ length: 500 }),
    status: mysqlEnum(APP_STATUS.values).notNull().default("activa"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [uniqueIndex("apps_slug_uq").on(t.slug)],
);

export const licenses = mysqlTable(
  "licenses",
  {
    id: int().autoincrement().primaryKey(),
    appId: int().notNull().references(() => apps.id),
    clientId: int().notNull().references(() => clients.id),
    licenseKey: varchar({ length: 64 }).notNull(),
    soldAt: date({ mode: "string" }).notNull(),
    price: amount().notNull().default("0.00"),
    status: mysqlEnum(LICENSE_STATUS.values).notNull().default("activa"),
    expiresAt: date({ mode: "string" }),
    invoiceId: int().references(() => invoices.id, { onDelete: "set null" }),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("licenses_key_uq").on(t.licenseKey),
    index("licenses_app_idx").on(t.appId),
    index("licenses_client_idx").on(t.clientId),
    index("licenses_expires_idx").on(t.expiresAt),
  ],
);
