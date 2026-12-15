import { NavLink, Navigate, Route, Routes } from "react-router";
import { PageHeader } from "@/layouts/AppShell";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { ProfileTab } from "./ProfileTab";
import { SecurityTab } from "./SecurityTab";
import { SessionsTab } from "./SessionsTab";
import { AuditTab } from "./AuditTab";
import { UsersTab } from "./UsersTab";
import { BackupTab } from "./BackupTab";
import { BusinessTab } from "./BusinessTab";

export function SettingsPage() {
  const { user } = useUser();
  const tabs = [
    { to: "/ajustes/perfil", label: "Perfil" },
    { to: "/ajustes/seguridad", label: "Seguridad" },
    { to: "/ajustes/sesiones", label: "Sesiones" },
    ...(user.role === "admin"
      ? [
          { to: "/ajustes/negocio", label: "Negocio" },
          { to: "/ajustes/usuarios", label: "Usuarios" },
          { to: "/ajustes/auditoria", label: "Auditoría" },
          { to: "/ajustes/respaldo", label: "Respaldo" },
        ]
      : []),
  ];
  return (
    <div className="animate-fade-up">
      <PageHeader title="Ajustes" description="Tu cuenta, la seguridad del panel y el registro de actividad." />
      <div className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <nav className="flex gap-6" aria-label="Secciones de ajustes">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                cn(
                  "relative whitespace-nowrap pb-3 text-[13.5px] font-medium transition-colors",
                  isActive ? "text-fg" : "text-muted hover:text-fg",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {t.label}
                  {isActive && <span className="brand-gradient absolute inset-x-0 -bottom-px h-[2px] rounded-full" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      <Routes>
        <Route index element={<Navigate to="perfil" replace />} />
        <Route path="perfil" element={<ProfileTab />} />
        <Route path="seguridad" element={<SecurityTab />} />
        <Route path="sesiones" element={<SessionsTab />} />
        {user.role === "admin" && <Route path="auditoria" element={<AuditTab />} />}
        {user.role === "admin" && <Route path="negocio" element={<BusinessTab />} />}
        {user.role === "admin" && <Route path="usuarios" element={<UsersTab />} />}
        {user.role === "admin" && <Route path="respaldo" element={<BackupTab />} />}
        <Route path="*" element={<Navigate to="perfil" replace />} />
      </Routes>
    </div>
  );
}
