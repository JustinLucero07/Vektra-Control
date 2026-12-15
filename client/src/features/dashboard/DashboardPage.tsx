import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, BellRing, FolderKanban, KeyRound, Receipt, Repeat, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { Stat } from "@/components/ui/States";
import { api } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatUSD } from "@/lib/format";
import { DueDate, InvoiceStatus } from "@/lib/status";
import { ReminderRow, type ReminderItem } from "@/features/reminders/RemindersPage";

interface Dashboard {
  month: { income: string; expenses: string | null; profit: string | null };
  year: { income: string; expenses: string | null; profit: string | null };
  pending: { total: string; count: number; overdue: string; overdueCount: number };
  series: { month: string; income: number; expenses: number }[];
  openInvoices: { id: number; number: string; concept: string; dueDate: string; status: string; amount: string; amountPaid: string; clientName: string }[];
  renewals: ReminderItem[];
  alerts: number;
  counts: { clients: number; projects: number; maintenance: number; inDevelopment: number; mrr: string; vault: number };
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLabel = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1]!;
const shortUSD = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `$${v}`);

function greeting() {
  const h = Number(new Intl.DateTimeFormat("es-EC", { hour: "numeric", hourCycle: "h23", timeZone: "America/Guayaquil" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export function DashboardPage() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const { data } = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard"), refetchInterval: 5 * 60_000 });
  const today = new Intl.DateTimeFormat("es-EC", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Guayaquil" }).format(new Date());
  const profit = Number(data?.month.profit ?? 0);

  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow first-letter:uppercase">{today}</p>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight sm:text-[30px]">
            {greeting()}, <span className="brand-text">{user.name.split(" ")[0]}</span>
          </h1>
        </div>
        {data && data.alerts > 0 && (
          <Link to="/recordatorios" className="inline-flex items-center gap-2 self-start rounded-full border border-warning/30 bg-warning/10 px-3.5 py-1.5 text-[12.5px] font-medium text-warning sm:self-auto">
            <BellRing className="size-3.5" /> {data.alerts} vencimiento{data.alerts === 1 ? "" : "s"} en los próximos 7 días
          </Link>
        )}
      </header>

      {user.backupCodesLeft <= 3 && (
        <Link to="/ajustes/seguridad" className="flex items-center gap-3 rounded-xl border border-warning/25 bg-warning/[0.06] px-4 py-3 text-[13px] text-warning">
          <AlertTriangle className="size-4 shrink-0" /> Te quedan {user.backupCodesLeft} códigos de respaldo del 2FA. Genera nuevos en Ajustes → Seguridad.
        </Link>
      )}

      <div className={cn("grid grid-cols-2 gap-3", isAdmin ? "lg:grid-cols-5" : "lg:grid-cols-3")}>
        <Stat label="Ingresos del mes" value={data ? formatUSD(data.month.income) : "—"} icon={TrendingUp} tone="brand" />
        <Stat label="Ingresos del año" value={data ? formatUSD(data.year.income) : "—"} />
        <Stat
          label="Por cobrar"
          value={data ? formatUSD(data.pending.total) : "—"}
          hint={data && (data.pending.overdueCount ? <span className="text-danger">{formatUSD(data.pending.overdue)} vencido</span> : `${data.pending.count} cobro${data.pending.count === 1 ? "" : "s"}`)}
          icon={Receipt}
          tone={data && Number(data.pending.overdue) > 0 ? "warning" : undefined}
        />
        {isAdmin && <Stat label="Gastos del mes" value={data ? formatUSD(data.month.expenses ?? 0) : "—"} icon={TrendingDown} />}
        {isAdmin && (
          <Stat
            label="Utilidad del mes"
            value={data ? formatUSD(profit) : "—"}
            hint={data && `Año: ${formatUSD(data.year.profit ?? 0)}`}
            icon={Wallet}
            tone={data ? (profit >= 0 ? "success" : "danger") : undefined}
          />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title={isAdmin ? "Ingresos vs. gastos" : "Ingresos"}
            description="Últimos 12 meses (pagos recibidos)"
            action={
              <div className="flex gap-4 text-[12px] text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-sky" />Ingresos</span>
                {isAdmin && <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-violet" />Gastos</span>}
              </div>
            }
          />
          <div className="h-[280px] px-2 pb-4 pt-4">
            {data && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.series} barGap={3} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#1e2633" />
                  <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fill: "#5b6578", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={shortUSD} tick={{ fill: "#5b6578", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    cursor={{ fill: "rgb(255 255 255 / 0.03)" }}
                    contentStyle={{ background: "#0d1118", border: "1px solid #2a3444", borderRadius: 10, fontSize: 12 }}
                    labelStyle={{ color: "#e8ecf3", marginBottom: 4 }}
                    labelFormatter={(m) => `${monthLabel(String(m))} ${String(m).slice(0, 4)}`}
                    formatter={(v, name) => [formatUSD(Number(v)), name === "income" ? "Ingresos" : "Gastos"]}
                  />
                  <Bar dataKey="income" fill="#2fa6f2" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  {isAdmin && <Bar dataKey="expenses" fill="#7e6be6" radius={[4, 4, 0, 0]} maxBarSize={22} />}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Próximas renovaciones" description="Dominios, hosting, SSL y licencias · 30 días" action={<Link to="/recordatorios" className="text-[12.5px] text-sky hover:text-cyan">Ver todo</Link>} />
          {data?.renewals.length === 0 ? (
            <p className="px-5 py-12 text-center text-[13px] text-subtle">Nada por renovar en los próximos 30 días.</p>
          ) : (
            <ul className="divide-y divide-line">{data?.renewals.map((r) => <ReminderRow key={r.key} item={r} compact />)}</ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Cobros pendientes" action={<Link to="/cobros?estado=abiertos" className="text-[12.5px] text-sky hover:text-cyan">Ver todos</Link>} />
          {data?.openInvoices.length === 0 ? (
            <p className="px-5 py-12 text-center text-[13px] text-subtle">No tienes cobros pendientes. 🎉</p>
          ) : (
            <ul className="divide-y divide-line">
              {data?.openInvoices.map((i) => (
                <li key={i.id}>
                  <Link to={`/cobros?id=${i.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium">{i.clientName}</p>
                      <p className="truncate text-[12.5px] text-muted"><span className="num">{i.number}</span> · {i.concept}</p>
                    </div>
                    <div className="hidden sm:block"><DueDate date={i.dueDate} warnDays={7} /></div>
                    <div className="text-right">
                      <p className="num text-[13.5px]">{formatUSD(Number(i.amount) - Number(i.amountPaid))}</p>
                      <InvoiceStatus s={i.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3 self-start">
          <MiniStat to="/clientes" icon={Users} label="Clientes activos" value={data?.counts.clients} />
          <MiniStat to="/proyectos" icon={FolderKanban} label="Proyectos" value={data?.counts.projects} hint={data && `${data.counts.inDevelopment} en desarrollo`} />
          <MiniStat to="/cobros?tab=recurrentes" icon={Repeat} label="Mantenimiento / mes" value={data && formatUSD(data.counts.mrr)} hint={data && `${data.counts.maintenance} proyectos`} />
          <MiniStat to="/boveda" icon={KeyRound} label="Accesos en bóveda" value={data?.counts.vault} />
        </div>
      </div>
    </div>
  );
}

function MiniStat({ to, icon: Icon, label, value, hint }: { to: string; icon: typeof Users; label: string; value?: number | string; hint?: string | false }) {
  return (
    <Link to={to} className="group rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
      <div className="flex items-center justify-between">
        <Icon className="size-4 text-subtle transition-colors group-hover:text-sky" strokeWidth={1.8} />
        <ArrowUpRight className="size-3.5 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <p className="num mt-3 text-[20px] font-medium">{value ?? "—"}</p>
      <p className="text-[12px] text-muted">{label}</p>
      {hint && <p className="text-[11.5px] text-subtle">{hint}</p>}
    </Link>
  );
}
