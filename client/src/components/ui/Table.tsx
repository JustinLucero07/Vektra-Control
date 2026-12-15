import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right";
  /** No se muestra en la vista de tarjetas (celular). */
  hideOnMobile?: boolean;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  /** Contenido principal de la tarjeta en el celular. */
  mobileTitle: (row: T) => ReactNode;
  mobileAside?: (row: T) => ReactNode;
  footer?: ReactNode;
}

/** Tabla en escritorio que se convierte en lista de tarjetas en el celular. */
export function DataTable<T>({ rows, columns, rowKey, onRowClick, mobileTitle, mobileAside, footer }: Props<T>) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th key={c.key} className={cn("whitespace-nowrap px-4 py-3 text-[11.5px] font-medium uppercase tracking-wider text-subtle first:pl-5 last:pr-5", c.align === "right" && "text-right", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr
                key={rowKey(r)}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("transition-colors", onRowClick && "cursor-pointer hover:bg-surface-2/60")}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle first:pl-5 last:pr-5", c.align === "right" && "text-right", c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)}>
            <div
              role={onRowClick ? "button" : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(r) : undefined}
              className={cn("flex items-start gap-3 px-4 py-3.5", onRowClick && "active:bg-surface-2")}
            >
              <div className="min-w-0 flex-1 space-y-1">
                {mobileTitle(r)}
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                  {columns.filter((c) => !c.hideOnMobile).slice(1).map((c) => (
                    <span key={c.key} className="inline-flex items-center gap-1">{c.cell(r)}</span>
                  ))}
                </div>
              </div>
              {mobileAside && <div className="shrink-0 text-right">{mobileAside(r)}</div>}
            </div>
          </li>
        ))}
      </ul>
      {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
    </div>
  );
}
