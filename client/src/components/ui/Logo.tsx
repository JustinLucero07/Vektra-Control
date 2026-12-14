import { cn } from "@/lib/cn";

export function Wordmark({ className }: { className?: string }) {
  return (
    <img
      src="/brand/vektra-wordmark-color.png"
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
