/** Validaciones Zod de los módulos de negocio (las usan el servidor y los formularios). */
import { z } from "zod";
import {
  APP_STATUS, CLIENT_STATUS, EXPENSE_FREQ, ID_TYPES, INVOICE_STATUS, LICENSE_STATUS, PAYMENT_METHODS,
  PROJECT_STATUS, PROJECT_TYPES, REMINDER_STATUS, REMINDER_TYPES, VAULT_TYPES,
} from "./enums";
import { emailSchema, passwordSchema, ROLES } from "./auth";

// ── Piezas reutilizables ─────────────────────────────────────────────
const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const reqStr = (max: number, msg = "Obligatorio") => z.string().trim().min(1, msg).max(max, `Máximo ${max} caracteres`);
export const optStr = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max, `Máximo ${max} caracteres`).nullable().optional()).transform((v) => v ?? null);

export const money = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(",", "."))
  .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(v), "Monto no válido (ej. 150.00)");
export const optMoney = z.preprocess(blankToNull, money.nullable().optional()).transform((v) => v ?? null);

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
export const optDate = z.preprocess(blankToNull, dateStr.nullable().optional()).transform((v) => v ?? null);

export const optId = z
  .preprocess(blankToNull, z.coerce.number().int().positive().nullable().optional())
  .transform((v) => v ?? null);
export const reqId = (msg = "Selecciona una opción") =>
  z.preprocess(blankToNull, z.coerce.number({ message: msg }).int().positive(msg));

const optUrl = z
  .preprocess(blankToNull, z.string().trim().max(500).nullable().optional())
  .transform((v) => (v ? (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`) : null));

const optEmail = z.preprocess(blankToNull, emailSchema.nullable().optional()).transform((v) => v ?? null);
const bool = z.union([z.boolean(), z.literal("true"), z.literal("false")]).transform((v) => v === true || v === "true");

// ── Clientes ─────────────────────────────────────────────────────────
export const clientSchema = z.object({
  name: reqStr(150, "El nombre es obligatorio"),
  company: optStr(150),
  idType: z.preprocess(blankToNull, z.enum(ID_TYPES.values).nullable().optional()).transform((v) => v ?? null),
  idNumber: z
    .preprocess(blankToNull, z.string().trim().regex(/^[0-9A-Za-z-]{5,20}$/, "Identificación no válida").nullable().optional())
    .transform((v) => v ?? null),
  email: optEmail,
  phone: optStr(30),
  whatsapp: optStr(30),
  address: optStr(255),
  city: optStr(80),
  country: optStr(80),
  notes: optStr(5000),
  status: z.enum(CLIENT_STATUS.values).default("activo"),
});

// ── Proyectos ────────────────────────────────────────────────────────
export const projectSchema = z.object({
  clientId: reqId("Selecciona un cliente"),
  name: reqStr(150, "El nombre es obligatorio"),
  type: z.enum(PROJECT_TYPES.values),
  status: z.enum(PROJECT_STATUS.values),
  url: optUrl,
  technology: optStr(120),
  domain: optStr(190),
  domainRegistrar: optStr(120),
  hostingProvider: optStr(120),
  domainRenewalDate: optDate,
  hostingRenewalDate: optDate,
  sslExpiryDate: optDate,
  price: optMoney,
  startDate: optDate,
  deliveredAt: optDate,
  notes: optStr(5000),
  // Plan de mantenimiento mensual (genera un cobro recurrente)
  maintenanceFee: optMoney,
  maintenanceDay: z.preprocess(blankToNull, z.coerce.number().int().min(1).max(28).nullable().optional()).transform((v) => v ?? 1),
});

// ── Bóveda ───────────────────────────────────────────────────────────
export const vaultSchema = z.object({
  title: reqStr(150, "Ponle un nombre (ej. hPanel – Cliente X)"),
  type: z.enum(VAULT_TYPES.values),
  clientId: optId,
  projectId: optId,
  url: optUrl,
  username: optStr(190),
  /** En edición: vacío = conservar la contraseña actual. */
  secret: z.string().max(10_000).optional().default(""),
  notes: z.string().max(10_000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
  assistantVisible: bool.optional().default(false),
});

// ── Apps y licencias ─────────────────────────────────────────────────
export const appSchema = z.object({
  name: reqStr(120, "El nombre es obligatorio"),
  description: optStr(5000),
  version: optStr(30),
  price: optMoney,
  demoUrl: optUrl,
  repoUrl: optUrl,
  status: z.enum(APP_STATUS.values).default("activa"),
});
export const licenseSchema = z.object({
  appId: reqId("Selecciona una app"),
  clientId: reqId("Selecciona un cliente"),
  licenseKey: optStr(64),
  soldAt: dateStr,
  price: optMoney,
  status: z.enum(LICENSE_STATUS.values).default("activa"),
  expiresAt: optDate,
  invoiceId: optId,
  notes: optStr(2000),
});

// ── Cobros ───────────────────────────────────────────────────────────
export const invoiceSchema = z
  .object({
    clientId: reqId("Selecciona un cliente"),
    projectId: optId,
    concept: reqStr(255, "Describe el concepto"),
    amount: money.refine((v) => Number(v) > 0, "El monto debe ser mayor a 0"),
    issueDate: dateStr,
    dueDate: dateStr,
    notes: optStr(2000),
  })
  .refine((v) => v.dueDate >= v.issueDate, { path: ["dueDate"], message: "No puede ser anterior a la emisión" });

export const paymentSchema = z.object({
  amount: money.refine((v) => Number(v) > 0, "El monto debe ser mayor a 0"),
  paidAt: dateStr,
  method: z.enum(PAYMENT_METHODS.values),
  reference: optStr(120),
  notes: optStr(1000),
});

export const recurringSchema = z.object({
  clientId: reqId("Selecciona un cliente"),
  projectId: optId,
  concept: reqStr(255, "Describe el concepto"),
  amount: money.refine((v) => Number(v) > 0, "El monto debe ser mayor a 0"),
  dayOfMonth: z.coerce.number().int().min(1, "Entre 1 y 28").max(28, "Entre 1 y 28"),
  dueDays: z.coerce.number().int().min(0).max(60).default(5),
  startDate: dateStr,
  endDate: optDate,
  isActive: bool.default(true),
});

// ── Gastos ───────────────────────────────────────────────────────────
export const expenseSchema = z
  .object({
    categoryId: reqId("Selecciona una categoría"),
    description: reqStr(255, "Describe el gasto"),
    vendor: optStr(120),
    amount: money.refine((v) => Number(v) > 0, "El monto debe ser mayor a 0"),
    date: dateStr,
    paymentMethod: z.preprocess(blankToNull, z.enum(PAYMENT_METHODS.values).nullable().optional()).transform((v) => v ?? null),
    isRecurring: bool.default(false),
    frequency: z.preprocess(blankToNull, z.enum(EXPENSE_FREQ.values).nullable().optional()).transform((v) => v ?? null),
    clientId: optId,
    projectId: optId,
    notes: optStr(2000),
  })
  .refine((v) => !v.isRecurring || v.frequency, { path: ["frequency"], message: "Elige la frecuencia" });

export const categorySchema = z.object({
  name: reqStr(60, "Nombre obligatorio"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2FA6F2"),
});

// ── Recordatorios ────────────────────────────────────────────────────
export const reminderSchema = z.object({
  title: reqStr(200, "Escribe el recordatorio"),
  dueDate: dateStr,
  type: z.enum(REMINDER_TYPES.values).default("otro"),
  clientId: optId,
  projectId: optId,
  notes: optStr(2000),
  status: z.enum(REMINDER_STATUS.values).default("pendiente"),
});

// ── Usuarios y respaldo ──────────────────────────────────────────────
export const newUserSchema = z.object({
  name: reqStr(120, "Nombre obligatorio"),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(ROLES),
});

export const backupSchema = z
  .object({
    passphrase: z.string().min(12, "Mínimo 12 caracteres").max(200),
    confirm: z.string(),
    includeSecrets: bool.default(true),
  })
  .refine((v) => v.passphrase === v.confirm, { path: ["confirm"], message: "No coinciden" });

export { reportQuerySchema } from "./reports";

export type ClientInput = z.input<typeof clientSchema>;

// ── Datos del negocio (encabezado de PDFs y recibos) y meta mensual ──
export const businessSchema = z.object({
  name: reqStr(120, "Nombre obligatorio"),
  legalName: optStr(150),
  ruc: optStr(20),
  email: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), emailSchema.nullable().optional()).transform((v) => v ?? null),
  phone: optStr(30),
  address: optStr(255),
  city: optStr(80),
  website: optStr(190),
  monthlyGoal: optMoney,
  paymentInfo: optStr(1000),
});
export type Business = z.output<typeof businessSchema>;
