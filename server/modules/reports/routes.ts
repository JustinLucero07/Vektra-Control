import { Router, type Response } from "express";
import ExcelJS from "exceljs";
import { REPORT_TYPES, reportQuerySchema, type ReportResult, type ReportType } from "@shared/reports";
import { audit } from "../../lib/audit";
import { badRequest } from "../../lib/http";
import { today } from "../../lib/dates";
import { requireAuth, requireRole } from "../../middleware/auth";
import { parseQuery } from "../../middleware/validate";
import { buildReport } from "./builders";

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireRole("admin"));

function sendCsv(res: Response, report: ReportResult, filename: string) {
  // Separador ";" y BOM UTF-8: Excel en español lo abre directamente con tildes correctas.
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : typeof v === "number" ? v.toFixed(2) : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [report.columns.map((c) => esc(c.header)).join(";")];
  for (const r of report.rows) lines.push(report.columns.map((c) => esc(r[c.key])).join(";"));
  if (report.totals) lines.push(report.columns.map((c, i) => (i === 0 ? "TOTAL" : c.key in report.totals! ? esc(report.totals![c.key]) : "")).join(";"));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
  res.send("﻿" + lines.join("\r\n"));
}

async function sendXlsx(res: Response, report: ReportResult, filename: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Vektra Control";
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  const width = Math.max(report.columns.length, 2);

  ws.mergeCells(1, 1, 1, width);
  ws.getCell(1, 1).value = `VEKTRA SYSTEMS · ${report.title}`;
  ws.getCell(1, 1).font = { bold: true, size: 15, color: { argb: "FF1C68F1" } };
  ws.mergeCells(2, 1, 2, width);
  ws.getCell(2, 1).value = `${report.subtitle} · generado el ${today()}`;
  ws.getCell(2, 1).font = { color: { argb: "FF5B6578" } };

  // Resumen (indicadores)
  let row = 4;
  for (const s of report.summary) {
    ws.getCell(row, 1).value = s.label;
    ws.getCell(row, 1).font = { color: { argb: "FF5B6578" } };
    const cell = ws.getCell(row, 2);
    cell.value = s.format === "percent" ? s.value / 100 : s.value;
    cell.numFmt = s.format === "money" ? '"$"#,##0.00' : s.format === "percent" ? "0.0%" : "0";
    cell.font = { bold: true };
    if (s.change !== undefined && s.change !== null) {
      ws.getCell(row, 3).value = `${s.change >= 0 ? "▲" : "▼"} ${Math.abs(s.change).toFixed(1)}% ${s.changeLabel ?? ""}`;
      ws.getCell(row, 3).font = { color: { argb: s.change >= 0 ? "FF0F9566" : "FFD4334A" } };
    }
    row++;
  }
  row++;

  const headerRow = row;
  const header = ws.getRow(headerRow);
  report.columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1118" } };
  });
  for (const r of report.rows) {
    row++;
    report.columns.forEach((c, i) => {
      const cell = ws.getRow(row).getCell(i + 1);
      const v = r[c.key];
      if (c.type === "date" && v) cell.value = new Date(`${v}T12:00:00Z`);
      else if (c.type === "percent" && v !== null && v !== undefined) cell.value = Number(v) / 100;
      else cell.value = v ?? "";
      if (c.type === "money") cell.numFmt = '"$"#,##0.00';
      if (c.type === "percent") cell.numFmt = "0.0%";
      if (c.type === "date") cell.numFmt = "dd/mm/yyyy";
    });
  }
  if (report.totals) {
    row++;
    const t = ws.getRow(row);
    report.columns.forEach((c, i) => {
      const cell = t.getCell(i + 1);
      if (i === 0) cell.value = "TOTAL";
      else if (c.key in report.totals!) {
        cell.value = c.type === "percent" ? report.totals![c.key]! / 100 : report.totals![c.key]!;
        cell.numFmt = c.type === "money" ? '"$"#,##0.00' : c.type === "percent" ? "0.0%" : "0";
      }
      cell.font = { bold: true };
      cell.border = { top: { style: "thin", color: { argb: "FF1C68F1" } } };
    });
  }
  report.columns.forEach((c, i) => {
    const longest = Math.max(c.header.length, ...report.rows.slice(0, 200).map((r) => String(r[c.key] ?? "").length));
    ws.getColumn(i + 1).width = Math.min(Math.max(longest + 3, c.type === "money" ? 14 : 10), 45);
  });
  ws.getColumn(1).width = Math.max(ws.getColumn(1).width ?? 10, 26);
  ws.views = [{ state: "frozen", ySplit: headerRow }];
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: report.columns.length } };

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

reportsRouter.get("/:type", async (req, res) => {
  const type = String(req.params.type) as ReportType;
  if (!REPORT_TYPES.includes(type)) throw badRequest("Tipo de reporte no válido");
  const q = parseQuery(reportQuerySchema, req);
  if (q.from && q.to && q.from > q.to) throw badRequest("La fecha inicial es posterior a la final");
  const report = await buildReport(type, q);
  if (q.format === "json") return res.json(report);
  await audit(req, { action: "report.export", metadata: { report: type, format: q.format, from: q.from, to: q.to } });
  const filename = `vektra-${type}-${q.from ?? ""}${q.to ? `_${q.to}` : ""}`.replace(/-$/, "");
  if (q.format === "csv") return sendCsv(res, report, filename);
  return sendXlsx(res, report, filename);
});

