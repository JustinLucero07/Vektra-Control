import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Bookmark, BookmarkPlus, CalendarRange, ChevronDown, DollarSign, SlidersHorizontal, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { DATE_PRESETS, rangeLabel } from "@/lib/dateRanges";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { FilterSelect, SearchInput } from "@/components/ui/Inputs";
import { inputClass } from "@/components/ui/Field";

export type FilterDef =
  | { type: "search"; key: string; placeholder: string }
  | { type: "select"; key: string; label: string; options: { value: string | number; label: string }[] }
  | { type: "daterange"; from: string; to: string; label: string }
  | { type: "amount"; min: string; max: string; label: string }
  | { type: "toggle"; key: string; label: string };

const keysOf = (defs: FilterDef[]) =>
  defs.flatMap((d) => (d.type === "daterange" ? [d.from, d.to] : d.type === "amount" ? [d.min, d.max] : [d.key]));

/** Filtros guardados en la URL (se pueden compartir o guardar en favoritos). */
export function useUrlFilters(defs: FilterDef[]) {
  const [params, setParams] = useSearchParams();
  const keys = keysOf(defs);
  const values: Record<string, string> = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? ""]));
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const reset = () => set(Object.fromEntries(keys.map((k) => [k, ""])));
  /** Query string solo con los filtros (para la API). */
  const query = new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString();
  return { values, set, reset, query };
}

interface Props {
  page: string;
  defs: FilterDef[];
  filters: ReturnType<typeof useUrlFilters>;
}

export function FilterBar({ page, defs, filters }: Props) {
  const { values, set, reset } = filters;
  const search = defs.find((d) => d.type === "search") as Extract<FilterDef, { type: "search" }> | undefined;
  const [q, setQ] = useState(search ? values[search.key] ?? "" : "");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Búsqueda con retardo para no recargar en cada tecla.
  useEffect(() => {
    if (!search) return;
    const t = setTimeout(() => {
      if ((values[search.key] ?? "") !== q) set({ [search.key]: q });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => {
    if (search) setQ(values[search.key] ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search && values[search.key]]);

  const chips = useMemo(() => {
    const out: { id: string; label: string; clear: Record<string, string> }[] = [];
    for (const d of defs) {
      if (d.type === "select" && values[d.key]) {
        const opt = d.options.find((o) => String(o.value) === values[d.key]);
        out.push({ id: d.key, label: `${d.label}: ${opt?.label ?? values[d.key]}`, clear: { [d.key]: "" } });
      } else if (d.type === "daterange" && (values[d.from] || values[d.to])) {
        out.push({ id: d.from, label: `${d.label}: ${rangeLabel(values[d.from], values[d.to])}`, clear: { [d.from]: "", [d.to]: "" } });
      } else if (d.type === "amount" && (values[d.min] || values[d.max])) {
        const t = values[d.min] && values[d.max] ? `$${values[d.min]} – $${values[d.max]}` : values[d.min] ? `≥ $${values[d.min]}` : `≤ $${values[d.max]}`;
        out.push({ id: d.min, label: `${d.label}: ${t}`, clear: { [d.min]: "", [d.max]: "" } });
      } else if (d.type === "toggle" && values[d.key]) {
        out.push({ id: d.key, label: d.label, clear: { [d.key]: "" } });
      } else if (d.type === "search" && values[d.key]) {
        out.push({ id: d.key, label: `“${values[d.key]}”`, clear: { [d.key]: "" } });
      }
    }
    return out;
  }, [defs, values]);

  return (
    <div className="mb-5 space-y-3">
      <div className="space-y-2.5">
        <div className="flex gap-2">
          {search && <SearchInput value={q} onChange={setQ} placeholder={search.placeholder} className="min-w-0 flex-1" />}
          {/* En el celular los filtros se pliegan detrás de este botón */}
          <button
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            className={cn(inputClass, "inline-flex !w-auto shrink-0 items-center gap-2 sm:hidden", mobileOpen && "border-sky/40")}
          >
            <SlidersHorizontal className="size-4 text-subtle" />
            Filtros{chips.filter((c) => c.id !== search?.key).length > 0 && <span className="num grid size-5 place-items-center rounded-full bg-sky text-[11px] text-white">{chips.filter((c) => c.id !== search?.key).length}</span>}
          </button>
        </div>
        <div className={cn("flex-wrap gap-2", mobileOpen ? "flex" : "hidden sm:flex")}>
          {defs.map((d) => {
            if (d.type === "select")
              return <FilterSelect key={d.key} label={`${d.label}: todos`} value={values[d.key] ?? ""} onChange={(v) => set({ [d.key]: v })} options={d.options} className="w-full sm:w-auto sm:min-w-[170px]" />;
            if (d.type === "daterange") return <DateRangeButton key={d.from} def={d} values={values} set={set} />;
            if (d.type === "amount") return <AmountButton key={d.min} def={d} values={values} set={set} />;
            if (d.type === "toggle")
              return (
                <button
                  key={d.key}
                  onClick={() => set({ [d.key]: values[d.key] ? "" : "1" })}
                  aria-pressed={!!values[d.key]}
                  className={cn("h-10 rounded-[10px] border px-3.5 text-[13px] font-medium transition-colors", values[d.key] ? "border-sky/40 bg-sky/10 text-sky" : "border-line bg-surface-2 text-muted hover:text-fg")}
                >
                  {d.label}
                </button>
              );
            return null;
          })}
          <SavedFilters page={page} />
        </div>
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 animate-fade-in">
          {chips.map((c) => (
            <span key={c.id} className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-1 text-[12px] text-fg">
              {c.label}
              <button onClick={() => set(c.clear)} className="grid size-5 place-items-center rounded-full text-subtle hover:bg-surface-3 hover:text-fg" aria-label={`Quitar filtro ${c.label}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          <button onClick={() => { reset(); setQ(""); }} className="ml-1 text-[12px] font-medium text-sky hover:text-cyan">Limpiar todo</button>
        </div>
      )}
    </div>
  );
}

function DateRangeButton({ def, values, set }: { def: Extract<FilterDef, { type: "daterange" }>; values: Record<string, string>; set: (p: Record<string, string>) => void }) {
  const from = values[def.from] ?? "";
  const to = values[def.to] ?? "";
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  useEffect(() => { setF(from); setT(to); }, [from, to]);
  return (
    <Popover
      className="w-[300px]"
      trigger={({ toggle }) => (
        <button onClick={toggle} className={cn(inputClass, "inline-flex w-full items-center gap-2 sm:w-auto", (from || to) && "border-sky/40")}>
          <CalendarRange className="size-4 text-subtle" />
          <span className="truncate">{rangeLabel(from, to)}</span>
          <ChevronDown className="ml-auto size-4 text-subtle" />
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="grid grid-cols-2 gap-1">
            {DATE_PRESETS.map((p) => {
              const r = p.range();
              return (
                <MenuItem key={p.id} active={r.from === from && r.to === to} onClick={() => { set({ [def.from]: r.from, [def.to]: r.to }); close(); }}>
                  {p.label}
                </MenuItem>
              );
            })}
            <MenuItem active={!from && !to} onClick={() => { set({ [def.from]: "", [def.to]: "" }); close(); }}>Todas</MenuItem>
          </div>
          <div className="mt-1.5 space-y-2 border-t border-line p-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-subtle">Personalizado</p>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={f} onChange={(e) => setF(e.target.value)} className={cn(inputClass, "h-9 px-2 text-[12.5px]")} aria-label="Desde" />
              <input type="date" value={t} onChange={(e) => setT(e.target.value)} className={cn(inputClass, "h-9 px-2 text-[12.5px]")} aria-label="Hasta" />
            </div>
            <button
              disabled={!!f && !!t && f > t}
              onClick={() => { set({ [def.from]: f, [def.to]: t }); close(); }}
              className="h-8 w-full rounded-lg bg-blue text-[12.5px] font-medium text-white hover:bg-blue-hover disabled:opacity-50"
            >
              Aplicar
            </button>
          </div>
        </div>
      )}
    </Popover>
  );
}

function AmountButton({ def, values, set }: { def: Extract<FilterDef, { type: "amount" }>; values: Record<string, string>; set: (p: Record<string, string>) => void }) {
  const [min, setMin] = useState(values[def.min] ?? "");
  const [max, setMax] = useState(values[def.max] ?? "");
  const active = values[def.min] || values[def.max];
  return (
    <Popover
      className="w-[240px] p-3"
      trigger={({ toggle }) => (
        <button onClick={() => { setMin(values[def.min] ?? ""); setMax(values[def.max] ?? ""); toggle(); }} className={cn(inputClass, "inline-flex w-full items-center gap-2 sm:w-auto", active && "border-sky/40")}>
          <DollarSign className="size-4 text-subtle" /> {def.label}
          <ChevronDown className="ml-auto size-4 text-subtle" />
        </button>
      )}
    >
      {(close) => (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); set({ [def.min]: min, [def.max]: max }); close(); }}>
          <div className="grid grid-cols-2 gap-2">
            <input inputMode="decimal" placeholder="Mínimo" value={min} onChange={(e) => setMin(e.target.value.replace(/[^\d.]/g, ""))} className={cn(inputClass, "h-9 text-[13px]")} aria-label="Monto mínimo" />
            <input inputMode="decimal" placeholder="Máximo" value={max} onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} className={cn(inputClass, "h-9 text-[13px]")} aria-label="Monto máximo" />
          </div>
          <button type="submit" className="h-8 w-full rounded-lg bg-blue text-[12.5px] font-medium text-white hover:bg-blue-hover">Aplicar</button>
        </form>
      )}
    </Popover>
  );
}

interface Saved { name: string; qs: string }

/** Combinaciones de filtros guardadas con un nombre (en este dispositivo). */
function SavedFilters({ page }: { page: string }) {
  const storageKey = `vk-filters:${page}`;
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<Saved[]>(() => JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
  const [name, setName] = useState("");
  const persist = (next: Saved[]) => {
    setItems(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const current = (() => {
    const p = new URLSearchParams(params);
    ["id", "nuevo", "tab"].forEach((k) => p.delete(k));
    return p.toString();
  })();
  return (
    <Popover
      align="end"
      className="w-[260px]"
      trigger={({ toggle }) => (
        <button onClick={toggle} className={cn(inputClass, "inline-flex !w-auto items-center gap-2")} title="Filtros guardados" aria-label="Filtros guardados">
          <Bookmark className="size-4 text-subtle" />
          <span className="hidden xl:inline">Guardados</span>
        </button>
      )}
    >
      {(close) => (
        <div>
          {items.length === 0 && <p className="px-2.5 py-2 text-[12.5px] text-subtle">Aún no tienes filtros guardados.</p>}
          {items.map((it, i) => (
            <div key={it.name} className="group flex items-center">
              <MenuItem active={it.qs === current} onClick={() => { const p = new URLSearchParams(it.qs); const tab = params.get("tab"); if (tab) p.set("tab", tab); setParams(p, { replace: true }); close(); }}>
                {it.name}
              </MenuItem>
              <button onClick={() => persist(items.filter((_, j) => j !== i))} className="grid size-7 shrink-0 place-items-center rounded-md text-subtle opacity-60 hover:text-danger group-hover:opacity-100" aria-label={`Borrar ${it.name}`}>
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          <form
            className="mt-1.5 flex gap-1.5 border-t border-line p-1.5 pt-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !current) return;
              persist([...items.filter((x) => x.name !== name.trim()), { name: name.trim(), qs: current }]);
              setName("");
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={current ? "Nombre del filtro" : "Aplica filtros primero"} disabled={!current} className={cn(inputClass, "h-8 text-[12.5px]")} />
            <button type="submit" disabled={!current || !name.trim()} className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue text-white disabled:opacity-40" aria-label="Guardar filtro">
              <BookmarkPlus className="size-4" />
            </button>
          </form>
        </div>
      )}
    </Popover>
  );
}
