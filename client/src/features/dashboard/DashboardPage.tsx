import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowDown, ArrowUp, ArrowUpRight, BellRing, Eye, EyeOff, FolderKanban, KeyRound, LayoutGrid, PieChart as PieIcon,
  Receipt, Repeat, Target, TrendingDown, TrendingUp, Users, Wallet,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Trend } from "@/components/ui/Trend";
import { Chart, Sparkline } from "@/components/charts/Chart";
import { api } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatUSD, timeAgo } from "@/lib/format";
import { useThemeColors } from "@/lib/theme";
import { DueDate, InvoiceStatus, todayISO } from "@/lib/status";
import { ReminderRow, type ReminderItem } from "@/features/reminders/RemindersPage";
import { MonthDetail } from "./MonthDetail";

type Period = "month" | "quarter" | "year";
interface Dashboard {
  period: { key: Period; from: string; to: string; income: string; expenses: string | null; profit: string | null; change: { income: number | null; expenses: number | null; profit: number | null } };
  goal: { target: string; current: string } | null;
  categories: { name: string; color: string; total: number }[];
  cashflow: { month: string; billed: number; collected: number }[];
  activity: { id: number; label: string; action: string; detail: string | null; amount: string | null; userName: string | null; createdAt: string }[];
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
const PERIOD_LABEL: Record<Period, string> = { month: "Mes", quarter: "Trimestre", year: "Año" };
const PREV_LABEL: Record<Period, string> = { month: "vs. mes anterior", quarter: "vs. trimestre anterior", year: "vs. año anterior" };

// ── Widgets configurables ────────────────────────────────────────────
type WidgetId = "goal" | "trend" | "renewals" | "invoices" | "categories" | "cashflow" | "activity" | "counts";
const WIDGETS: { id: WidgetId; label: string; wide: boolean; adminOnly?: boolean }[] = [
  { id: "trend", label: "Ingresos vs. gastos (12 meses)", wide: true },
  { id: "goal", label: "Meta del mes", wide: false },
  { id: "renewals", label: "Próximas renovaciones", wide: false },
  { id: "invoices", label: "Cobros pendientes", wide: true },
  { id: "cashflow", label: "Flujo de caja (facturado vs. cobrado)", wide: true },
  { id: "categories", label: "Gastos por categoría", wide: false, adminOnly: true },
  { id: "activity", label: "Actividad reciente", wide: false, adminOnly: true },
  { id: "counts", label: "Resumen del negocio", wide: false },
];
const LAYOUT_KEY = "vk-dashboard-layout";
interface Layout { order: WidgetId[]; hidden: WidgetId[] }
function loadLayout(): Layout {
  try {
    const l = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null") as Layout | null;
    if (l) {
      const missing = WIDGETS.map((w) => w.id).filter((id) => !l.order.includes(id));
      return { order: [...l.order.filter((id) => WIDGETS.some((w) => w.id === id)), ...missing], hidden: l.hidden };
    }
  } catch {
    /* configuración inválida: se usa la predeterminada */
  }
  return { order: WIDGETS.map((w) => w.id), hidden: [] };
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("es-EC", { hour: "numeric", hourCycle: "h23", timeZone: "America/Guayaquil" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export function DashboardPage() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const [period, setPeriod] = useState<Period>(() => (localStorage.getItem("vk-dashboard-period") as Period) || "month");
  const [layout, setLayout] = useState<Layout>(loadLayout);
  const [customizing, setCustomizing] = useState(false);
  const [detailMonth, setDetailMonth] = useState<string | null>(null);
  const { data } = useQuery({ queryKey: ["dashboard", period], queryFn: () => api<Dashboard>(`/dashboard?period=${period}`), refetchInterval: 5 * 60_000, placeholderData: (p) => p });
  const c = useThemeColors();
  const today = new Intl.DateTimeFormat("es-EC", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Guayaquil" }).format(new Date());

  const choosePeriod = (p: Period) => {
    setPeriod(p);
    localStorage.setItem("vk-dashboard-period", p);
  };
  const saveLayout = (l: Layout) => {
    setLayout(l);
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(l));
  };

  const series = data?.series ?? [];
  const profit = Number(data?.period.profit ?? 0);
  const visibleWidgets = layout.order
    .map((id) => WIDGETS.find((w) => w.id === id)!)
    .filter((w) => !layout.hidden.includes(w.id) && (!w.adminOnly || isAdmin));

  const widget = (id: WidgetId) => {
    if (!data) return <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />;
    switch (id) {
      case "trend":
        return (
          <Card className="h-full">
            <CardHeader title={isAdmin ? "Ingresos vs. gastos" : "Ingresos"} description="Últimos 12 meses · pulsa un mes para ver su detalle" />
            <div className="px-2 pb-4 pt-3">
              <Chart
                height={260}
                onPointClick={(d) => setDetailMonth(String(d.m))}
                spec={{
                  kind: isAdmin ? "combo" : "bar",
                  xKey: "mes",
                  series: [
                    { key: "income", label: "Ingresos", color: "sky", as: "bar" },
                    ...(isAdmin ? [{ key: "expenses", label: "Gastos", color: "violet" as const, as: "bar" as const }, { key: "profit", label: "Utilidad", color: "success" as const, as: "line" as const }] : []),
                  ],
                  data: series.map((s) => ({ m: s.month, mes: monthLabel(s.month), income: s.income, expenses: s.expenses, profit: Math.round((s.income - s.expenses) * 100) / 100 })),
                }}
              />
            </div>
          </Card>
        );
      case "goal": {
        const g = data.goal;
        const cur = Number(g?.current ?? data.month.income);
        const target = Number(g?.target ?? 0);
        const pctDone = target ? Math.min(100, (cur / target) * 100) : 0;
        const t = todayISO();
        const lastDay = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 0)).getUTCDate();
        const daysLeft = lastDay - Number(t.slice(8));
        return (
          <Card className="flex h-full flex-col p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-tight">Meta del mes</h2>
              <Target className="size-4 text-subtle" />
            </div>
            {!g ? (
              <div className="flex flex-1 flex-col items-start justify-center gap-3 py-4">
                <p className="text-[13px] text-muted">Define una meta mensual de ingresos para ver tu avance aquí.</p>
                {isAdmin && <Link to="/ajustes/negocio" className="text-[13px] font-medium text-sky hover:text-cyan">Definir meta →</Link>}
              </div>
            ) : (
              <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
                <div>
                  <p className="num text-[26px] font-medium tracking-tight">{formatUSD(cur)}</p>
                  <p className="text-[12.5px] text-muted">de {formatUSD(target)} · <span className="num">{pctDone.toFixed(0)}%</span></p>
                </div>
                <div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.round(pctDone)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="brand-gradient h-full rounded-full transition-[width] duration-700" style={{ width: `${pctDone}%` }} />
                  </div>
                  <p className="mt-2 text-[12px] text-muted">
                    {cur >= target ? "🎉 ¡Meta cumplida!" : `Faltan ${formatUSD(target - cur)} · quedan ${daysLeft} día${daysLeft === 1 ? "" : "s"}`}
                  </p>
                </div>
              </div>
            )}
          </Card>
        );
      }
      case "renewals":
        return (
          <Card className="h-full overflow-hidden">
            <CardHeader title="Próximas renovaciones" description="Dominios, hosting, SSL y licencias · 30 días" action={<Link to="/recordatorios" className="text-[12.5px] text-sky hover:text-cyan">Ver todo</Link>} />
            {data.renewals.length === 0 ? (
              <p className="px-5 py-12 text-center text-[13px] text-subtle">Nada por renovar en los próximos 30 días.</p>
            ) : (
              <ul className="divide-y divide-line">{data.renewals.slice(0, 6).map((r) => <ReminderRow key={r.key} item={r} compact />)}</ul>
            )}
          </Card>
        );
      case "invoices":
        return (
          <Card className="h-full overflow-hidden">
            <CardHeader title="Cobros pendientes" description={`${data.pending.count} abiertos · ${formatUSD(data.pending.total)}`} action={<Link to="/cobros?status=abiertos" className="text-[12.5px] text-sky hover:text-cyan">Ver todos</Link>} />
            {data.openInvoices.length === 0 ? (
              <p className="px-5 py-12 text-center text-[13px] text-subtle">No tienes cobros pendientes. 🎉</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.openInvoices.map((i) => (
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
        );
      case "cashflow":
        return (
          <Card className="h-full">
            <CardHeader title="Flujo de caja" description="Facturado vs. cobrado · pulsa un mes para ver su detalle" />
            <div className="px-2 pb-4 pt-3">
              <Chart
                height={230}
                onPointClick={(d) => setDetailMonth(String(d.m))}
                spec={{
                  kind: "bar", xKey: "mes",
                  series: [{ key: "billed", label: "Facturado", color: "muted" }, { key: "collected", label: "Cobrado", color: "success" }],
                  data: data.cashflow.map((f) => ({ m: f.month, mes: monthLabel(f.month), billed: f.billed, collected: f.collected })),
                }}
              />
            </div>
          </Card>
        );
      case "categories":
        return (
          <Card className="h-full">
            <CardHeader title="Gastos por categoría" description={`${PERIOD_LABEL[period]} actual`} action={<PieIcon className="size-4 text-subtle" />} />
            {data.categories.length === 0 ? (
              <p className="px-5 py-12 text-center text-[13px] text-subtle">Sin gastos en este período.</p>
            ) : (
              <div className="px-3 pb-3">
                <Chart height={220} spec={{ kind: "pie", xKey: "name", series: [{ key: "total", label: "Gasto", color: "violet" }], data: data.categories }} />
              </div>
            )}
          </Card>
        );
      case "activity":
        return (
          <Card className="h-full overflow-hidden">
            <CardHeader title="Actividad reciente" action={<Link to="/ajustes/auditoria" className="text-[12.5px] text-sky hover:text-cyan">Auditoría</Link>} />
            {data.activity.length === 0 ? (
              <p className="px-5 py-12 text-center text-[13px] text-subtle">Sin actividad todavía.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-5 py-2.5">
                    <span className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", /failed|delete|cancel|revoked/.test(a.action) ? "bg-danger" : /reveal|copy|backup/.test(a.action) ? "bg-warning" : /payment|success/.test(a.action) ? "bg-success" : "bg-sky")} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px]">
                        <span className="font-medium">{a.label}</span>
                        {a.detail && <span className="text-muted"> · {a.detail}</span>}
                        {a.amount && <span className="num text-muted"> · ${a.amount}</span>}
                      </p>
                      <p className="text-[11.5px] text-subtle">{a.userName ?? "Sistema"} · {timeAgo(a.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case "counts":
        return (
          <div className="grid h-full grid-cols-2 gap-3">
            <MiniStat to="/clientes" icon={Users} label="Clientes activos" value={data.counts.clients} />
            <MiniStat to="/proyectos" icon={FolderKanban} label="Proyectos" value={data.counts.projects} hint={`${data.counts.inDevelopment} en desarrollo`} />
            <MiniStat to="/cobros?tab=recurrentes" icon={Repeat} label="Mantenimiento / mes" value={formatUSD(data.counts.mrr)} hint={`${data.counts.maintenance} proyectos`} />
            <MiniStat to="/boveda" icon={KeyRound} label="Accesos en bóveda" value={data.counts.vault} />
          </div>
        );
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow first-letter:uppercase">{today}</p>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight sm:text-[30px]">
            {greeting()}, <span className="brand-text">{user.name.split(" ")[0]}</span>
          </h1>
          {data && data.alerts > 0 && (
            <Link to="/recordatorios" className="mt-2 inline-flex items-center gap-2 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-[12.5px] font-medium text-warning">
              <BellRing className="size-3.5" /> {data.alerts} vencimiento{data.alerts === 1 ? "" : "s"} en los próximos 7 días
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Período" className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <button
                key={p}
                role="radio"
                aria-checked={period === p}
                onClick={() => choosePeriod(p)}
                className={cn("h-8 rounded-md px-3 text-[12.5px] font-medium transition-colors", period === p ? "bg-surface text-fg shadow-sm ring-1 ring-line" : "text-subtle hover:text-fg")}
              >
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="h-9" icon={<LayoutGrid className="size-3.5" />} onClick={() => setCustomizing(true)}>
            <span className="hidden sm:inline">Personalizar</span>
          </Button>
        </div>
      </header>

      {user.backupCodesLeft <= 3 && (
        <Link to="/ajustes/seguridad" className="flex items-center gap-3 rounded-xl border border-warning/25 bg-warning/[0.06] px-4 py-3 text-[13px] text-warning">
          <AlertTriangle className="size-4 shrink-0" /> Te quedan {user.backupCodesLeft} códigos de respaldo del 2FA. Genera nuevos en Ajustes → Seguridad.
        </Link>
      )}

      {/* Indicadores con tendencia */}
      <div className={cn("grid grid-cols-2 gap-3", isAdmin ? "xl:grid-cols-4" : "xl:grid-cols-2")}>
        <Kpi to={data ? `/reportes?tipo=ingresos&from=${data.period.from}&to=${data.period.to}` : undefined} label={`Ingresos · ${PERIOD_LABEL[period].toLowerCase()}`} value={data ? formatUSD(data.period.income) : "—"} icon={TrendingUp} tone="brand"
          trend={data && <Trend value={data.period.change.income} label={PREV_LABEL[period]} />} spark={<Sparkline values={series.map((s) => s.income)} color={c.sky} className="h-8 w-full" />} />
        <Kpi to="/cobros?status=abiertos" label="Por cobrar" value={data ? formatUSD(data.pending.total) : "—"} icon={Receipt} tone={data && Number(data.pending.overdue) > 0 ? "warning" : undefined}
          trend={data && (data.pending.overdueCount ? <span className="text-[11.5px] text-danger">{formatUSD(data.pending.overdue)} vencido · {data.pending.overdueCount} cobro{data.pending.overdueCount === 1 ? "" : "s"}</span> : <span className="text-[11.5px] text-subtle">{data.pending.count} cobro{data.pending.count === 1 ? "" : "s"} abiertos</span>)} />
        {isAdmin && (
          <Kpi to={data ? `/gastos?from=${data.period.from}&to=${data.period.to}` : undefined} label={`Gastos · ${PERIOD_LABEL[period].toLowerCase()}`} value={data ? formatUSD(data.period.expenses ?? 0) : "—"} icon={TrendingDown}
            trend={data && <Trend value={data.period.change.expenses} inverse label={PREV_LABEL[period]} />} spark={<Sparkline values={series.map((s) => s.expenses)} color={c.violet} className="h-8 w-full" />} />
        )}
        {isAdmin && (
          <Kpi to={data ? `/reportes?tipo=resultados&from=${data.period.from}&to=${data.period.to}` : undefined} label={`Utilidad · ${PERIOD_LABEL[period].toLowerCase()}`} value={data ? formatUSD(profit) : "—"} icon={Wallet} tone={data ? (profit >= 0 ? "success" : "danger") : undefined}
            trend={data && <Trend value={data.period.change.profit} label={PREV_LABEL[period]} />} spark={<Sparkline values={series.map((s) => s.income - s.expenses)} color={c.success} className="h-8 w-full" />} />
        )}
      </div>

      <div className="grid grid-flow-row-dense gap-6 xl:grid-cols-3">
        {visibleWidgets.map((w) => (
          <div key={w.id} className={cn("min-w-0", w.wide && "xl:col-span-2")}>{widget(w.id)}</div>
        ))}
      </div>

      {detailMonth && <MonthDetail month={detailMonth} onClose={() => setDetailMonth(null)} />}

      <Dialog open={customizing} onClose={() => setCustomizing(false)} title="Personalizar dashboard" description="Muestra, oculta y ordena las tarjetas. Se guarda en este dispositivo." size="sm"
        footer={<><Button variant="ghost" onClick={() => saveLayout({ order: WIDGETS.map((w) => w.id), hidden: [] })}>Restablecer</Button><Button onClick={() => setCustomizing(false)}>Listo</Button></>}>
        <ul className="space-y-1.5">
          {layout.order.map((id, i) => {
            const w = WIDGETS.find((x) => x.id === id)!;
            if (w.adminOnly && !isAdmin) return null;
            const hidden = layout.hidden.includes(id);
            const move = (dir: -1 | 1) => {
              const order = [...layout.order];
              const j = i + dir;
              if (j < 0 || j >= order.length) return;
              [order[i], order[j]] = [order[j]!, order[i]!];
              saveLayout({ ...layout, order });
            };
            return (
              <li key={id} className={cn("flex items-center gap-2 rounded-xl border border-line px-3 py-2", hidden && "opacity-55")}>
                <button
                  onClick={() => saveLayout({ ...layout, hidden: hidden ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id] })}
                  className="grid size-7 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg"
                  aria-label={hidden ? `Mostrar ${w.label}` : `Ocultar ${w.label}`}
                >
                  {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
                <span className="min-w-0 flex-1 truncate text-[13px]">{w.label}</span>
                <button onClick={() => move(-1)} disabled={i === 0} className="grid size-7 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg disabled:opacity-30" aria-label="Subir"><ArrowUp className="size-3.5" /></button>
                <button onClick={() => move(1)} disabled={i === layout.order.length - 1} className="grid size-7 place-items-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg disabled:opacity-30" aria-label="Bajar"><ArrowDown className="size-3.5" /></button>
              </li>
            );
          })}
        </ul>
      </Dialog>
    </div>
  );
}

function Kpi({ to, label, value, icon: Icon, tone, trend, spark }: { to?: string; label: string; value: string; icon: typeof Users; tone?: "brand" | "success" | "warning" | "danger"; trend?: React.ReactNode; spark?: React.ReactNode }) {
  const toneCls = { brand: "text-sky", success: "text-success", warning: "text-warning", danger: "text-danger" };
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow truncate text-[10.5px]">{label}</p>
        <Icon className={cn("size-4 shrink-0", tone ? toneCls[tone] : "text-subtle")} strokeWidth={1.8} />
      </div>
      <p className={cn("num mt-2.5 text-[20px] font-medium tracking-tight sm:text-[24px]", tone && tone !== "brand" && toneCls[tone])}>{value}</p>
      <div className="mt-1.5 min-h-[20px]">{trend}</div>
      {spark && <div className="-mx-4 -mb-4 mt-2 opacity-90 sm:-mx-5 sm:-mb-5">{spark}</div>}
    </>
  );
  const cls = "group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface p-4 transition-colors sm:p-5";
  return to ? (
    <Link to={to} className={cn(cls, "hover:border-line-strong")} title="Ver el detalle">{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function MiniStat({ to, icon: Icon, label, value, hint }: { to: string; icon: typeof Users; label: string; value?: number | string; hint?: string }) {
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

