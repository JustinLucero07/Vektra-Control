import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Popover } from "./Popover";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right";
  /** No se muestra en la vista de tarjetas (celular). */
  hideOnMobile?: boolean;
  /** Valor para ordenar (si existe, la columna es ordenable). */
  sortValue?: (row: T) => string | number | null | undefined;
  /** Contenido de la fila de totales para esta columna. */
  total?: (rows: T[]) => ReactNode;
  /** Oculta por defecto (el usuario puede mostrarla). */
  defaultHidden?: boolean;
  /** Etiqueta para el menú de columnas (si el header no es texto). */
  label?: string;
}

type Key = string | number;

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => Key;
  onRowClick?: (row: T) => void;
  mobileTitle: (row: T) => ReactNode;
  mobileAside?: (row: T) => ReactNode;
  footer?: ReactNode;
  /** Identificador para recordar columnas visibles y orden. */
  tableId?: string;
  initialSort?: { key: string; dir: "asc" | "desc" };
  selectable?: boolean;
  selected?: Set<Key>;
  onSelectedChange?: (s: Set<Key>) => void;
  /** Acciones para las filas seleccionadas (barra superior). */
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
}

const load = <V,>(k: string, fb: V): V => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as V) : fb;
  } catch {
    return fb;
  }
};

/** Tabla en escritorio / tarjetas en el celular, con orden, columnas visibles, selección y totales. */
export function DataTable<T>({
  rows, columns, rowKey, onRowClick, mobileTitle, mobileAside, footer, tableId, initialSort, selectable, selected, onSelectedChange, bulkActions,
}: Props<T>) {
  const [sort, setSort] = useState(() => (tableId ? load(`vk-sort:${tableId}`, initialSort) : initialSort));
  const [hidden, setHidden] = useState<string[]>(() =>
    tableId ? load(`vk-cols:${tableId}`, columns.filter((c) => c.defaultHidden).map((c) => c.key)) : columns.filter((c) => c.defaultHidden).map((c) => c.key),
  );
  useEffect(() => {
    if (tableId) localStorage.setItem(`vk-sort:${tableId}`, JSON.stringify(sort ?? null));
  }, [sort, tableId]);
  useEffect(() => {
    if (tableId) localStorage.setItem(`vk-cols:${tableId}`, JSON.stringify(hidden));
  }, [hidden, tableId]);

  const visible = columns.filter((c, i) => i === 0 || !hidden.includes(c.key));
  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const dir = sort!.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es", { numeric: true })) * dir;
    });
  }, [rows, columns, sort]);

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : undefined));

  const sel = selected ?? new Set<Key>();
  const allSelected = rows.length > 0 && rows.every((r) => sel.has(rowKey(r)));
  const toggleRow = (k: Key) => {
    const n = new Set(sel);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    onSelectedChange?.(n);
  };
  const toggleAll = () => onSelectedChange?.(allSelected ? new Set() : new Set(rows.map(rowKey)));
  const selectedRows = rows.filter((r) => sel.has(rowKey(r)));
  const hasTotals = visible.some((c) => c.total);

  const checkbox = (checked: boolean, onChange: () => void, label: string) => (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={label}
      className="size-4 cursor-pointer accent-[var(--color-blue)]"
    />
  );

  return (
    <div className="space-y-2">
      {(tableId || (selectable && selectedRows.length > 0)) && (
        <div className="flex min-h-9 items-center justify-between gap-3">
          {selectable && selectedRows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 animate-fade-in">
              <span className="text-[13px] font-medium">
                <span className="num">{selectedRows.length}</span> seleccionado{selectedRows.length === 1 ? "" : "s"}
              </span>
              {bulkActions?.(selectedRows, () => onSelectedChange?.(new Set()))}
              <button onClick={() => onSelectedChange?.(new Set())} className="text-[12.5px] text-muted hover:text-fg">Quitar selección</button>
            </div>
          ) : (
            <p className="text-[12.5px] text-muted"><span className="num">{rows.length}</span> resultado{rows.length === 1 ? "" : "s"}</p>
          )}
          {tableId && (
            <Popover
              align="end"
              trigger={({ toggle }) => (
                <button onClick={toggle} className="hidden h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[12.5px] text-muted hover:text-fg md:inline-flex">
                  <Columns3 className="size-3.5" /> Columnas
                </button>
              )}
            >
              <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle">Columnas visibles</p>
              {columns.slice(1).map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] hover:bg-surface-2">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(c.key)}
                    onChange={() => setHidden((h) => (h.includes(c.key) ? h.filter((x) => x !== c.key) : [...h, c.key]))}
                    className="size-4 accent-[var(--color-blue)]"
                  />
                  {c.label ?? (typeof c.header === "string" ? c.header : c.key)}
                </label>
              ))}
            </Popover>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line">
                {selectable && <th className="w-10 pl-5">{checkbox(allSelected, toggleAll, "Seleccionar todo")}</th>}
                {visible.map((c) => {
                  const active = sort?.key === c.key;
                  const Icon = !active ? ArrowUpDown : sort!.dir === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={c.key}
                      aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                      className={cn("whitespace-nowrap px-4 py-3 text-[11.5px] font-medium uppercase tracking-wider text-subtle first:pl-5 last:pr-5", c.align === "right" && "text-right", c.className)}
                    >
                      {c.sortValue ? (
                        <button onClick={() => toggleSort(c.key)} className={cn("group inline-flex items-center gap-1 uppercase tracking-wider hover:text-fg", active && "text-fg", c.align === "right" && "flex-row-reverse")}>
                          {c.header}
                          <Icon className={cn("size-3", active ? "opacity-100" : "opacity-0 group-hover:opacity-60")} />
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((r) => {
                const k = rowKey(r);
                return (
                  <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn("transition-colors", onRowClick && "cursor-pointer hover:bg-surface-2/60", sel.has(k) && "bg-sky/[0.05]")}>
                    {selectable && <td className="w-10 pl-5">{checkbox(sel.has(k), () => toggleRow(k), "Seleccionar fila")}</td>}
                    {visible.map((c) => (
                      <td key={c.key} className={cn("px-4 py-3 align-middle first:pl-5 last:pr-5", c.align === "right" && "text-right", c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {hasTotals && rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-line-strong bg-surface-2/60 font-medium">
                  {selectable && <td />}
                  {visible.map((c, i) => (
                    <td key={c.key} className={cn("px-4 py-3 first:pl-5 last:pr-5", c.align === "right" && "text-right")}>
                      {c.total ? c.total(rows) : i === 0 ? <span className="text-[12px] uppercase tracking-wider text-subtle">Total</span> : null}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <ul className="divide-y divide-line md:hidden">
          {sorted.map((r) => {
            const k = rowKey(r);
            return (
              <li key={k} className={cn(sel.has(k) && "bg-sky/[0.05]")}>
                <div
                  role={onRowClick ? "button" : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(r) : undefined}
                  className={cn("flex items-start gap-3 px-4 py-3.5", onRowClick && "active:bg-surface-2")}
                >
                  {selectable && <div className="pt-0.5">{checkbox(sel.has(k), () => toggleRow(k), "Seleccionar")}</div>}
                  <div className="min-w-0 flex-1 space-y-1">
                    {mobileTitle(r)}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                      {visible.filter((c) => !c.hideOnMobile).slice(1).map((c) => (
                        <span key={c.key} className="inline-flex items-center gap-1">{c.cell(r)}</span>
                      ))}
                    </div>
                  </div>
                  {mobileAside && <div className="shrink-0 text-right">{mobileAside(r)}</div>}
                </div>
              </li>
            );
          })}
        </ul>
        {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
