import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { AUDIT_LABELS } from "@shared/audit";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { describeUA, formatDateTime } from "@/lib/format";

interface AuditItem {
  id: number; action: string; entityType: string | null; entityId: number | null; ip: string | null;
  userAgent: string | null; metadata: Record<string, unknown> | null; createdAt: string; userName: string | null;
}
interface AuditPage { items: AuditItem[]; total: number; page: number; pageSize: number }

const FILTERS = [
  { value: "", label: "Todas las acciones" },
  { value: "auth.", label: "Accesos y seguridad" },
  { value: "vault.", label: "Bóveda" },
  { value: "session.", label: "Sesiones" },
  { value: "user.", label: "Usuarios" },
];

const tone = (action: string) =>
  /failed|locked/.test(action) ? "bg-danger" : /vault\.reveal|backup|password|mfa/.test(action) ? "bg-warning" : action.endsWith("success") ? "bg-success" : "bg-sky";

export function AuditTab() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const params = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (action) params.set("action", action);
  if (from) params.set("from", from);
  if (to) params.set("to", to);

  const { data, isFetching } = useQuery({
    queryKey: ["audit", page, action, from, to],
    queryFn: () => api<AuditPage>(`/audit?${params}`),
    placeholderData: keepPreviousData,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const reset = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <select className={cn(inputClass, "appearance-none")} value={action} onChange={(e) => reset(setAction)(e.target.value)} aria-label="Filtrar por acción">
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
        <input type="date" className={cn(inputClass, "sm:w-44")} value={from} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="Desde" />
        <input type="date" className={cn(inputClass, "sm:w-44")} value={to} onChange={(e) => reset(setTo)(e.target.value)} aria-label="Hasta" />
      </div>

      <Card className={cn("overflow-hidden transition-opacity", isFetching && "opacity-70")}>
        {data?.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <ScrollText className="size-6 text-subtle" />
            <p className="text-[13px] text-muted">No hay eventos con esos filtros.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {data?.items.map((i) => (
              <li key={i.id} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6">
                <div className="flex min-w-0 items-start gap-3">
                  <span className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", tone(i.action))} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[13.5px]">
                      <span className="font-medium">{AUDIT_LABELS[i.action] ?? i.action}</span>
                      {i.entityType && <span className="text-subtle"> · {i.entityType} #{i.entityId}</span>}
                    </p>
                    <p className="truncate text-[12px] text-subtle">
                      {i.userName ?? "Sistema"} · <span className="num">{i.ip ?? "—"}</span> · {describeUA(i.userAgent)}
                      {i.metadata && Object.keys(i.metadata).length > 0 && (
                        <span className="num"> · {Object.entries(i.metadata).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" · ")}</span>
                      )}
                    </p>
                  </div>
                </div>
                <time className="pl-[18px] text-[12px] text-muted sm:pl-0 sm:text-right" dateTime={i.createdAt}>
                  {formatDateTime(i.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          <p className="text-[12.5px] text-muted">
            <span className="num">{data?.total ?? 0}</span> eventos
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior">
              <ChevronLeft className="size-4" />
            </Button>
            <span className="num text-[12.5px] text-muted">{page} / {pages}</span>
            <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Página siguiente">
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
