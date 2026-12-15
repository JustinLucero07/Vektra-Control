import { z } from "zod";
import { INVOICE_STATUS, PAYMENT_METHODS } from "./enums";

export const REPORT_TYPES = [
  "resultados", "ingresos", "cobros", "gastos", "clientes", "proyectos", "antiguedad", "mrr", "proyeccion",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export type ReportFilter = "range" | "client" | "project" | "status" | "category" | "method";

export const REPORT_META: Record<ReportType, { label: string; description: string; group: string; filters: ReportFilter[] }> = {
  resultados: { label: "Estado de resultados", description: "Ingresos − gastos = utilidad por mes, con comparativo", group: "Dinero", filters: ["range"] },
  ingresos: { label: "Ingresos", description: "Pagos recibidos", group: "Dinero", filters: ["range", "client", "project", "method"] },
  cobros: { label: "Cobros emitidos", description: "Facturas con su estado y saldo", group: "Dinero", filters: ["range", "client", "project", "status"] },
  gastos: { label: "Gastos", description: "Por categoría y proveedor", group: "Dinero", filters: ["range", "category", "client"] },
  clientes: { label: "Ranking de clientes", description: "Quién factura más y quién debe más", group: "Clientes y proyectos", filters: ["range", "client"] },
  proyectos: { label: "Rentabilidad por proyecto", description: "Cobrado − gastos asociados", group: "Clientes y proyectos", filters: ["range", "client"] },
  antiguedad: { label: "Antigüedad de deudas", description: "Saldos por días de atraso, al día de hoy", group: "Clientes y proyectos", filters: ["client"] },
  mrr: { label: "Ingresos recurrentes", description: "Mantenimientos facturados por mes (MRR)", group: "Recurrentes", filters: ["range", "client"] },
  proyeccion: { label: "Proyección 3 meses", description: "Lo que esperas cobrar y pagar", group: "Recurrentes", filters: [] },
};

export const reportQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  clientId: z.coerce.number().int().positive().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(INVOICE_STATUS.values).optional(),
  method: z.enum(PAYMENT_METHODS.values).optional(),
  format: z.enum(["json", "csv", "xlsx"]).default("json"),
});
export type ReportQuery = z.output<typeof reportQuerySchema>;

export type ChartColor = "sky" | "violet" | "success" | "warning" | "danger" | "cyan" | "blue" | "muted";

export interface ReportResult {
  type: ReportType;
  title: string;
  subtitle: string;
  columns: { key: string; header: string; type?: "money" | "date" | "text" | "number" | "percent" }[];
  rows: Record<string, string | number | null>[];
  totals?: Record<string, number>;
  summary: { label: string; value: number; format: "money" | "number" | "percent"; change?: number | null; changeLabel?: string; tone?: "success" | "danger" | "warning" }[];
  chart?: {
    kind: "bar" | "line" | "pie" | "combo";
    xKey: string;
    series: { key: string; label: string; color: ChartColor; as?: "bar" | "line" }[];
    data: Record<string, string | number | null>[];
  };
}
