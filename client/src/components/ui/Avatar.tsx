import { cn } from "@/lib/cn";

// Paleta armónica con la marca (cian → azul → violeta) y tonos de apoyo.
const HUES = [188, 199, 210, 221, 234, 250, 262, 160, 172, 280];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const initials = (name: string) =>
  name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

/** Avatar con iniciales y un color estable por nombre. */
export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const hue = HUES[hash(name) % HUES.length];
  const sizes = { sm: "size-7 text-[10.5px] rounded-lg", md: "size-9 text-[12px] rounded-xl", lg: "size-12 text-[15px] rounded-2xl" };
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center font-semibold tracking-wide", sizes[size], className)}
      style={{
        background: `color-mix(in oklab, hsl(${hue} 80% 55%) 16%, transparent)`,
        color: `hsl(${hue} 70% var(--avatar-l, 62%))`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, hsl(${hue} 80% 55%) 28%, transparent)`,
      }}
    >
      {initials(name)}
    </span>
  );
}
