import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { BellPlus, FolderPlus, KeyRound, Plus, Receipt, UserPlus, Wallet, X } from "lucide-react";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";

/** Botón flotante "+" en el celular para crear cosas en dos toques. */
export function QuickActions() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const actions = [
    { label: "Registrar pago", icon: Wallet, to: "/cobros?status=abiertos", show: true },
    { label: "Nuevo cobro", icon: Receipt, to: "/cobros?nuevo=1", show: isAdmin },
    { label: "Registrar gasto", icon: Wallet, to: "/gastos?nuevo=1", show: isAdmin },
    { label: "Nuevo cliente", icon: UserPlus, to: "/clientes?nuevo=1", show: true },
    { label: "Nuevo proyecto", icon: FolderPlus, to: "/proyectos?nuevo=1", show: true },
    { label: "Nuevo acceso", icon: KeyRound, to: "/boveda?nuevo=1", show: isAdmin },
    { label: "Recordatorio", icon: BellPlus, to: "/recordatorios?nuevo=1", show: true },
  ].filter((a) => a.show);

  return (
    <div className="lg:hidden">
      <button
        onClick={() => setOpen(true)}
        className="no-print fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-40 grid size-13 place-items-center rounded-2xl bg-blue text-white shadow-xl shadow-blue/30 transition-transform active:scale-95"
        aria-label="Acciones rápidas"
      >
        <Plus className="size-6" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setOpen(false)} aria-hidden />
          <div role="dialog" aria-label="Acciones rápidas" className="absolute inset-x-0 bottom-0 animate-fade-up rounded-t-3xl border-t border-line bg-surface px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" aria-hidden />
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-[15px] font-semibold">Acciones rápidas</p>
              <button onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-lg text-subtle" aria-label="Cerrar"><X className="size-4" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {actions.map((a) => (
                <button
                  key={a.label}
                  onClick={() => navigate(a.to)}
                  className={cn("flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface-2/60 px-2 py-4 text-[12.5px] font-medium active:bg-surface-3")}
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-sky/10 text-sky"><a.icon className="size-5" strokeWidth={1.8} /></span>
                  <span className="text-center leading-tight">{a.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
