import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { Ellipsis, LogOut, Search, X } from "lucide-react";
import { Isotipo, Wordmark } from "@/components/ui/Logo";
import { useLogout, useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { ALL_ITEMS, MOBILE_PRIMARY, NAV_GROUPS, SETTINGS_ITEM, type NavItem } from "@/lib/nav";
import { useIdleLogout } from "@/lib/useIdleLogout";
import { ThemeQuickToggle, ThemeToggle } from "@/components/ThemeToggle";
import { CommandPaletteProvider, isMac, useCommandPalette } from "@/components/CommandPalette";
import { NotificationsBell } from "@/components/Notifications";
import { QuickActions } from "@/components/QuickActions";

const visible = (items: NavItem[], role: string) => items.filter((i) => !i.adminOnly || role === "admin");

function SideLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          "group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors duration-150",
          isActive ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span aria-hidden className="brand-gradient absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full" />
          )}
          <Icon className={cn("size-[17px] shrink-0", isActive ? "text-sky" : "text-subtle group-hover:text-muted")} strokeWidth={1.8} />
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function UserBlock() {
  const { user } = useUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-2.5">
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-3 text-[12px] font-semibold text-fg">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-tight">{user.name}</p>
        <p className="truncate text-[11.5px] text-subtle">{user.role === "admin" ? "Administrador" : "Asistente"}</p>
      </div>
      <button
        onClick={async () => {
          await logout();
          navigate("/login", { replace: true });
        }}
        className="grid size-8 place-items-center rounded-lg text-subtle transition-colors hover:bg-surface-3 hover:text-danger"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

function Sidebar() {
  const { user } = useUser();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface lg:flex">
      <div className="flex h-16 items-center justify-between pl-5 pr-3">
        <Wordmark className="h-[22px]" />
        <NotificationsBell />
      </div>
      <div className="px-3 pb-1">
        <SearchButton />
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Principal">
        {NAV_GROUPS.map((g) => {
          const items = visible(g.items, user.role);
          if (!items.length) return null;
          return (
            <div key={g.label}>
              <p className="eyebrow mb-2 px-3 text-[10.5px] text-subtle">{g.label}</p>
              <div className="space-y-0.5">
                {items.map((i) => (
                  <SideLink key={i.to} item={i} />
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="space-y-3 border-t border-line p-3">
        <SideLink item={SETTINGS_ITEM} />
        <ThemeToggle className="flex w-full" />
        <UserBlock />
      </div>
    </aside>
  );
}

function SearchButton() {
  const { open } = useCommandPalette();
  return (
    <button
      onClick={open}
      className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-surface-2/60 px-3 text-[13px] text-subtle transition-colors hover:border-line-strong hover:text-muted"
    >
      <Search className="size-4" />
      <span className="flex-1 text-left">Buscar…</span>
      <kbd className="rounded border border-line bg-surface px-1.5 text-[10.5px] font-medium">{isMac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

function MobileTopBar() {
  const { open } = useCommandPalette();
  const { pathname } = useLocation();
  const current = ALL_ITEMS.find((i) => (i.to === "/" ? pathname === "/" : pathname.startsWith(i.to)));
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
      <Isotipo className="h-6" />
      <span className="flex-1 truncate text-[15px] font-semibold tracking-tight">{current?.label ?? "Vektra Control"}</span>
      <button onClick={open} className="grid size-9 place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Buscar">
        <Search className="size-[18px]" />
      </button>
      <NotificationsBell align="end" />
      <ThemeQuickToggle />
    </header>
  );
}

function MobileTabBar() {
  const { user } = useUser();
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMoreOpen(false), [pathname]);

  const items = visible(ALL_ITEMS, user.role);
  const primary = MOBILE_PRIMARY.map((to) => items.find((i) => i.to === to)).filter(Boolean) as NavItem[];
  const rest = items.filter((i) => !MOBILE_PRIMARY.includes(i.to));
  const restActive = rest.some((i) => pathname.startsWith(i.to));

  const tab = "flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors";

  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {primary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) => cn(tab, isActive ? "text-sky" : "text-subtle")}
            >
              <Icon className="size-[21px]" strokeWidth={1.8} />
              {item.to === "/" ? "Inicio" : item.label}
            </NavLink>
          );
        })}
        <button onClick={() => setMoreOpen(true)} className={cn(tab, restActive || moreOpen ? "text-sky" : "text-subtle")}>
          <Ellipsis className="size-[21px]" strokeWidth={1.8} />
          Más
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 animate-fade-in" onClick={() => setMoreOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label="Más secciones"
            className="absolute inset-x-0 bottom-0 animate-fade-up rounded-t-2xl border-t border-line bg-surface px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
          >
            <div className="mb-2 flex items-center justify-between px-3">
              <span className="eyebrow">Más secciones</span>
              <button onClick={() => setMoreOpen(false)} className="grid size-9 place-items-center rounded-lg text-subtle" aria-label="Cerrar">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-0.5">
              {rest.map((i) => (
                <SideLink key={i.to} item={i} />
              ))}
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <UserBlock />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AppShell() {
  useIdleLogout();
  const { pathname } = useLocation();
  // Transición suave al cambiar de sección (no al cambiar filtros dentro de la misma).
  const section = pathname.split("/")[1] ?? "";
  return (
    <CommandPaletteProvider>
      <div className="min-h-dvh bg-bg">
        <Sidebar />
        <MobileTopBar />
        <main className="overflow-x-clip pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-[248px]">
          <div key={section} className="mx-auto w-full max-w-[1240px] animate-fade-in px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            <Outlet />
          </div>
        </main>
        <MobileTabBar />
        <QuickActions />
      </div>
    </CommandPaletteProvider>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}
