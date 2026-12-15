const TZ = "America/Guayaquil";

const dateTimeFmt = new Intl.DateTimeFormat("es-EC", {
  timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const dateFmt = new Intl.DateTimeFormat("es-EC", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
// Formato habitual en Ecuador para dólares: $1,545.00
const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

export const formatDateTime = (v: string | Date) => dateTimeFmt.format(new Date(v));
export const formatDate = (v: string | Date) =>
  dateFmt.format(typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v));
export const formatUSD = (v: number | string) => usdFmt.format(Number(v));

export function timeAgo(v: string | Date) {
  const diff = (new Date(v).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "hace un momento";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

/** "Chrome en Windows" a partir del user-agent. */
export function describeUA(ua?: string | null) {
  if (!ua) return "Dispositivo desconocido";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /curl|node|undici/i.test(ua) ? "Script" : "Navegador";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} en ${os}` : browser;
}
export const isMobileUA = (ua?: string | null) => !!ua && /iPhone|iPad|Android|Mobile/.test(ua);
