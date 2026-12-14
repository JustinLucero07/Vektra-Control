import { Navigate, Outlet, createBrowserRouter, useLocation } from "react-router";
import type { AuthStage } from "@shared/auth";
import { useMe } from "@/lib/auth";
import { FullScreenLoader } from "@/components/ui/Spinner";
import { AppShell } from "@/layouts/AppShell";
import { LoginPage } from "@/features/auth/LoginPage";
import { MfaVerifyPage } from "@/features/auth/MfaVerifyPage";
import { MfaSetupPage } from "@/features/auth/MfaSetupPage";
import { ReauthProvider } from "@/features/auth/ReauthProvider";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { ComingSoon } from "@/features/dashboard/ComingSoon";
import { SettingsPage } from "@/features/settings/SettingsPage";

const STAGE_PATH: Record<AuthStage, string> = { mfa: "/login/verificar", mfa_setup: "/login/configurar-2fa", ok: "/" };

/** Rutas del panel: exigen sesión completa (contraseña + 2FA). */
function Protected() {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (me.stage !== "ok") return <Navigate to={STAGE_PATH[me.stage]} replace state={{ from: location.pathname }} />;
  return (
    <ReauthProvider>
      <AppShell />
    </ReauthProvider>
  );
}

/** Pantallas de acceso: cada una solo se muestra en su etapa. */
function AuthStep({ stage }: { stage: AuthStage | null }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <FullScreenLoader />;
  const current = me?.stage ?? null;
  if (current !== stage) {
    return <Navigate to={current ? STAGE_PATH[current] : "/login"} replace state={location.state} />;
  }
  return <Outlet />;
}

const soon = (path: string) => ({ path: `${path}/*`, element: <ComingSoon /> });

export const router = createBrowserRouter([
  { element: <AuthStep stage={null} />, children: [{ path: "/login", element: <LoginPage /> }] },
  { element: <AuthStep stage="mfa" />, children: [{ path: "/login/verificar", element: <MfaVerifyPage /> }] },
  { element: <AuthStep stage="mfa_setup" />, children: [{ path: "/login/configurar-2fa", element: <MfaSetupPage /> }] },
  {
    element: <Protected />,
    children: [
      { path: "/", element: <DashboardPage /> },
      { path: "/ajustes/*", element: <SettingsPage /> },
      soon("/clientes"),
      soon("/proyectos"),
      soon("/boveda"),
      soon("/apps"),
      soon("/cobros"),
      soon("/gastos"),
      soon("/reportes"),
      soon("/recordatorios"),
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
