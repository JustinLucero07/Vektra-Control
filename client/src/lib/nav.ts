import {
  BellRing, ChartColumn, FolderKanban, KeyRound, LayoutDashboard, Package, Receipt, Settings, Users, Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Fase en la que se construye el módulo (si aún no está listo). */
  phase?: number;
  adminOnly?: boolean;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "General", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "Negocio",
    items: [
      { to: "/clientes", label: "Clientes", icon: Users, phase: 4 },
      { to: "/proyectos", label: "Proyectos", icon: FolderKanban, phase: 4 },
      { to: "/boveda", label: "Bóveda", icon: KeyRound, phase: 3 },
      { to: "/apps", label: "Apps y licencias", icon: Package, phase: 5 },
    ],
  },
  {
    label: "Finanzas",
    items: [
      { to: "/cobros", label: "Cobros", icon: Receipt, phase: 5 },
      { to: "/gastos", label: "Gastos", icon: Wallet, phase: 5, adminOnly: true },
      { to: "/reportes", label: "Reportes", icon: ChartColumn, phase: 6, adminOnly: true },
    ],
  },
  { label: "Control", items: [{ to: "/recordatorios", label: "Recordatorios", icon: BellRing, phase: 6 }] },
];

export const SETTINGS_ITEM: NavItem = { to: "/ajustes", label: "Ajustes", icon: Settings };

/** Accesos de la barra inferior en el celular (el resto va en "Más"). */
export const MOBILE_PRIMARY = ["/", "/clientes", "/cobros", "/boveda"];

export const ALL_ITEMS = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];
