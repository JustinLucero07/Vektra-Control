import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  length?: number;
}

/** Entrada de código de 6 dígitos: avanza solo, acepta pegar y autocompletar de SMS/llavero. */
export function OtpInput({ value, onChange, onComplete, disabled, invalid, autoFocus, length = 6 }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  // Si se limpia el valor (p. ej. tras un código incorrecto), vuelve al primer casillero.
  useEffect(() => {
    if (value === "" && !disabled) refs.current[0]?.focus();
  }, [value, disabled]);

  const setAt = (i: number, d: string) => {
    const next = (value.slice(0, i) + d + value.slice(i + 1)).slice(0, length).replace(/\D/g, "");
    onChange(next);
    if (next.length === length) onComplete?.(next);
  };

  const handleInput = (i: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) return;
    if (clean.length > 1) return fill(clean, i);
    setAt(i, clean);
    refs.current[Math.min(i + 1, length - 1)]?.focus();
  };

  const fill = (text: string, start = 0) => {
    const next = (value.slice(0, start) + text).replace(/\D/g, "").slice(0, length);
    onChange(next);
    refs.current[Math.min(next.length, length - 1)]?.focus();
    if (next.length === length) onComplete?.(next);
  };

  const handleKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i]) onChange(value.slice(0, i) + value.slice(i + 1));
      else if (i > 0) {
        onChange(value.slice(0, i - 1) + value.slice(i));
        refs.current[i - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    fill(e.clipboardData.getData("text"));
  };

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="Código de verificación">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={length}
          aria-label={`Dígito ${i + 1}`}
          aria-invalid={invalid}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={cn(
            "num h-13 w-full min-w-0 rounded-xl border bg-surface-2 text-center text-xl font-medium text-fg caret-sky",
            "transition-[border-color,box-shadow,background-color] duration-150",
            "focus:border-sky focus:bg-surface-3 focus:outline-none focus:ring-4 focus:ring-sky/15",
            d ? "border-line-strong" : "border-line",
            invalid && "border-danger/70 focus:ring-danger/15",
            disabled && "opacity-60",
          )}
        />
      ))}
    </div>
  );
}
