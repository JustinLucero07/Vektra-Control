import { Badge } from "@/components/ui/Badge";
import { CLIENT_STATUS, INVOICE_STATUS, LICENSE_STATUS, PROJECT_STATUS, APP_STATUS } from "@shared/enums";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger";

const INVOICE_TONE: Record<string, Tone> = { pendiente: "brand", parcial: "warning", pagado: "success", vencido: "danger", anulado: "neutral" };
const PROJECT_TONE: Record<string, Tone> = { en_desarrollo: "brand", entregado: "success", mantenimiento: "success", pausado: "neutral" };
const LICENSE_TONE: Record<string, Tone> = { activa: "success", suspendida: "warning", revocada: "danger", vencida: "danger" };
const APP_TONE: Record<string, Tone> = { activa: "success", beta: "brand", descontinuada: "neutral" };

export const InvoiceStatus = ({ s }: { s: string }) => <Badge tone={INVOICE_TONE[s]} dot>{INVOICE_STATUS.names[s as keyof typeof INVOICE_STATUS.names]}</Badge>;
export const ProjectStatus = ({ s }: { s: string }) => <Badge tone={PROJECT_TONE[s]} dot>{PROJECT_STATUS.names[s as keyof typeof PROJECT_STATUS.names]}</Badge>;
export const LicenseStatus = ({ s }: { s: string }) => <Badge tone={LICENSE_TONE[s]} dot>{LICENSE_STATUS.names[s as keyof typeof LICENSE_STATUS.names]}</Badge>;
export const AppStatus = ({ s }: { s: string }) => <Badge tone={APP_TONE[s]}>{APP_STATUS.names[s as keyof typeof APP_STATUS.names]}</Badge>;
export const ClientStatus = ({ s }: { s: string }) => <Badge tone={s === "activo" ? "success" : "neutral"} dot>{CLIENT_STATUS.names[s as keyof typeof CLIENT_STATUS.names]}</Badge>;

/** Días hasta una fecha "YYYY-MM-DD" en la zona del negocio. */
export function daysUntil(ymd: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
  return Math.round((Date.parse(`${ymd}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}

export function daysLabel(d: number) {
  if (d < 0) return `venció hace ${-d} día${d === -1 ? "" : "s"}`;
  if (d === 0) return "vence hoy";
  if (d === 1) return "vence mañana";
  return `en ${d} días`;
}

/** Fecha con color según cercanía (para renovaciones). */
export function DueDate({ date, warnDays = 30 }: { date: string | null; warnDays?: number }) {
  if (!date) return <span className="text-subtle">—</span>;
  const d = daysUntil(date);
  const cls = d < 0 ? "text-danger" : d <= 7 ? "text-warning" : d <= warnDays ? "text-sky" : "text-muted";
  return (
    <span className={`num whitespace-nowrap text-[12.5px] ${cls}`} title={daysLabel(d)}>
      {new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`))}
    </span>
  );
}

export const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
export const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
