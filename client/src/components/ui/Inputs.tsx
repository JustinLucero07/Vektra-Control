import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputClass } from "./Field";

function Label({ htmlFor, children, optional }: { htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-[13px] font-medium text-fg/90">
      {children}
      {optional && <span className="ml-1 font-normal text-subtle">(opcional)</span>}
    </label>
  );
}
const ErrorText = ({ id, children }: { id: string; children?: string }) =>
  children ? <p id={id} className="text-[12.5px] text-danger animate-fade-in">{children}</p> : null;

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  optional?: boolean;
  placeholder?: string;
  options: { value: string | number; label: string }[];
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, error, optional, placeholder, options, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={sid} optional={optional}>{label}</Label>
      <div className="relative">
        <select ref={ref} id={sid} aria-invalid={!!error} className={cn(inputClass, "appearance-none pr-9")} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      </div>
      <ErrorText id={`${sid}-err`}>{error}</ErrorText>
    </div>
  );
});

interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  optional?: boolean;
}
export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(function TextareaField(
  { label, error, optional, className, id, rows = 3, ...rest },
  ref,
) {
  const auto = useId();
  const tid = id ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={tid} optional={optional}>{label}</Label>
      <textarea ref={ref} id={tid} rows={rows} aria-invalid={!!error} className={cn(inputClass, "h-auto resize-y py-2.5 leading-relaxed")} {...rest} />
      <ErrorText id={`${tid}-err`}>{error}</ErrorText>
    </div>
  );
});

export function SearchInput({ value, onChange, placeholder = "Buscar…", className, autoFocus }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label={placeholder}
        className={cn(inputClass, "pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden")}
      />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-subtle hover:text-fg" aria-label="Limpiar búsqueda">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** Select compacto para barras de filtros. */
export function FilterSelect({ value, onChange, options, label, className }: {
  value: string; onChange: (v: string) => void; options: { value: string | number; label: string }[]; label: string; className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={cn(inputClass, "appearance-none pr-9", !value && "text-muted")}>
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
    </div>
  );
}

export function Checkbox({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-blue)]" />
      <span>
        <span className="block text-[13px] font-medium">{label}</span>
        {description && <span className="block text-[12.5px] text-muted">{description}</span>}
      </span>
    </label>
  );
}
