import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api, errorMessage } from "@/lib/api";
import { describeUA, formatDateTime, isMobileUA, timeAgo } from "@/lib/format";

interface SessionRow { id: string; ip: string | null; userAgent: string | null; createdAt: string; lastActivityAt: string; mfaVerified: boolean; current: boolean }

export function SessionsTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["sessions"], queryFn: () => api<SessionRow[]>("/settings/sessions") });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/settings/sessions/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Sesión cerrada");
      qc.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const revokeAll = useMutation({
    mutationFn: () => api("/settings/sessions/revoke-others", { method: "POST", body: {} }),
    onSuccess: () => {
      toast.success("Se cerraron las demás sesiones");
      qc.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const others = data?.filter((s) => !s.current).length ?? 0;

  return (
    <Card className="max-w-3xl">
      <CardHeader
        title="Sesiones activas"
        description="Dispositivos con acceso a tu cuenta en este momento."
        action={
          others > 0 && (
            <Button variant="danger" size="sm" onClick={() => revokeAll.mutate()} loading={revokeAll.isPending}>
              Cerrar las demás
            </Button>
          )
        }
      />
      <ul className="divide-y divide-line">
        {isLoading && <li className="px-5 py-8 text-center text-[13px] text-subtle">Cargando…</li>}
        {data?.map((s) => {
          const Icon = isMobileUA(s.userAgent) ? Smartphone : Monitor;
          return (
            <li key={s.id} className="flex items-center gap-4 px-5 py-4">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-muted">
                <Icon className="size-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13.5px] font-medium">{describeUA(s.userAgent)}</p>
                  {s.current && <Badge tone="success" dot>Esta sesión</Badge>}
                  {!s.mfaVerified && <Badge tone="warning">2FA pendiente</Badge>}
                </div>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  <span className="num">{s.ip ?? "—"}</span> · activa {timeAgo(s.lastActivityAt)} · inició {formatDateTime(s.createdAt)}
                </p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" onClick={() => revoke.mutate(s.id)} disabled={revoke.isPending}>
                  Cerrar
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
