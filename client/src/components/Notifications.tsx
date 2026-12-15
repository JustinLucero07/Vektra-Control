import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { Popover } from "@/components/ui/Popover";
import { ReminderRow, type ReminderItem } from "@/features/reminders/RemindersPage";

const SEEN_KEY = "vk-seen-alerts";

/** Campana con los vencimientos de los próximos 7 días (y los vencidos). Las vistas se recuerdan por dispositivo. */
export function NotificationsBell({ align = "start" }: { align?: "start" | "end" }) {
  const { data } = useQuery({
    queryKey: ["reminders", "bell"],
    queryFn: () => api<ReminderItem[]>("/reminders?days=7"),
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  });
  const [seen, setSeen] = useState<string[]>(() => JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"));
  const items = useMemo(() => (data ?? []).filter((i) => i.daysLeft <= 7), [data]);
  const unread = items.filter((i) => !seen.includes(i.key)).length;

  const markAll = () => {
    const keys = items.map((i) => i.key);
    setSeen(keys);
    localStorage.setItem(SEEN_KEY, JSON.stringify(keys));
  };

  return (
    <Popover
      align={align}
      className="w-[min(380px,calc(100vw-2rem))] p-0"
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          className={cn("relative grid size-9 place-items-center rounded-lg text-subtle transition-colors hover:bg-surface-2 hover:text-fg", open && "bg-surface-2 text-fg")}
          aria-label={unread ? `Notificaciones: ${unread} sin leer` : "Notificaciones"}
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="num absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-[13.5px] font-semibold">Notificaciones</p>
            {unread > 0 && (
              <button onClick={markAll} className="inline-flex items-center gap-1 text-[12px] font-medium text-sky hover:text-cyan">
                <CheckCheck className="size-3.5" /> Marcar como leídas
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-subtle">Todo al día: nada vence en los próximos 7 días.</p>
          ) : (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto" onClick={close}>
              {items.map((i) => (
                <ReminderRow key={i.key} item={i} compact highlight={!seen.includes(i.key)} />
              ))}
            </ul>
          )}
          <Link to="/recordatorios" onClick={close} className="block border-t border-line px-4 py-2.5 text-center text-[12.5px] font-medium text-sky hover:text-cyan">
            Ver todos los recordatorios
          </Link>
        </div>
      )}
    </Popover>
  );
}
