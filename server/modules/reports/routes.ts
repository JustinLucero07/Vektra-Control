import { Router, type Response } from "express";
import ExcelJS from "exceljs";
import { and, asc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { reportQuerySchema } from "@shared/schemas";
import { INVOICE_STATUS, PAYMENT_METHODS } from "@shared/enums";
import { db } from "../../db/client";
import { clients, expenseCategories, expenses, invoices, payments, projects } from "../../db/schema";
import { audit } from "../../lib/audit";
import { badRequest } from "../../lib/http";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseQuery } from "../../middleware/validate";

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireRole("admin"));

interface Col { key: string; header: string; type?: "money" | "date" | "text"; width?: number }
interface Report { title: string; columns: Col[]; rows: Record<string, string | number | null>[]; totals?: Record<string, number> }

type Q = ReturnType<typeof reportQuerySchema.parse>;

const builders: Record<string, (q: Q) => Promise<Report>> = {
  /** Ingresos reales: abonos recibidos en el rango. */
  async ingresos(q) {
    const where: SQL[] = [gte(payments.paidAt, q.from), lte(payments.paidAt, q.to)];
    if (q.clientId) where.push(eq(invoices.clientId, q.clientId));
    const rows = await db
      .select({ fecha: payments.paidAt, cliente: clients.name, cobro: invoices.number, concepto: invoices.concept, metodo: payments.method, referencia: payments.reference, monto: payments.amount })
      .from(payments)
      .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
      .innerJoin(clients, eq(clients.id, invoices.clientId))
      .where(and(...where))
      .orderBy(asc(payments.paidAt));
    return {
      title: "Ingresos",
      columns: [
        { key: "fecha", header: "Fecha", type: "date", width: 12 }, { key: "cliente", header: "Cliente", width: 28 },
        { key: "cobro", header: "Cobro", width: 14 }, { key: "concepto", header: "Concepto", width: 40 },
        { key: "metodo", header: "Método", width: 14 }, { key: "referencia", header: "Referencia", width: 18 },
        { key: "monto", header: "Monto (USD)", type: "money", width: 14 },
      ],
      rows: rows.map((r) => ({ ...r, metodo: PAYMENT_METHODS.names[r.metodo], monto: Number(r.monto) })),
      totals: { monto: rows.reduce((a, r) => a + Number(r.monto), 0) },
    };
  },
  /** Cobros emitidos en el rango con su estado y saldo. */
  async cobros(q) {
    const where: SQL[] = [gte(invoices.issueDate, q.from), lte(invoices.issueDate, q.to)];
    if (q.clientId) where.push(eq(invoices.clientId, q.clientId));
    const rows = await db
      .select({ numero: invoices.number, emision: invoices.issueDate, vence: invoices.dueDate, cliente: clients.name, proyecto: projects.name, concepto: invoices.concept, estado: invoices.status, monto: invoices.amount, pagado: invoices.amountPaid })
      .from(invoices)
      .innerJoin(clients, eq(clients.id, invoices.clientId))
      .leftJoin(projects, eq(projects.id, invoices.projectId))
      .where(and(...where))
      .orderBy(asc(invoices.issueDate), asc(invoices.number));
    const data = rows.map((r) => ({ ...r, estado: INVOICE_STATUS.names[r.estado], monto: Number(r.monto), pagado: Number(r.pagado), saldo: r.estado === "anulado" ? 0 : Number(r.monto) - Number(r.pagado) }));
    const valid = data.filter((r) => r.estado !== INVOICE_STATUS.names.anulado);
    return {
      title: "Cobros",
      columns: [
        { key: "numero", header: "Número", width: 14 }, { key: "emision", header: "Emisión", type: "date", width: 12 },
        { key: "vence", header: "Vence", type: "date", width: 12 }, { key: "cliente", header: "Cliente", width: 26 },
        { key: "proyecto", header: "Proyecto", width: 22 }, { key: "concepto", header: "Concepto", width: 36 },
        { key: "estado", header: "Estado", width: 12 }, { key: "monto", header: "Monto", type: "money", width: 12 },
        { key: "pagado", header: "Pagado", type: "money", width: 12 }, { key: "saldo", header: "Saldo", type: "money", width: 12 },
      ],
      rows: data,
      totals: { monto: valid.reduce((a, r) => a + r.monto, 0), pagado: valid.reduce((a, r) => a + r.pagado, 0), saldo: valid.reduce((a, r) => a + r.saldo, 0) },
    };
  },
  async gastos(q) {
    const where: SQL[] = [gte(expenses.date, q.from), lte(expenses.date, q.to)];
    if (q.clientId) where.push(eq(expenses.clientId, q.clientId));
    const rows = await db
      .select({ fecha: expenses.date, categoria: expenseCategories.name, descripcion: expenses.description, proveedor: expenses.vendor, metodo: expenses.paymentMethod, cliente: clients.name, monto: expenses.amount })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
      .leftJoin(clients, eq(clients.id, expenses.clientId))
      .where(and(...where))
      .orderBy(asc(expenses.date));
    return {
      title: "Gastos",
      columns: [
        { key: "fecha", header: "Fecha", type: "date", width: 12 }, { key: "categoria", header: "Categoría", width: 16 },
        { key: "descripcion", header: "Descripción", width: 38 }, { key: "proveedor", header: "Proveedor", width: 18 },
        { key: "metodo", header: "Método", width: 14 }, { key: "cliente", header: "Cliente", width: 22 },
        { key: "monto", header: "Monto (USD)", type: "money", width: 14 },
      ],
      rows: rows.map((r) => ({ ...r, metodo: r.metodo ? PAYMENT_METHODS.names[r.metodo] : null, monto: Number(r.monto) })),
      totals: { monto: rows.reduce((a, r) => a + Number(r.monto), 0) },
    };
  },
  /** Resumen por cliente: facturado, cobrado y saldo en el rango. */
  async clientes(q) {
    const where: SQL[] = [sql`c.deleted_at IS NULL`];
    if (q.clientId) where.push(sql`c.id = ${q.clientId}`);
    const rows = await db.execute(sql`
      SELECT c.name AS cliente, c.company AS empresa, c.id_number AS identificacion,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id AND p.deleted_at IS NULL) AS proyectos,
        (SELECT COALESCE(SUM(i.amount),0) FROM invoices i WHERE i.client_id = c.id AND i.status <> 'anulado' AND i.issue_date BETWEEN ${q.from} AND ${q.to}) AS facturado,
        (SELECT COALESCE(SUM(pa.amount),0) FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE i.client_id = c.id AND pa.paid_at BETWEEN ${q.from} AND ${q.to}) AS cobrado,
        (SELECT COALESCE(SUM(i.amount - i.amount_paid),0) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('pendiente','parcial','vencido')) AS saldo
      FROM clients c WHERE ${and(...where)} ORDER BY facturado DESC, c.name`);
    const data = (rows[0] as unknown as Record<string, string | number>[]).map((r) => ({
      ...r, proyectos: Number(r.proyectos), facturado: Number(r.facturado), cobrado: Number(r.cobrado), saldo: Number(r.saldo),
    })) as Report["rows"];
    return {
      title: "Resumen por cliente",
      columns: [
        { key: "cliente", header: "Cliente", width: 28 }, { key: "empresa", header: "Empresa", width: 24 },
        { key: "identificacion", header: "RUC / Cédula", width: 16 }, { key: "proyectos", header: "Proyectos", width: 10 },
        { key: "facturado", header: "Facturado", type: "money", width: 14 }, { key: "cobrado", header: "Cobrado", type: "money", width: 14 },
        { key: "saldo", header: "Saldo actual", type: "money", width: 14 },
      ],
      rows: data,
      totals: {
        facturado: data.reduce((a, r) => a + Number(r.facturado), 0),
        cobrado: data.reduce((a, r) => a + Number(r.cobrado), 0),
        saldo: data.reduce((a, r) => a + Number(r.saldo), 0),
      },
    };
  },
};

function sendCsv(res: Response, report: Report, filename: string) {
  // Separador ";" y BOM UTF-8: Excel en español lo abre directamente con tildes correctas.
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : typeof v === "number" ? v.toFixed(2) : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [report.columns.map((c) => esc(c.header)).join(";")];
  for (const r of report.rows) lines.push(report.columns.map((c) => (c.type === "money" ? esc(Number(r[c.key] ?? 0)) : esc(r[c.key]))).join(";"));
  if (report.totals) lines.push(report.columns.map((c, i) => (i === 0 ? "TOTAL" : c.key in report.totals! ? esc(report.totals![c.key]) : "")).join(";"));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
  res.send("﻿" + lines.join("\r\n"));
}

async function sendXlsx(res: Response, report: Report, filename: string, q: Q) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Vektra Control";
  const ws = wb.addWorksheet(report.title, { views: [{ state: "frozen", ySplit: 3 }] });
  ws.mergeCells(1, 1, 1, report.columns.length);
  ws.getCell(1, 1).value = `${report.title} · ${q.from} a ${q.to}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF1C68F1" } };
  ws.addRow([]);
  const header = ws.addRow(report.columns.map((c) => c.header));
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1118" } };
    cell.alignment = { vertical: "middle" };
  });
  report.columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width ?? 16;
    if (c.type === "money") ws.getColumn(i + 1).numFmt = '"$"#,##0.00';
  });
  for (const r of report.rows) {
    ws.addRow(report.columns.map((c) => (c.type === "date" && r[c.key] ? new Date(`${r[c.key]}T12:00:00Z`) : r[c.key] ?? "")));
  }
  report.columns.forEach((c, i) => {
    if (c.type === "date") ws.getColumn(i + 1).numFmt = "dd/mm/yyyy";
  });
  if (report.totals) {
    const total = ws.addRow(report.columns.map((c, i) => (i === 0 ? "TOTAL" : report.totals![c.key] ?? "")));
    total.font = { bold: true };
  }
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: report.columns.length } };
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

reportsRouter.get("/:type", async (req, res) => {
  const type = String(req.params.type);
  const build = builders[type];
  if (!build) throw badRequest("Tipo de reporte no válido");
  const q = parseQuery(reportQuerySchema, req);
  if (q.from > q.to) throw badRequest("La fecha inicial es posterior a la final");
  const report = await build(q);
  if (q.format === "json") return res.json(report);
  await audit(req, { action: "report.export", metadata: { report: type, format: q.format, from: q.from, to: q.to } });
  const filename = `vektra-${type}-${q.from}_${q.to}`;
  if (q.format === "csv") return sendCsv(res, report, filename);
  return sendXlsx(res, report, filename, q);
});
