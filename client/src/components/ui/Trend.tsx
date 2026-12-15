import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Variación porcentual (▲ 12 %). `inverse` = subir es malo (p. ej. gastos). */
export function Trend({ value, inverse, label, className }: { value: number | null | undefined; inverse?: boolean; label?: string; className?: string }) {
  if (value === undefined) return null;
  if (value === null) return <span className={cn("text-[11.5px] text-subtle", className)}>sin datos previos{label ? ` · ${label}` : ""}</span>;
  const up = value > 0;
  const flat = Math.abs(value) < 0.05;
  const good = flat ? null : inverse ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11.5px]", className)}>
      <span className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium", good === null ? "bg-surface-3 text-muted" : good ? "bg-success/10 text-success" : "bg-danger/10 text-danger")}>
        <Icon className="size-3" />
        <span className="num">{Math.abs(value).toFixed(1)}%</span>
      </span>
      {label && <span className="text-subtle">{label}</span>}
    </span>
  );
}
