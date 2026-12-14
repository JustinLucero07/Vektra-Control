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
