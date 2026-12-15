import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";

export function Wordmark({ className, forceLight }: { className?: string; forceLight?: boolean }) {
  const { resolved } = useTheme();
  const light = forceLight || resolved === "light";
  return (
    <img
      src={light ? "/brand/vektra-wordmark-color-light.png" : "/brand/vektra-wordmark-color.png"}
      alt="Vektra Systems"
      className={cn("h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}

export function Isotipo({ className }: { className?: string }) {
  return (
    <img
      src="/brand/vektra-isotipo-color.png"
      alt="Vektra"
      className={cn("h-8 w-auto select-none", className)}
      draggable={false}
    />
  );
}
