import { INVOICE_STATUS, PAYMENT_METHODS, PROJECT_STATUS } from "@shared/enums";
import { REPORT_META, type ReportQuery, type ReportResult, type ReportType } from "@shared/reports";
import { pool } from "../../db/client";
import { addDays, addMonths, today } from "../../lib/dates";

// Filas de SQL: tipado flexible (los valores se normalizan con n() antes de usarse).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;
type Range = { from: string; to: string };

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLabel = (ym: string) => `${MESES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const n = (v: unknown) => Number(v ?? 0);
const round2 = (v: number) => Math.round(v * 100) / 100;
const change = (cur: number, prev: number) => (prev === 0 ? (cur === 0 ? 0 : null) : round2(((cur - prev) / Math.abs(prev)) * 100));
const fmtD = (ymd: string) => new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

async function q(sql: string, params: unknown[] = []) {
  const [rows] = await pool.query(sql, params);
  return rows as Row[];
}

function monthsBetween({ from, to }: Range, max = 36) {
  const out: string[] = [];
  let m = from.slice(0, 7);
  while (m <= to.slice(0, 7) && out.length < max) {
    out.push(m);
    m = addMonths(`${m}-01`, 1).slice(0, 7);
  }
  return out;
}

/** Período anterior de la misma duración y mismo período del año pasado. */
function comparisons({ from, to }: Range) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return {
    prev: { from: addDays(from, -days), to: addDays(from, -1) },
    lastYear: { from: addMonths(from, -12), to: addMonths(to, -12) },
  };
}

const sumPayments = async (r: Range, clientId?: number) =>
  n((await q(`SELECT COALESCE(SUM(pa.amount),0) v FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE pa.paid_at BETWEEN ? AND ?${clientId ? " AND i.client_id = ?" : ""}`, [r.from, r.to, ...(clientId ? [clientId] : [])]))[0]?.v);
const sumExpenses = async (r: Range) => n((await q(`SELECT COALESCE(SUM(amount),0) v FROM expenses WHERE date BETWEEN ? AND ?`, [r.from, r.to]))[0]?.v);

function rangeOf(query: ReportQuery): Range {
  const t = today();
  return { from: query.from ?? `${t.slice(0, 4)}-01-01`, to: query.to ?? t };
}
const subtitleOf = (r: Range) => `${fmtD(r.from)} – ${fmtD(r.to)}`;

type Builder = (query: ReportQuery, r: Range) => Promise<Omit<ReportResult, "type" | "title">>;

const builders: Record<ReportType, Builder> = {
  async resultados(_query, r) {
    const months = monthsBetween(r);
    const inc = await q(`SELECT DATE_FORMAT(paid_at,'%Y-%m') m, SUM(amount) v FROM payments WHERE paid_at BETWEEN ? AND ? GROUP BY m`, [r.from, r.to]);
    const exp = await q(`SELECT DATE_FORMAT(date,'%Y-%m') m, SUM(amount) v FROM expenses WHERE date BETWEEN ? AND ? GROUP BY m`, [r.from, r.to]);
    const rows = months.map((m) => {
      const ingresos = n(inc.find((x) => x.m === m)?.v);
      const gastos = n(exp.find((x) => x.m === m)?.v);
      const utilidad = round2(ingresos - gastos);
      return { mes: monthLabel(m), m, ingresos, gastos, utilidad, margen: ingresos ? round2((utilidad / ingresos) * 100) : null };
    });
    const ti = rows.reduce((a, x) => a + x.ingresos, 0);
    const tg = rows.reduce((a, x) => a + x.gastos, 0);
    const { prev, lastYear } = comparisons(r);
    const [pi, pg, li, lg] = await Promise.all([sumPayments(prev), sumExpenses(prev), sumPayments(lastYear), sumExpenses(lastYear)]);
    const tu = ti - tg;
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "mes", header: "Mes" }, { key: "ingresos", header: "Ingresos", type: "money" }, { key: "gastos", header: "Gastos", type: "money" },
        { key: "utilidad", header: "Utilidad", type: "money" }, { key: "margen", header: "Margen", type: "percent" },
      ],
      rows,
      totals: { ingresos: ti, gastos: tg, utilidad: tu, margen: ti ? round2((tu / ti) * 100) : 0 },
      summary: [
        { label: "Ingresos", value: ti, format: "money", change: change(ti, pi), changeLabel: "vs. período anterior" },
        { label: "Gastos", value: tg, format: "money", change: change(tg, pg), changeLabel: "vs. período anterior" },
        { label: "Utilidad", value: tu, format: "money", change: change(tu, pi - pg), changeLabel: "vs. período anterior", tone: tu >= 0 ? "success" : "danger" },
        { label: "Utilidad vs. año anterior", value: tu, format: "money", change: change(tu, li - lg), changeLabel: `antes: $${(li - lg).toFixed(2)}` },
        { label: "Margen", value: ti ? round2((tu / ti) * 100) : 0, format: "percent" },
      ],
      chart: {
        kind: "combo", xKey: "mes",
        series: [
          { key: "ingresos", label: "Ingresos", color: "sky", as: "bar" },
          { key: "gastos", label: "Gastos", color: "violet", as: "bar" },
          { key: "utilidad", label: "Utilidad", color: "success", as: "line" },
        ],
        data: rows,
      },
    };
  },

  async ingresos(query, r) {
    const where = ["pa.paid_at BETWEEN ? AND ?"];
    const params: unknown[] = [r.from, r.to];
    if (query.clientId) { where.push("i.client_id = ?"); params.push(query.clientId); }
    if (query.projectId) { where.push("i.project_id = ?"); params.push(query.projectId); }
    if (query.method) { where.push("pa.method = ?"); params.push(query.method); }
    const rows = await q(
      `SELECT pa.paid_at fecha, c.name cliente, p.name proyecto, i.number cobro, i.concept concepto, pa.method metodo, pa.reference referencia, pa.amount monto
       FROM payments pa JOIN invoices i ON i.id = pa.invoice_id JOIN clients c ON c.id = i.client_id LEFT JOIN projects p ON p.id = i.project_id
       WHERE ${where.join(" AND ")} ORDER BY pa.paid_at, pa.id`, params);
    const data = rows.map((x) => ({ ...x, monto: n(x.monto), metodo: PAYMENT_METHODS.names[x.metodo as keyof typeof PAYMENT_METHODS.names] ?? x.metodo }));
    const total = data.reduce((a, x) => a + x.monto, 0);
    const prev = await sumPayments(comparisons(r).prev, query.clientId);
    const byMonth = monthsBetween(r).map((m) => ({ mes: monthLabel(m), monto: round2(data.filter((x) => String(x.fecha).startsWith(m)).reduce((a, x) => a + x.monto, 0)) }));
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "fecha", header: "Fecha", type: "date" }, { key: "cliente", header: "Cliente" }, { key: "proyecto", header: "Proyecto" },
        { key: "cobro", header: "Cobro" }, { key: "concepto", header: "Concepto" }, { key: "metodo", header: "Método" },
        { key: "referencia", header: "Referencia" }, { key: "monto", header: "Monto", type: "money" },
      ],
      rows: data,
      totals: { monto: total },
      summary: [
        { label: "Total recibido", value: total, format: "money", change: query.projectId || query.method ? undefined : change(total, prev), changeLabel: "vs. período anterior", tone: "success" },
        { label: "Pagos", value: data.length, format: "number" },
        { label: "Pago promedio", value: data.length ? round2(total / data.length) : 0, format: "money" },
      ],
      chart: { kind: "bar", xKey: "mes", series: [{ key: "monto", label: "Ingresos", color: "sky" }], data: byMonth },
    };
  },

  async cobros(query, r) {
    const where = ["i.issue_date BETWEEN ? AND ?"];
    const params: unknown[] = [r.from, r.to];
    if (query.clientId) { where.push("i.client_id = ?"); params.push(query.clientId); }
    if (query.projectId) { where.push("i.project_id = ?"); params.push(query.projectId); }
    if (query.status) { where.push("i.status = ?"); params.push(query.status); }
    const rows = await q(
      `SELECT i.number numero, i.issue_date emision, i.due_date vence, c.name cliente, p.name proyecto, i.concept concepto, i.status estado, i.amount monto, i.amount_paid pagado
       FROM invoices i JOIN clients c ON c.id = i.client_id LEFT JOIN projects p ON p.id = i.project_id
       WHERE ${where.join(" AND ")} ORDER BY i.issue_date, i.number`, params);
    const data = rows.map((x) => ({
      ...x, estadoKey: x.estado, estado: INVOICE_STATUS.names[x.estado as keyof typeof INVOICE_STATUS.names],
      monto: n(x.monto), pagado: n(x.pagado), saldo: x.estado === "anulado" ? 0 : round2(n(x.monto) - n(x.pagado)),
    }));
    const valid = data.filter((x) => x.estadoKey !== "anulado");
    const emitido = valid.reduce((a, x) => a + x.monto, 0);
    const cobrado = valid.reduce((a, x) => a + x.pagado, 0);
    const byStatus = INVOICE_STATUS.values.map((s) => ({ name: INVOICE_STATUS.names[s], value: round2(data.filter((x) => x.estadoKey === s).reduce((a, x) => a + x.monto, 0)), key: s })).filter((x) => x.value > 0);
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "numero", header: "Número" }, { key: "emision", header: "Emisión", type: "date" }, { key: "vence", header: "Vence", type: "date" },
        { key: "cliente", header: "Cliente" }, { key: "proyecto", header: "Proyecto" }, { key: "concepto", header: "Concepto" }, { key: "estado", header: "Estado" },
        { key: "monto", header: "Monto", type: "money" }, { key: "pagado", header: "Pagado", type: "money" }, { key: "saldo", header: "Saldo", type: "money" },
      ],
      rows: data.map(({ estadoKey: _k, ...x }) => x),
      totals: { monto: emitido, pagado: cobrado, saldo: valid.reduce((a, x) => a + x.saldo, 0) },
      summary: [
        { label: "Emitido", value: emitido, format: "money" },
        { label: "Cobrado", value: cobrado, format: "money", tone: "success" },
        { label: "Saldo pendiente", value: round2(emitido - cobrado), format: "money", tone: emitido - cobrado > 0 ? "warning" : undefined },
        { label: "% cobrado", value: emitido ? round2((cobrado / emitido) * 100) : 0, format: "percent" },
      ],
      chart: { kind: "pie", xKey: "name", series: [{ key: "value", label: "Monto", color: "sky" }], data: byStatus },
    };
  },

  async gastos(query, r) {
    const where = ["e.date BETWEEN ? AND ?"];
    const params: unknown[] = [r.from, r.to];
    if (query.categoryId) { where.push("e.category_id = ?"); params.push(query.categoryId); }
    if (query.clientId) { where.push("e.client_id = ?"); params.push(query.clientId); }
    const rows = await q(
      `SELECT e.date fecha, ec.name categoria, ec.color color, e.description descripcion, e.vendor proveedor, e.payment_method metodo, c.name cliente, e.amount monto
       FROM expenses e JOIN expense_categories ec ON ec.id = e.category_id LEFT JOIN clients c ON c.id = e.client_id
       WHERE ${where.join(" AND ")} ORDER BY e.date, e.id`, params);
    const data = rows.map((x) => ({ ...x, monto: n(x.monto), metodo: x.metodo ? PAYMENT_METHODS.names[x.metodo as keyof typeof PAYMENT_METHODS.names] : null }));
    const total = data.reduce((a, x) => a + x.monto, 0);
    const cats = new Map<string, { name: string; value: number; color: string }>();
    for (const x of data) {
      const c = cats.get(String(x.categoria)) ?? { name: String(x.categoria), value: 0, color: String(x.color) };
      c.value = round2(c.value + x.monto);
      cats.set(c.name, c);
    }
    const months = monthsBetween(r).length || 1;
    const prev = await sumExpenses(comparisons(r).prev);
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "fecha", header: "Fecha", type: "date" }, { key: "categoria", header: "Categoría" }, { key: "descripcion", header: "Descripción" },
        { key: "proveedor", header: "Proveedor" }, { key: "metodo", header: "Método" }, { key: "cliente", header: "Cliente" }, { key: "monto", header: "Monto", type: "money" },
      ],
      rows: data.map(({ color: _c, ...x }) => x),
      totals: { monto: total },
      summary: [
        { label: "Total gastado", value: total, format: "money", change: query.categoryId || query.clientId ? undefined : change(total, prev), changeLabel: "vs. período anterior" },
        { label: "Promedio mensual", value: round2(total / months), format: "money" },
        { label: "Gastos", value: data.length, format: "number" },
      ],
      chart: { kind: "pie", xKey: "name", series: [{ key: "value", label: "Monto", color: "violet" }], data: [...cats.values()].sort((a, b) => b.value - a.value) },
    };
  },

  async clientes(query, r) {
    const rows = await q(
      `SELECT c.name cliente, c.company empresa, c.id_number identificacion,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id AND p.deleted_at IS NULL) proyectos,
        (SELECT COALESCE(SUM(i.amount),0) FROM invoices i WHERE i.client_id = c.id AND i.status <> 'anulado' AND i.issue_date BETWEEN ? AND ?) facturado,
        (SELECT COALESCE(SUM(pa.amount),0) FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE i.client_id = c.id AND pa.paid_at BETWEEN ? AND ?) cobrado,
        (SELECT COALESCE(SUM(i.amount - i.amount_paid),0) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('pendiente','parcial','vencido')) saldo,
        (SELECT COALESCE(SUM(rc.amount),0) FROM recurring_charges rc WHERE rc.client_id = c.id AND rc.is_active = 1) mensual
       FROM clients c WHERE c.deleted_at IS NULL${query.clientId ? " AND c.id = ?" : ""} ORDER BY cobrado DESC, facturado DESC, c.name`,
      [r.from, r.to, r.from, r.to, ...(query.clientId ? [query.clientId] : [])]);
    const data = rows.map((x) => ({ ...x, proyectos: n(x.proyectos), facturado: n(x.facturado), cobrado: n(x.cobrado), saldo: n(x.saldo), mensual: n(x.mensual) }));
    const tc = data.reduce((a, x) => a + x.cobrado, 0);
    const withShare = data.map((x) => ({ ...x, participacion: tc ? round2((x.cobrado / tc) * 100) : 0 }));
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "cliente", header: "Cliente" }, { key: "empresa", header: "Empresa" }, { key: "identificacion", header: "RUC / Cédula" },
        { key: "proyectos", header: "Proyectos", type: "number" }, { key: "facturado", header: "Facturado", type: "money" }, { key: "cobrado", header: "Cobrado", type: "money" },
        { key: "participacion", header: "% de ingresos", type: "percent" }, { key: "mensual", header: "Recurrente/mes", type: "money" }, { key: "saldo", header: "Saldo actual", type: "money" },
      ],
      rows: withShare,
      totals: {
        proyectos: data.reduce((a, x) => a + x.proyectos, 0), facturado: data.reduce((a, x) => a + x.facturado, 0), cobrado: tc,
        mensual: data.reduce((a, x) => a + x.mensual, 0), saldo: data.reduce((a, x) => a + x.saldo, 0),
      },
      summary: [
        { label: "Cobrado en el período", value: tc, format: "money", tone: "success" },
        { label: "Clientes que pagaron", value: data.filter((x) => x.cobrado > 0).length, format: "number" },
        { label: "Concentración top 3", value: tc ? round2((withShare.slice(0, 3).reduce((a, x) => a + x.cobrado, 0) / tc) * 100) : 0, format: "percent" },
        { label: "Saldo por cobrar", value: data.reduce((a, x) => a + x.saldo, 0), format: "money", tone: "warning" },
      ],
      chart: {
        kind: "bar", xKey: "cliente",
        series: [{ key: "cobrado", label: "Cobrado", color: "sky" }, { key: "saldo", label: "Saldo", color: "warning" }],
        data: withShare.filter((x) => x.cobrado > 0 || x.saldo > 0).slice(0, 10).map((x) => ({ cliente: x.cliente, cobrado: x.cobrado, saldo: x.saldo })),
      },
    };
  },

  async proyectos(query, r) {
    const rows = await q(
      `SELECT p.name proyecto, c.name cliente, p.status estado, p.price precio,
        (SELECT COALESCE(SUM(i.amount),0) FROM invoices i WHERE i.project_id = p.id AND i.status <> 'anulado' AND i.issue_date BETWEEN ? AND ?) facturado,
        (SELECT COALESCE(SUM(pa.amount),0) FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE i.project_id = p.id AND pa.paid_at BETWEEN ? AND ?) cobrado,
        (SELECT COALESCE(SUM(e.amount),0) FROM expenses e WHERE e.project_id = p.id AND e.date BETWEEN ? AND ?) gastos,
        (SELECT COALESCE(SUM(rc.amount),0) FROM recurring_charges rc WHERE rc.project_id = p.id AND rc.is_active = 1) mensual
       FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.deleted_at IS NULL${query.clientId ? " AND p.client_id = ?" : ""}`,
      [r.from, r.to, r.from, r.to, r.from, r.to, ...(query.clientId ? [query.clientId] : [])]);
    const data = rows
      .map((x) => {
        const cobrado = n(x.cobrado);
        const gastos = n(x.gastos);
        const utilidad = round2(cobrado - gastos);
        return {
          ...x, estado: PROJECT_STATUS.names[x.estado as keyof typeof PROJECT_STATUS.names], precio: n(x.precio), facturado: n(x.facturado),
          cobrado, gastos, mensual: n(x.mensual), utilidad, margen: cobrado ? round2((utilidad / cobrado) * 100) : null,
        };
      })
      .sort((a, b) => b.utilidad - a.utilidad);
    const tc = data.reduce((a, x) => a + x.cobrado, 0);
    const tg = data.reduce((a, x) => a + x.gastos, 0);
    return {
      subtitle: subtitleOf(r),
      columns: [
        { key: "proyecto", header: "Proyecto" }, { key: "cliente", header: "Cliente" }, { key: "estado", header: "Estado" },
        { key: "precio", header: "Precio", type: "money" }, { key: "mensual", header: "Mant./mes", type: "money" }, { key: "facturado", header: "Facturado", type: "money" },
        { key: "cobrado", header: "Cobrado", type: "money" }, { key: "gastos", header: "Gastos", type: "money" }, { key: "utilidad", header: "Utilidad", type: "money" },
        { key: "margen", header: "Margen", type: "percent" },
      ],
      rows: data,
      totals: { precio: data.reduce((a, x) => a + x.precio, 0), mensual: data.reduce((a, x) => a + x.mensual, 0), facturado: data.reduce((a, x) => a + x.facturado, 0), cobrado: tc, gastos: tg, utilidad: tc - tg },
      summary: [
        { label: "Cobrado en proyectos", value: tc, format: "money", tone: "success" },
        { label: "Gastos asociados", value: tg, format: "money" },
        { label: "Utilidad", value: round2(tc - tg), format: "money", tone: tc - tg >= 0 ? "success" : "danger" },
        { label: "Margen promedio", value: tc ? round2(((tc - tg) / tc) * 100) : 0, format: "percent" },
      ],
      chart: {
        kind: "bar", xKey: "proyecto",
        series: [{ key: "cobrado", label: "Cobrado", color: "sky" }, { key: "gastos", label: "Gastos", color: "violet" }],
        data: data.filter((x) => x.cobrado > 0 || x.gastos > 0).slice(0, 10).map((x) => ({ proyecto: x.proyecto, cobrado: x.cobrado, gastos: x.gastos })),
      },
    };
  },

  async antiguedad(query) {
    const t = today();
    const rows = await q(
      `SELECT c.name cliente, i.due_date vence, (i.amount - i.amount_paid) saldo FROM invoices i JOIN clients c ON c.id = i.client_id
       WHERE i.status IN ('pendiente','parcial','vencido')${query.clientId ? " AND i.client_id = ?" : ""}`, query.clientId ? [query.clientId] : []);
    const buckets = ["al_dia", "d1_30", "d31_60", "d61_90", "d90"] as const;
    const labels = { al_dia: "Al día", d1_30: "1–30 días", d31_60: "31–60 días", d61_90: "61–90 días", d90: "Más de 90" };
    const bucketOf = (due: string) => {
      const d = Math.round((Date.parse(t) - Date.parse(due)) / 86_400_000);
      return d <= 0 ? "al_dia" : d <= 30 ? "d1_30" : d <= 60 ? "d31_60" : d <= 90 ? "d61_90" : "d90";
    };
    const per = new Map<string, Record<string, number | string>>();
    for (const x of rows) {
      const c = per.get(String(x.cliente)) ?? { cliente: String(x.cliente), al_dia: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0, total: 0 };
      const b = bucketOf(String(x.vence));
      c[b] = round2(n(c[b]) + n(x.saldo));
      c.total = round2(n(c.total) + n(x.saldo));
      per.set(String(x.cliente), c);
    }
    const data = [...per.values()].sort((a, b) => n(b.total) - n(a.total));
    const totals = Object.fromEntries([...buckets, "total"].map((k) => [k, round2(data.reduce((a, x) => a + n(x[k]), 0))]));
    const overdue = totals.total! - totals.al_dia!;
    return {
      subtitle: `Al ${fmtD(t)}`,
      columns: [{ key: "cliente", header: "Cliente" }, ...buckets.map((b) => ({ key: b, header: labels[b], type: "money" as const })), { key: "total", header: "Total", type: "money" }],
      rows: data,
      totals,
      summary: [
        { label: "Total por cobrar", value: totals.total!, format: "money" },
        { label: "Vencido", value: round2(overdue), format: "money", tone: overdue > 0 ? "danger" : undefined },
        { label: "Más de 90 días", value: totals.d90!, format: "money", tone: totals.d90! > 0 ? "danger" : undefined },
        { label: "% vencido", value: totals.total ? round2((overdue / totals.total) * 100) : 0, format: "percent" },
      ],
      chart: {
        kind: "bar", xKey: "tramo",
        series: [{ key: "monto", label: "Saldo", color: "warning" }],
        data: buckets.map((b) => ({ tramo: labels[b], monto: totals[b]! })),
      },
    };
  },

  async mrr(query, r) {
    const months = monthsBetween(r);
    const rows = await q(
      `SELECT DATE_FORMAT(i.issue_date,'%Y-%m') m, SUM(i.amount) facturado, SUM(i.amount_paid) cobrado, COUNT(DISTINCT i.client_id) clientes
       FROM invoices i WHERE i.recurring_charge_id IS NOT NULL AND i.status <> 'anulado' AND i.issue_date BETWEEN ? AND ?${query.clientId ? " AND i.client_id = ?" : ""}
       GROUP BY m`, [r.from, r.to, ...(query.clientId ? [query.clientId] : [])]);
    const data = months.map((m) => {
      const x = rows.find((y) => y.m === m);
      return { mes: monthLabel(m), facturado: n(x?.facturado), cobrado: n(x?.cobrado), clientes: n(x?.clientes) };
    });
    const active = await q(`SELECT COALESCE(SUM(amount),0) v, COUNT(*) c FROM recurring_charges WHERE is_active = 1${query.clientId ? " AND client_id = ?" : ""}`, query.clientId ? [query.clientId] : []);
    const mrr = n(active[0]?.v);
    const first = data.find((x) => x.facturado > 0)?.facturado ?? 0;
    const last = data[data.length - 1]?.facturado ?? 0;
    return {
      subtitle: subtitleOf(r),
      columns: [{ key: "mes", header: "Mes" }, { key: "clientes", header: "Clientes", type: "number" }, { key: "facturado", header: "Facturado", type: "money" }, { key: "cobrado", header: "Cobrado", type: "money" }],
      rows: data,
      totals: { facturado: data.reduce((a, x) => a + x.facturado, 0), cobrado: data.reduce((a, x) => a + x.cobrado, 0) },
      summary: [
        { label: "MRR actual", value: mrr, format: "money", tone: "success" },
        { label: "ARR (anualizado)", value: round2(mrr * 12), format: "money" },
        { label: "Planes activos", value: n(active[0]?.c), format: "number" },
        { label: "Crecimiento en el período", value: last, format: "money", change: change(last, first), changeLabel: "primer mes vs. último" },
      ],
      chart: { kind: "line", xKey: "mes", series: [{ key: "facturado", label: "Facturado", color: "sky" }, { key: "cobrado", label: "Cobrado", color: "success" }], data },
    };
  },

  async proyeccion() {
    const t = today();
    const start = `${t.slice(0, 7)}-01`;
    const months = [0, 1, 2].map((i) => addMonths(start, i).slice(0, 7));
    const charges = await q(`SELECT amount, start_date, end_date FROM recurring_charges WHERE is_active = 1`);
    const open = await q(`SELECT due_date, (amount - amount_paid) saldo FROM invoices WHERE status IN ('pendiente','parcial','vencido')`);
    const templates = await q(`SELECT amount, frequency, next_date FROM expenses WHERE is_recurring = 1 AND next_date IS NOT NULL`);
    const data = months.map((m, idx) => {
      const mStart = `${m}-01`;
      const mEnd = addDays(addMonths(mStart, 1), -1);
      // En el mes actual, los cobros recurrentes ya emitidos están en "por cobrar".
      const recurrentes = idx === 0 ? 0 : charges.filter((c) => String(c.start_date) <= mEnd && (!c.end_date || String(c.end_date) >= mStart)).reduce((a, c) => a + n(c.amount), 0);
      const porCobrar = open.filter((x) => (idx === 0 ? String(x.due_date) <= mEnd : String(x.due_date).startsWith(m))).reduce((a, x) => a + n(x.saldo), 0);
      let gastos = 0;
      for (const e of templates) {
        let d = String(e.next_date);
        while (d <= mEnd) {
          if (d >= mStart) gastos += n(e.amount);
          d = addMonths(d, e.frequency === "anual" ? 12 : 1);
        }
      }
      const ingresos = round2(recurrentes + porCobrar);
      return { mes: monthLabel(m), recurrentes: round2(recurrentes), por_cobrar: round2(porCobrar), ingresos, gastos: round2(gastos), neto: round2(ingresos - gastos) };
    });
    const ti = data.reduce((a, x) => a + x.ingresos, 0);
    const tg = data.reduce((a, x) => a + x.gastos, 0);
    return {
      subtitle: `${monthLabel(months[0]!)} – ${monthLabel(months[2]!)}`,
      columns: [
        { key: "mes", header: "Mes" }, { key: "por_cobrar", header: "Cobros por vencer", type: "money" }, { key: "recurrentes", header: "Recurrentes nuevos", type: "money" },
        { key: "ingresos", header: "Ingresos esperados", type: "money" }, { key: "gastos", header: "Gastos recurrentes", type: "money" }, { key: "neto", header: "Neto", type: "money" },
      ],
      rows: data,
      totals: { por_cobrar: data.reduce((a, x) => a + x.por_cobrar, 0), recurrentes: data.reduce((a, x) => a + x.recurrentes, 0), ingresos: ti, gastos: tg, neto: ti - tg },
      summary: [
        { label: "Ingresos esperados (3 meses)", value: round2(ti), format: "money", tone: "success" },
        { label: "Gastos recurrentes", value: round2(tg), format: "money" },
        { label: "Neto esperado", value: round2(ti - tg), format: "money", tone: ti - tg >= 0 ? "success" : "danger" },
      ],
      chart: {
        kind: "combo", xKey: "mes",
        series: [{ key: "ingresos", label: "Ingresos esperados", color: "sky", as: "bar" }, { key: "gastos", label: "Gastos", color: "violet", as: "bar" }, { key: "neto", label: "Neto", color: "success", as: "line" }],
        data,
      },
    };
  },
};

export async function buildReport(type: ReportType, query: ReportQuery): Promise<ReportResult> {
  const r = rangeOf(query);
  const res = await builders[type](query, r);
  return { type, title: REPORT_META[type].label, ...res };
}
