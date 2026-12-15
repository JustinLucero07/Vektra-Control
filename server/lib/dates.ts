import { env } from "../config/env";

/** Diferencia en minutos entre la zona horaria del negocio y UTC en un instante dado. */
export function tzOffsetMinutes(date: Date, tz = env.APP_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+m.year!, +m.month! - 1, +m.day!, +m.hour!, +m.minute!, +m.second!);
  return Math.round((asUtc - date.getTime()) / 60_000);
}

/** Instante UTC en que empieza el día "YYYY-MM-DD" en la zona del negocio. */
export function startOfDay(ymd: string) {
  const guess = new Date(`${ymd}T00:00:00Z`);
  return new Date(guess.getTime() - tzOffsetMinutes(guess) * 60_000);
}

/** Instante UTC en que termina el día "YYYY-MM-DD" en la zona del negocio. */
export const endOfDay = (ymd: string) => new Date(startOfDay(ymd).getTime() + 86_400_000 - 1);

/** Fecha de hoy ("YYYY-MM-DD") en la zona del negocio. */
export function today(tz = env.APP_TIMEZONE) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Suma días a una fecha "YYYY-MM-DD". */
export function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Suma meses a una fecha "YYYY-MM-DD" (ajusta al último día si el mes es más corto). */
export function addMonths(ymd: string, months: number) {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1, 12));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** "YYYY-MM" siguiente. */
export function nextPeriod(period: string) {
  return addMonths(`${period}-01`, 1).slice(0, 7);
}

/** Primer y último día del mes de una fecha "YYYY-MM-DD". */
export function monthRange(ymd: string) {
  const start = `${ymd.slice(0, 7)}-01`;
  return { start, end: addDays(addMonths(start, 1), -1) };
}
