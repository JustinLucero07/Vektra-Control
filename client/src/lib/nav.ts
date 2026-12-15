import {
  BellRing, ChartColumn, FolderKanban, KeyRound, LayoutDashboard, Package, Receipt, Settings, Users, Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "General", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "Negocio",
    items: [
      { to: "/clientes", label: "Clientes", icon: Users },
      { to: "/proyectos", label: "Proyectos", icon: FolderKanban },
      { to: "/boveda", label: "Bóveda", icon: KeyRound },
      { to: "/apps", label: "Apps y licencias", icon: Package },
    ],
  },
  {
    label: "Finanzas",
    items: [
      { to: "/cobros", label: "Cobros", icon: Receipt },
      { to: "/gastos", label: "Gastos", icon: Wallet, adminOnly: true },
      { to: "/reportes", label: "Reportes", icon: ChartColumn, adminOnly: true },
    ],
  },
  { label: "Control", items: [{ to: "/recordatorios", label: "Recordatorios", icon: BellRing }] },
];

export const SETTINGS_ITEM: NavItem = { to: "/ajustes", label: "Ajustes", icon: Settings };

/** Accesos de la barra inferior en el celular (el resto va en "Más"). */
export const MOBILE_PRIMARY = ["/", "/clientes", "/cobros", "/boveda"];

export const ALL_ITEMS = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM];
