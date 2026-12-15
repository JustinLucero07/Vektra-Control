import { useState } from "react";
import { AppWindow, Globe, LayoutTemplate, ShoppingBag, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

const TYPE_ICON = { web: Globe, tienda: ShoppingBag, app: AppWindow, landing: LayoutTemplate, otro: Sparkles } as const;

/** Ícono del proyecto: el favicon real de su web, o un ícono por tipo si no hay. */
export function ProjectIcon({ project, size = "md" }: { project: { id: number; type: keyof typeof TYPE_ICON; domain: string | null; url: string | null }; size?: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const Icon = TYPE_ICON[project.type] ?? Globe;
  const box = size === "sm" ? "size-7 rounded-lg" : "size-9 rounded-xl";
  const hasSite = !!(project.domain || project.url);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden border border-line bg-surface-2 text-subtle", box)}>
      {hasSite && !failed ? (
        <img
          src={`/api/projects/${project.id}/favicon`}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className={size === "sm" ? "size-4" : "size-5"}
        />
      ) : (
        <Icon className={size === "sm" ? "size-3.5" : "size-4"} strokeWidth={1.8} />
      )}
    </span>
  );
}
