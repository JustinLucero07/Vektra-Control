import { useEffect } from "react";
import { Navigate, Outlet, useParams, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer, X } from "lucide-react";
import { ID_TYPES, PAYMENT_METHODS } from "@shared/enums";
import type { Business } from "@shared/schemas";
import { REPORT_META, REPORT_TYPES, type ReportResult, type ReportType } from "@shared/reports";
import { useMe } from "@/lib/auth";
import { api } from "@/lib/api";
import { formatDate, formatUSD } from "@/lib/format";
import { Wordmark } from "@/components/ui/Logo";
import { FullScreenLoader } from "@/components/ui/Spinner";
import { Chart } from "@/components/charts/Chart";
import { formatCell, formatSummary } from "@/features/reports/ReportsPage";

/** Contenedor de las vistas imprimibles: siempre en modo claro, sin menú. */
export function PrintShell() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <FullScreenLoader />;
  if (!me || me.stage !== "ok") return <Navigate to="/login" replace />;
  return (
    <div className="force-light min-h-dvh bg-[#eef0f3] print:bg-white">
      <Outlet />
    </div>
  );
}

function Toolbar({ title }: { title: string }) {
  return (
    <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface/90 px-5 py-3 backdrop-blur">
      <p className="text-[13.5px] font-medium">{title}</p>
      <div className="flex gap-2">
        <button onClick={() => window.close()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] text-muted hover:text-fg">
          <X className="size-4" /> Cerrar
        </button>
        <button onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue px-3.5 text-[13px] font-medium text-white hover:bg-blue-hover">
          <Printer className="size-4" /> Imprimir / Guardar PDF
        </button>
      </div>
    </div>
  );
}

function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto my-6 w-full max-w-[860px] rounded-xl bg-white p-10 text-[13px] text-[#0b1220] shadow-xl print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
      {children}
    </div>
  );
}

function BrandHeader({ business, right }: { business?: Business; right: React.ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-6 border-b-2 border-[#1c68f1] pb-5">
      <div>
        <Wordmark forceLight className="h-8" />
        {business && (
          <div className="mt-3 space-y-0.5 text-[11.5px] text-[#566070]">
            <p className="font-medium text-[#0b1220]">{business.legalName ?? business.name}</p>
            {business.ruc && <p>RUC {business.ruc}</p>}
            {[business.address, business.city].filter(Boolean).length > 0 && <p>{[business.address, business.city].filter(Boolean).join(", ")}</p>}
            {[business.phone, business.email, business.website].filter(Boolean).length > 0 && <p>{[business.phone, business.email, business.website].filter(Boolean).join(" · ")}</p>}
          </div>
        )}
      </div>
      <div className="text-right">{right}</div>
    </header>
  );
}

/** Imprime automáticamente cuando los datos están listos. */
function useAutoPrint(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => window.print(), 700);
    return () => clearTimeout(t);
  }, [ready]);
}

export function ReportPrint() {
  const [params] = useSearchParams();
  const type = (REPORT_TYPES.includes(params.get("tipo") as ReportType) ? params.get("tipo") : "resultados") as ReportType;
  const qs = new URLSearchParams(params);
  qs.delete("tipo");
  const report = useQuery({ queryKey: ["print-report", type, qs.toString()], queryFn: () => api<ReportResult>(`/reports/${type}?${qs}`) });
  const business = useQuery({ queryKey: ["business"], queryFn: () => api<Business>("/settings/business") });
  useAutoPrint(!!report.data && !!business.data);
  useEffect(() => {
    document.title = `${REPORT_META[type].label} · Vektra`;
  }, [type]);
  const r = report.data;

  return (
    <>
      <Toolbar title={`Reporte: ${REPORT_META[type].label}`} />
      <Sheet>
        {!r ? (
          <p className="py-20 text-center text-[#8a93a3]">Preparando el reporte…</p>
        ) : (
          <>
            <BrandHeader
              business={business.data}
              right={
                <>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#8a93a3]">Reporte</p>
                  <h1 className="mt-1 text-[20px] font-semibold">{r.title}</h1>
                  <p className="text-[12px] text-[#566070]">{r.subtitle}</p>
                  <p className="mt-1 text-[11px] text-[#8a93a3]">Generado el {formatDate(new Date())}</p>
                </>
              }
            />
            <section className="mt-6 grid grid-cols-4 gap-3">
              {r.summary.map((s) => (
                <div key={s.label} className="rounded-lg border border-[#e3e6eb] p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[#8a93a3]">{s.label}</p>
                  <p className="num mt-1 text-[16px] font-semibold">{formatSummary(s)}</p>
                  {s.change !== undefined && s.change !== null && (
                    <p className={`text-[10.5px] ${s.change >= 0 ? "text-[#0f9566]" : "text-[#d4334a]"}`}>
                      {s.change >= 0 ? "▲" : "▼"} {Math.abs(s.change).toFixed(1)}% {s.changeLabel}
                    </p>
                  )}
                </div>
              ))}
            </section>
            {r.chart && r.chart.data.length > 0 && (
              <section className="mt-6 break-inside-avoid rounded-lg border border-[#e3e6eb] p-3">
                <Chart spec={r.chart} height={240} />
              </section>
            )}
            <table className="mt-6 w-full border-collapse text-[11.5px]">
              <thead>
                <tr>
                  {r.columns.map((c) => (
                    <th key={c.key} className={`border-b border-[#d0d5dd] bg-[#f6f7f9] px-2 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-[#566070] ${["money", "percent", "number"].includes(c.type ?? "") ? "text-right" : ""}`}>
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, i) => (
                  <tr key={i} className="break-inside-avoid">
                    {r.columns.map((c) => (
                      <td key={c.key} className={`border-b border-[#eef0f3] px-2 py-1.5 ${["money", "percent", "number"].includes(c.type ?? "") ? "text-right" : ""}`}>
                        {formatCell(c.type, row[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {r.totals && (
                <tfoot>
                  <tr className="font-semibold">
                    {r.columns.map((c, i) => (
                      <td key={c.key} className={`border-t-2 border-[#1c68f1] px-2 py-2 ${["money", "percent", "number"].includes(c.type ?? "") ? "text-right" : ""}`}>
                        {i === 0 ? "TOTAL" : c.key in r.totals! ? formatCell(c.type, r.totals![c.key]) : ""}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
            <footer className="mt-8 text-center text-[10px] text-[#8a93a3]">Vektra Control · documento generado automáticamente</footer>
          </>
        )}
      </Sheet>
    </>
  );
}

interface Receipt {
  receiptNumber: string;
  payment: { id: number; amount: string; paidAt: string; method: keyof typeof PAYMENT_METHODS.names; reference: string | null; notes: string | null };
  invoice: { number: string; concept: string; amount: string; amountPaid: string; status: string; issueDate: string; dueDate: string };
  client: { name: string; company: string | null; idType: string | null; idNumber: string | null; email: string | null; phone: string | null; address: string | null; city: string | null };
  projectName: string | null;
  business: Business;
}

export function ReceiptPrint() {
  const { id } = useParams();
  const { data: r } = useQuery({ queryKey: ["receipt", id], queryFn: () => api<Receipt>(`/invoices/payments/${id}/receipt`) });
  useAutoPrint(!!r);
  useEffect(() => {
    if (r) document.title = `Recibo ${r.receiptNumber}`;
  }, [r]);
  const balance = r ? Math.max(0, Number(r.invoice.amount) - Number(r.invoice.amountPaid)) : 0;

  return (
    <>
      <Toolbar title={r ? `Recibo ${r.receiptNumber}` : "Recibo"} />
      <Sheet>
        {!r ? (
          <p className="py-20 text-center text-[#8a93a3]">Preparando el recibo…</p>
        ) : (
          <>
            <BrandHeader
              business={r.business}
              right={
                <>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#8a93a3]">Recibo de pago</p>
                  <p className="num mt-1 text-[20px] font-semibold">{r.receiptNumber}</p>
                  <p className="text-[12px] text-[#566070]">{formatDate(r.payment.paidAt)}</p>
                </>
              }
            />
            <section className="mt-6 grid grid-cols-2 gap-6">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#8a93a3]">Recibido de</p>
                <p className="mt-1 text-[14px] font-semibold">{r.client.company ?? r.client.name}</p>
                {r.client.company && <p>{r.client.name}</p>}
                {r.client.idNumber && <p className="text-[#566070]">{r.client.idType ? ID_TYPES.names[r.client.idType as keyof typeof ID_TYPES.names] : "ID"} {r.client.idNumber}</p>}
                {[r.client.address, r.client.city].filter(Boolean).length > 0 && <p className="text-[#566070]">{[r.client.address, r.client.city].filter(Boolean).join(", ")}</p>}
                {[r.client.phone, r.client.email].filter(Boolean).length > 0 && <p className="text-[#566070]">{[r.client.phone, r.client.email].filter(Boolean).join(" · ")}</p>}
              </div>
              <div className="rounded-xl bg-[#f1f6ff] p-5 text-right">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#566070]">Monto recibido</p>
                <p className="num mt-1 text-[28px] font-semibold text-[#1c68f1]">{formatUSD(r.payment.amount)}</p>
                <p className="text-[12px] text-[#566070]">
                  {PAYMENT_METHODS.names[r.payment.method]}{r.payment.reference ? ` · Ref. ${r.payment.reference}` : ""}
                </p>
              </div>
            </section>
            <table className="mt-8 w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-[#566070]">
                  <th className="border-b border-[#d0d5dd] py-2">Concepto</th>
                  <th className="border-b border-[#d0d5dd] py-2">Cobro</th>
                  <th className="border-b border-[#d0d5dd] py-2 text-right">Total</th>
                  <th className="border-b border-[#d0d5dd] py-2 text-right">Pagado</th>
                  <th className="border-b border-[#d0d5dd] py-2 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border-b border-[#eef0f3] py-3">
                    {r.invoice.concept}
                    {r.projectName && <span className="block text-[11px] text-[#8a93a3]">{r.projectName}</span>}
                  </td>
                  <td className="num border-b border-[#eef0f3] py-3">{r.invoice.number}</td>
                  <td className="num border-b border-[#eef0f3] py-3 text-right">{formatUSD(r.invoice.amount)}</td>
                  <td className="num border-b border-[#eef0f3] py-3 text-right">{formatUSD(r.invoice.amountPaid)}</td>
                  <td className="num border-b border-[#eef0f3] py-3 text-right font-semibold">{formatUSD(balance)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 text-[12px] text-[#566070]">
              {balance > 0 ? `Saldo pendiente de este cobro: ${formatUSD(balance)}.` : "Este cobro quedó pagado en su totalidad. ¡Gracias!"}
            </p>
            {r.business.paymentInfo && (
              <div className="mt-6 rounded-lg border border-[#e3e6eb] p-4 text-[11.5px] text-[#566070]">
                <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-[#8a93a3]">Datos para pagos</p>
                <p className="whitespace-pre-wrap">{r.business.paymentInfo}</p>
              </div>
            )}
            <div className="mt-16 flex justify-end">
              <div className="w-56 border-t border-[#0b1220] pt-2 text-center text-[11px] text-[#566070]">{r.business.name}</div>
            </div>
            <footer className="mt-10 text-center text-[10px] text-[#8a93a3]">Este recibo no reemplaza a una factura electrónica autorizada por el SRI.</footer>
          </>
        )}
      </Sheet>
    </>
  );
}
