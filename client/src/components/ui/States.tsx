import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Partículas en forma de "V" (como el isotipo) con el ícono del módulo al centro. */
function BrandIllustration({ icon: Icon }: { icon: LucideIcon }) {
  // Rejilla de puntos que dibuja una V; el tamaño crece hacia el centro, como en el logo.
  const dots: { x: number; y: number; r: number; o: number }[] = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 9; col++) {
      const x = 14 + col * 17 + (row % 2) * 8;
      const y = 12 + row * 15;
      const vDist = Math.abs(Math.abs(x - 84) * 0.62 - (y - 4)); // distancia a los brazos de la V
      if (vDist > 26) continue;
      dots.push({ x, y, r: 1.4 + (1 - vDist / 26) * 2.6, o: 0.25 + (1 - vDist / 26) * 0.75 });
    }
  }
  return (
    <div className="relative h-[104px] w-[168px]">
      <svg viewBox="0 0 168 104" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="vk-empty" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-cyan)" />
            <stop offset="55%" stopColor="var(--color-sky)" />
            <stop offset="100%" stopColor="var(--color-blue)" />
          </linearGradient>
        </defs>
        {dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="url(#vk-empty)" opacity={d.o * 0.55} />
        ))}
      </svg>
      <div className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border border-line bg-surface text-sky shadow-lg shadow-black/10">
        <Icon className="size-5" strokeWidth={1.8} />
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }: {
  icon: LucideIcon; title: string; description?: string; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center animate-fade-in", className)}>
      <BrandIllustration icon={Icon} />
      <h3 className="mt-3 text-[15px] font-semibold">{title}</h3>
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
