import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTheme, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Automático", icon: Monitor },
];

/** Selector segmentado Claro / Oscuro / Automático. */
export function ThemeToggle({ withLabels, className }: { withLabels?: boolean; className?: string }) {
  const { pref, setPref } = useTheme();
  return (
    <div role="radiogroup" aria-label="Tema" className={cn("inline-flex rounded-lg border border-line bg-surface-2 p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={pref === value}
          title={label}
          onClick={() => setPref(value)}
          className={cn(
            "inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors",
            pref === value ? "bg-surface text-fg shadow-sm ring-1 ring-line" : "text-subtle hover:text-fg",
          )}
        >
          <Icon className="size-3.5" />
          {withLabels && label}
        </button>
      ))}
    </div>
  );
}

/** Botón compacto que alterna claro ↔ oscuro (barra superior del celular). */
export function ThemeQuickToggle() {
  const { resolved, setPref } = useTheme();
  const Icon = resolved === "dark" ? Sun : Moon;
  return (
    <button
      onClick={() => setPref(resolved === "dark" ? "light" : "dark")}
      className="grid size-9 place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg"
      aria-label={resolved === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
    >
      <Icon className="size-[18px]" />
    </button>
  );
}
