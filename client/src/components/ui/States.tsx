import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function EmptyState({ icon: Icon, title, description, action, className }: {
  icon: LucideIcon; title: string; description?: string; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center", className)}>
      <div className="grid size-11 place-items-center rounded-xl border border-line bg-surface text-subtle">
        <Icon className="size-5" strokeWidth={1.8} />
      </div>
      <h3 className="mt-4 text-[14.5px] font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-0">
          <div className="h-3.5 w-1/3 animate-pulse rounded bg-surface-3" />
          <div className="h-3.5 w-1/5 animate-pulse rounded bg-surface-2" />
          <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon: Icon }: {
  label: string; value: ReactNode; hint?: ReactNode; tone?: "success" | "warning" | "danger" | "brand"; icon?: LucideIcon;
}) {
  const toneCls = { success: "text-success", warning: "text-warning", danger: "text-danger", brand: "text-sky" };
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow text-[10.5px]">{label}</p>
        {Icon && <Icon className={cn("size-4", tone ? toneCls[tone] : "text-subtle")} strokeWidth={1.8} />}
      </div>
      <p className={cn("num mt-2.5 text-[20px] font-medium tracking-tight sm:text-[24px]", tone && tone !== "brand" && toneCls[tone])}>{value}</p>
      {hint && <p className="mt-1 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}
