import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, BellPlus, CornerDownLeft, FolderKanban, FolderPlus, KeyRound, LogOut, Moon, Package, Plus, Receipt, Search, Sun, UserPlus, Users, Wallet,
  type LucideIcon,
} from "lucide-react";
import { INVOICE_STATUS, VAULT_TYPES } from "@shared/enums";
import { api } from "@/lib/api";
import { useLogout, useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatUSD } from "@/lib/format";
import { ALL_ITEMS } from "@/lib/nav";
import { useTheme } from "@/lib/theme";

interface Item { id: string; group: string; label: string; sub?: string; icon: LucideIcon; run: () => void; keywords?: string }
interface SearchResult {
  clients: { id: number; name: string; company: string | null; idNumber: string | null }[];
  projects: { id: number; name: string; domain: string | null; clientName: string }[];
  invoices: { id: number; number: string; concept: string; status: string; amount: string; clientName: string }[];
  vault: { id: number; title: string; type: keyof typeof VAULT_TYPES.names; username: string | null; clientName: string | null }[];
  apps: { id: number; name: string; version: string | null }[];
}

const Ctx = createContext<{ open: () => void } | null>(null);
export const useCommandPalette = () => useContext(Ctx)!;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Buscador global y lanzador de acciones: Ctrl+K (⌘K en Mac) o "/". */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? "") || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const value = useMemo(() => ({ open: () => setOpen(true) }), []);
  return (
    <Ctx.Provider value={value}>
      {children}
      {open && <Palette onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useUser();
  const logout = useLogout();
  const { resolved, setPref } = useTheme();
  const isAdmin = user.role === "admin";
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 180);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api<SearchResult>(`/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
    staleTime: 15_000,
  });

  const go = useCallback((to: string) => () => {
    onClose();
    navigate(to);
  }, [navigate, onClose]);

  const items = useMemo(() => {
    const actions: Item[] = [
      ...(isAdmin ? [{ id: "a-cobro", group: "Acciones", label: "Nuevo cobro", icon: Receipt, run: go("/cobros?nuevo=1"), keywords: "factura cobrar" }] : []),
      { id: "a-pago", group: "Acciones", label: "Registrar un pago", sub: "Elige el cobro pendiente", icon: Wallet, run: go("/cobros?status=abiertos"), keywords: "abono pago cobro" },
      ...(isAdmin ? [{ id: "a-gasto", group: "Acciones", label: "Registrar gasto", icon: Wallet, run: go("/gastos?nuevo=1"), keywords: "gasto compra" }] : []),
      { id: "a-cliente", group: "Acciones", label: "Nuevo cliente", icon: UserPlus, run: go("/clientes?nuevo=1") },
      { id: "a-proyecto", group: "Acciones", label: "Nuevo proyecto", icon: FolderPlus, run: go("/proyectos?nuevo=1"), keywords: "web sitio" },
      ...(isAdmin ? [{ id: "a-acceso", group: "Acciones", label: "Nuevo acceso en la bóveda", icon: KeyRound, run: go("/boveda?nuevo=1"), keywords: "contraseña credencial" }] : []),
      { id: "a-recordatorio", group: "Acciones", label: "Nuevo recordatorio", icon: BellPlus, run: go("/recordatorios?nuevo=1") },
      { id: "a-tema", group: "Acciones", label: resolved === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro", icon: resolved === "dark" ? Sun : Moon, run: () => { setPref(resolved === "dark" ? "light" : "dark"); onClose(); }, keywords: "tema apariencia" },
      { id: "a-salir", group: "Acciones", label: "Cerrar sesión", icon: LogOut, run: async () => { onClose(); await logout(); navigate("/login", { replace: true }); } },
    ];
    const pages: Item[] = ALL_ITEMS.filter((i) => !i.adminOnly || isAdmin).map((i) => ({ id: `p-${i.to}`, group: "Ir a", label: i.label, icon: i.icon, run: go(i.to) }));
    const nq = norm(q.trim());
    const match = (it: Item) => !nq || norm(`${it.label} ${it.sub ?? ""} ${it.keywords ?? ""}`).includes(nq);

    const results: Item[] = [];
    if (data && debounced.length >= 2) {
      data.clients.forEach((c) => results.push({ id: `c-${c.id}`, group: "Clientes", label: c.name, sub: [c.company, c.idNumber].filter(Boolean).join(" · "), icon: Users, run: go(`/clientes/${c.id}`) }));
      data.projects.forEach((p) => results.push({ id: `pr-${p.id}`, group: "Proyectos", label: p.name, sub: [p.clientName, p.domain].filter(Boolean).join(" · "), icon: FolderKanban, run: go(`/proyectos?id=${p.id}`) }));
      data.invoices.forEach((i) => results.push({ id: `i-${i.id}`, group: "Cobros", label: `${i.number} · ${i.concept}`, sub: `${i.clientName} · ${formatUSD(i.amount)} · ${INVOICE_STATUS.names[i.status as keyof typeof INVOICE_STATUS.names]}`, icon: Receipt, run: go(`/cobros?id=${i.id}`) }));
      data.vault.forEach((v) => results.push({ id: `v-${v.id}`, group: "Bóveda", label: v.title, sub: [VAULT_TYPES.names[v.type], v.clientName, v.username].filter(Boolean).join(" · "), icon: KeyRound, run: go(`/boveda?q=${encodeURIComponent(v.title)}`) }));
      data.apps.forEach((a) => results.push({ id: `ap-${a.id}`, group: "Apps", label: a.name, sub: a.version ? `v${a.version}` : undefined, icon: Package, run: go("/apps") }));
    }
    return [...results, ...actions.filter(match), ...pages.filter(match)];
  }, [data, debounced, q, isAdmin, go, resolved, setPref, onClose, logout, navigate]);

  useEffect(() => setActive(0), [q, data]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); items[active]?.run(); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  let lastGroup = "";
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-3 pt-[10vh] sm:p-4 sm:pt-[14vh]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Buscar y acciones" className="relative w-full max-w-[600px] animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl shadow-black/50">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className={cn("size-[18px] shrink-0", isFetching ? "animate-pulse text-sky" : "text-subtle")} />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Busca clientes, proyectos, cobros, accesos… o escribe una acción"
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-fg placeholder:text-subtle focus:outline-none"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={items[active] ? `cmdk-${items[active]!.id}` : undefined}
          />
          <kbd className="hidden rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-subtle sm:block">Esc</kbd>
        </div>
        <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-10 text-center text-[13px] text-subtle">{debounced.length >= 2 && isFetching ? "Buscando…" : "Sin resultados"}</p>
          ) : (
            items.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              const Icon = it.icon;
              return (
                <div key={it.id}>
                  {header && <p className="px-3 pb-1 pt-2.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-subtle">{header}</p>}
                  <button
                    id={`cmdk-${it.id}`}
                    data-index={i}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={it.run}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", i === active ? "bg-sky/10" : "hover:bg-surface-2")}
                  >
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg border border-line", i === active ? "bg-surface text-sky" : "bg-surface-2 text-subtle")}>
                      <Icon className="size-4" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{it.label}</span>
                      {it.sub && <span className="block truncate text-[12px] text-muted">{it.sub}</span>}
                    </span>
                    {i === active && (it.group === "Acciones" ? <CornerDownLeft className="size-4 text-subtle" /> : <ArrowRight className="size-4 text-subtle" />)}
                  </button>
                </div>
              );
            })
          )}
        </div>
        <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-[11.5px] text-subtle sm:flex">
          <span><kbd className="font-sans">↑↓</kbd> navegar</span>
          <span><kbd className="font-sans">↵</kbd> abrir</span>
          <span className="ml-auto inline-flex items-center gap-1"><Plus className="size-3" /> Abre esto con {isMac ? "⌘K" : "Ctrl K"} o «/»</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
