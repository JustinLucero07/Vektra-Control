import { mysqlTable, int, varchar, text, date, datetime, mysqlEnum, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { REMINDER_STATUS, REMINDER_TYPES } from "../../../shared/enums";
import { createdAt, updatedAt } from "./_common";
import { users } from "./auth";
import { clients, projects } from "./crm";

/** Recordatorios manuales (los automáticos se calculan desde proyectos, licencias, cobros y gastos). */
export const reminders = mysqlTable(
  "reminders",
  {
    id: int().autoincrement().primaryKey(),
    title: varchar({ length: 200 }).notNull(),
    dueDate: date({ mode: "string" }).notNull(),
    type: mysqlEnum(REMINDER_TYPES.values).notNull().default("otro"),
    clientId: int().references(() => clients.id, { onDelete: "set null" }),
    projectId: int().references(() => projects.id, { onDelete: "set null" }),
    notes: text(),
    status: mysqlEnum(REMINDER_STATUS.values).notNull().default("pendiente"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("reminders_due_idx").on(t.status, t.dueDate)],
);

/** Vencimientos automáticos marcados como atendidos (p. ej. "project:12:domain:2027-01-05"). */
export const reminderDismissals = mysqlTable("reminder_dismissals", {
  sourceKey: varchar({ length: 120 }).primaryKey(),
  userId: int().references(() => users.id, { onDelete: "set null" }),
  dismissedAt: datetime({ mode: "date" }).notNull(),
});

/** Registro de avisos enviados por correo: evita enviar dos veces el mismo aviso. */
export const notificationLog = mysqlTable(
  "notification_log",
  {
    id: int().autoincrement().primaryKey(),
    sourceKey: varchar({ length: 120 }).notNull(),
    threshold: varchar({ length: 10 }).notNull(),
    sentAt: datetime({ mode: "date" }).notNull(),
  },
  (t) => [uniqueIndex("notification_source_threshold_uq").on(t.sourceKey, t.threshold)],
);
