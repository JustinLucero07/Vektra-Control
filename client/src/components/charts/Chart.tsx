import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { ChartColor, ReportResult } from "@shared/reports";
import { useThemeColors } from "@/lib/theme";
import { formatUSD } from "@/lib/format";

type Spec = NonNullable<ReportResult["chart"]>;

export const shortUSD = (v: number) => (Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k` : `$${Math.round(v)}`);

/** Gráfica genérica (barras, líneas, combinada o dona) con los colores del tema actual. */
export function Chart({ spec, height = 280, money = true, onPointClick }: {
  spec: Spec; height?: number; money?: boolean;
  /** Al pulsar una barra/punto: recibe la fila de datos de esa categoría (p. ej. el mes). */
  onPointClick?: (datum: Spec["data"][number], index: number) => void;
}) {
  const handleClick = onPointClick
    ? (state: { activeTooltipIndex?: unknown }) => {
        const i = Number(state?.activeTooltipIndex);
        if (Number.isInteger(i) && spec.data[i]) onPointClick(spec.data[i]!, i);
      }
    : undefined;
  const clickable = onPointClick ? { onClick: handleClick, style: { cursor: "pointer" } } : {};
  const c = useThemeColors();
  const color = (k: ChartColor) => (k === "muted" ? c.subtle : c[k]);
  const fmt = (v: number) => (money ? formatUSD(v) : String(v));
  const tooltip = (
    <Tooltip
      cursor={{ fill: `color-mix(in oklab, ${c.muted} 10%, transparent)` }}
      contentStyle={{ background: c.surface, border: `1px solid ${c.lineStrong}`, borderRadius: 10, fontSize: 12, color: c.fg, boxShadow: "0 8px 24px rgb(0 0 0 / 0.18)" }}
      labelStyle={{ color: c.fg, marginBottom: 4, fontWeight: 600 }}
      itemStyle={{ color: c.fg }}
      formatter={(v, name) => [fmt(Number(v)), name]}
    />
  );
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={c.line} />
      <XAxis dataKey={spec.xKey} tick={{ fill: c.subtle, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)} />
      <YAxis tickFormatter={money ? shortUSD : undefined} tick={{ fill: c.subtle, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
    </>
  );
  const legend = spec.series.length > 1 ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: c.muted, paddingTop: 8 }} /> : null;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {spec.kind === "pie" ? (
          <PieChart>
            <Pie data={spec.data} dataKey={spec.series[0]!.key} nameKey={spec.xKey} innerRadius="58%" outerRadius="88%" paddingAngle={2} stroke={c.surface} strokeWidth={2}>
              {spec.data.map((d, i) => (
                <Cell key={i} fill={(d.color as string) || PIE_FALLBACK(c)[i % 6]!} />
              ))}
            </Pie>
            {tooltip}
            <Legend iconType="circle" iconSize={8} layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 12, color: c.muted }} />
          </PieChart>
        ) : spec.kind === "line" ? (
          <LineChart data={spec.data} margin={{ left: 0, right: 8, top: 8 }} {...clickable}>
            {axes}
            {tooltip}
            {legend}
            {spec.series.map((s) => (
              <Line key={s.key} dataKey={s.key} name={s.label} stroke={color(s.color)} strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} type="monotone" />
            ))}
          </LineChart>
        ) : spec.kind === "combo" ? (
          <ComposedChart data={spec.data} margin={{ left: 0, right: 8, top: 8 }} {...clickable}>
            {axes}
            {tooltip}
            {legend}
            {spec.series.map((s) =>
              s.as === "line" ? (
                <Line key={s.key} dataKey={s.key} name={s.label} stroke={color(s.color)} strokeWidth={2.2} dot={{ r: 2.5 }} type="monotone" />
              ) : (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={color(s.color)} radius={[4, 4, 0, 0]} maxBarSize={26} />
              ),
            )}
          </ComposedChart>
        ) : (
          <BarChart data={spec.data} margin={{ left: 0, right: 8, top: 8 }} barGap={3} {...clickable}>
            {axes}
            {tooltip}
            {legend}
            {spec.series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={color(s.color)} radius={[4, 4, 0, 0]} maxBarSize={30} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

const PIE_FALLBACK = (c: ReturnType<typeof useThemeColors>) => [c.sky, c.violet, c.success, c.warning, c.cyan, c.danger];

/** Mini-gráfica de tendencia (SVG puro, sin librerías). */
export function Sparkline({ values, color, className }: { values: number[]; color: string; className?: string }) {
  if (values.length < 2) return null;
  const w = 100;
  const h = 28;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / span) * (h - 4)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `sg-${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
