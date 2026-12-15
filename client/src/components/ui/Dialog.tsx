import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Impide cerrar con Esc o clic afuera (p. ej. al mostrar códigos de respaldo). */
  persistent?: boolean;
}

const widths = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-xl" };

export function Dialog({ open, onClose, title, description, children, footer, size = "md", persistent }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  // Deslizar hacia abajo para cerrar (celular).
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const onTouchStart = (e: TouchEvent) => {
    if (persistent || window.innerWidth >= 640 || (panel.current?.scrollTop ?? 0) > 0) return;
    startY.current = e.touches[0]!.clientY;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.touches[0]!.clientY - startY.current));
  };
  const onTouchEnd = () => {
    if (startY.current === null) return;
    startY.current = null;
    if (dragY > 110) onClose();
    setDragY(0);
  };

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      // Enfoca el primer campo editable; si no hay, el propio diálogo (nunca un botón destructivo).
      const first = panel.current?.querySelector<HTMLElement>("[autofocus],input:not([type=hidden]):not([disabled]),textarea,select");
      (first ?? panel.current)?.focus();
    }, 30);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !persistent) onClose();
      if (e.key === "Tab" && panel.current) {
        const items = panel.current.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),textarea,select,[tabindex]:not([tabindex="-1"])',
        );
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open, onClose, persistent]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px] animate-fade-in"
        onClick={persistent ? undefined : onClose}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        tabIndex={-1}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : { transition: "transform 200ms ease" }}
        className={cn(
          "relative w-full animate-fade-up rounded-t-2xl border border-line bg-surface shadow-2xl shadow-black/60 focus:outline-none",
          "max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)] sm:rounded-2xl sm:pb-0",
          widths[size],
        )}
      >
        {!persistent && (
          <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} className="flex justify-center pb-1 pt-2.5 sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
        )}
        <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} className="flex items-start justify-between gap-4 px-5 pt-3 sm:pt-5">
          <div>
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
          </div>
          {!persistent && (
            <button
              data-close
              onClick={onClose}
              className="-m-1.5 grid size-8 place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg"
              aria-label="Cerrar"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
