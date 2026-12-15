import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarClock, TrendingDown, TrendingUp } from "lucide-react";
import { PAYMENT_METHODS } from "@shared/enums";
import { Dialog } from "@/components/ui/Dialog";
import { api } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDate, formatUSD } from "@/lib/format";

interface Detail {
  month: string; from: string; to: string; today: string;
  payments: { id: number; paidAt: string; amount: number; method: keyof typeof PAYMENT_METHODS.names; reference: string | null; invoiceId: number; number: string; concept: string; clientName: string }[];
  expenses: { id: number; date: string; amount: number; description: string; vendor: string | null; categoryName: string; categoryColor: string }[];
  totals: { income: string; expenses: string | null; profit: string | null };
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** Detalle de un mes: cada pago recibido y cada gasto, con enlaces. */
export function MonthDetail({ month, onClose }: { month: string; onClose: () => void }) {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const { data, isLoading } = useQuery({ queryKey: ["dashboard-month", month], queryFn: () => api<Detail>(`/dashboard/month?m=${month}`) });
  const future = (d: string) => !!data && d > data.today;
  const profit = Number(data?.totals.profit ?? 0);

  return (
    <Dialog open onClose={onClose} size="lg" title={`Detalle de ${monthName(month)}`} description="Pagos recibidos y gastos registrados en el mes.">
      {isLoading || !data ? (
        <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
      ) : (
        <div className="space-y-5">
          <div className={cn("grid gap-2", isAdmin ? "grid-cols-3" : "grid-cols-1")}>
            <Total label="Ingresos" value={formatUSD(data.totals.income)} tone="text-success" />
            {isAdmin && <Total label="Gastos" value={formatUSD(data.totals.expenses ?? 0)} />}
            {isAdmin && <Total label="Utilidad" value={formatUSD(profit)} tone={profit >= 0 ? "text-success" : "text-danger"} />}
          </div>

          <Section icon={TrendingUp} title="Pagos recibidos" count={data.payments.length} link={`/reportes?tipo=ingresos&from=${data.from}&to=${data.to}`} empty="No hubo pagos este mes.">
            {data.payments.map((p) => (
              <li key={p.id}>
                <Link to={`/cobros?id=${p.invoiceId}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{p.clientName} <span className="font-normal text-muted">· {p.concept}</span></p>
                    <p className="truncate text-[12px] text-muted">
                      {formatDate(p.paidAt)} · {PAYMENT_METHODS.names[p.method]} · <span className="num">{p.number}</span>
                      {future(p.paidAt) && <FutureTag />}
                    </p>
                  </div>
                  <span className="num shrink-0 text-[13.5px] text-success">{formatUSD(p.amount)}</span>
                </Link>
              </li>
            ))}
          </Section>

          {isAdmin && (
            <Section icon={TrendingDown} title="Gastos" count={data.expenses.length} link={`/gastos?from=${data.from}&to=${data.to}`} empty="No hubo gastos este mes.">
              {data.expenses.map((e) => (
                <li key={e.id}>
                  <Link to={`/gastos?from=${data.from}&to=${data.to}&q=${encodeURIComponent(e.description)}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2/60">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: e.categoryColor }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium">{e.description}</p>
                      <p className="truncate text-[12px] text-muted">
                        {formatDate(e.date)} · {e.categoryName}{e.vendor ? ` · ${e.vendor}` : ""}
                        {future(e.date) && <FutureTag />}
                      </p>
                    </div>
                    <span className="num shrink-0 text-[13.5px]">{formatUSD(e.amount)}</span>
                  </Link>
                </li>
              ))}
            </Section>
          )}
        </div>
      )}
    </Dialog>
  );
}

const FutureTag = () => (
  <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-warning/10 px-1.5 text-[11px] font-medium text-warning" title="Registrado con una fecha posterior a hoy">
    <CalendarClock className="size-3" /> fecha futura
  </span>
);

function Total({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/50 p-3">
      <p className="eyebrow text-[10px]">{label}</p>
      <p className={cn("num mt-1 text-[17px] font-medium", tone)}>{value}</p>
    </div>
  );
}

function Section({ icon: Icon, title, count, link, empty, children }: { icon: typeof TrendingUp; title: string; count: number; link: string; empty: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-[13.5px] font-semibold"><Icon className="size-4 text-subtle" />{title} <span className="num text-[12px] font-normal text-subtle">{count}</span></h3>
        <Link to={link} className="inline-flex items-center gap-1 text-[12.5px] text-sky hover:text-cyan">Ver en detalle <ArrowUpRight className="size-3.5" /></Link>
      </div>
      {count === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-subtle">{empty}</p>
      ) : (
        <ul className="max-h-[260px] divide-y divide-line overflow-y-auto rounded-xl border border-line">{children}</ul>
      )}
    </section>
  );
}
