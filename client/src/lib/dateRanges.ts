import { todayISO } from "./status";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
const addDays = (ymd: string, n: number) => iso(new Date(utc(ymd).getTime() + n * 86_400_000));

export interface Preset { id: string; label: string; range: () => { from: string; to: string } }

/** Atajos de fechas (en la zona horaria del negocio). */
export const DATE_PRESETS: Preset[] = [
  { id: "hoy", label: "Hoy", range: () => ({ from: todayISO(), to: todayISO() }) },
  {
    id: "semana", label: "Esta semana",
    range: () => {
      const t = todayISO();
      const dow = (utc(t).getUTCDay() + 6) % 7; // lunes = 0
      return { from: addDays(t, -dow), to: t };
    },
  },
  { id: "mes", label: "Este mes", range: () => ({ from: `${todayISO().slice(0, 7)}-01`, to: todayISO() }) },
  {
    id: "mes-anterior", label: "Mes anterior",
    range: () => {
      const first = `${todayISO().slice(0, 7)}-01`;
      const end = addDays(first, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    },
  },
  { id: "30d", label: "Últimos 30 días", range: () => ({ from: addDays(todayISO(), -29), to: todayISO() }) },
  { id: "90d", label: "Últimos 90 días", range: () => ({ from: addDays(todayISO(), -89), to: todayISO() }) },
  {
    id: "trimestre", label: "Este trimestre",
    range: () => {
      const t = todayISO();
      const q = Math.floor((Number(t.slice(5, 7)) - 1) / 3) * 3 + 1;
      return { from: `${t.slice(0, 4)}-${String(q).padStart(2, "0")}-01`, to: t };
    },
  },
  { id: "anio", label: "Este año", range: () => ({ from: `${todayISO().slice(0, 4)}-01-01`, to: todayISO() }) },
  {
    id: "anio-anterior", label: "Año anterior",
    range: () => {
      const y = Number(todayISO().slice(0, 4)) - 1;
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    },
  },
];

const fmt = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Texto para un rango: nombre del atajo si coincide, o "1 ene 2026 – 15 dic 2026". */
export function rangeLabel(from?: string, to?: string) {
  if (!from && !to) return "Todas las fechas";
  const p = DATE_PRESETS.find((x) => {
    const r = x.range();
    return r.from === from && r.to === to;
  });
  if (p) return p.label;
  if (from && to) return `${fmt.format(utc(from))} – ${fmt.format(utc(to))}`;
  return from ? `Desde ${fmt.format(utc(from))}` : `Hasta ${fmt.format(utc(to!))}`;
}
