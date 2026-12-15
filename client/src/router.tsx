import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Outlet, createBrowserRouter, useLocation } from "react-router";
import type { AuthStage } from "@shared/auth";
import { useMe, useUser } from "@/lib/auth";
import { FullScreenLoader } from "@/components/ui/Spinner";
import { ListSkeleton } from "@/components/ui/States";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { AppShell } from "@/layouts/AppShell";
import { LoginPage } from "@/features/auth/LoginPage";
import { MfaVerifyPage } from "@/features/auth/MfaVerifyPage";
import { MfaSetupPage } from "@/features/auth/MfaSetupPage";
import { ReauthProvider } from "@/features/auth/ReauthProvider";

// Cada módulo se carga bajo demanda (la app inicial pesa menos en el celular).
const page = <T,>(load: () => Promise<T>, pick: (m: T) => React.ComponentType) => lazy(() => load().then((m) => ({ default: pick(m) })));
const DashboardPage = page(() => import("@/features/dashboard/DashboardPage"), (m) => m.DashboardPage);
const ClientsPage = page(() => import("@/features/clients/ClientsPage"), (m) => m.ClientsPage);
const ClientDetailPage = page(() => import("@/features/clients/ClientDetailPage"), (m) => m.ClientDetailPage);
const ProjectsPage = page(() => import("@/features/projects/ProjectsPage"), (m) => m.ProjectsPage);
const VaultPage = page(() => import("@/features/vault/VaultPage"), (m) => m.VaultPage);
const InvoicesPage = page(() => import("@/features/invoices/InvoicesPage"), (m) => m.InvoicesPage);
const ExpensesPage = page(() => import("@/features/expenses/ExpensesPage"), (m) => m.ExpensesPage);
const AppsPage = page(() => import("@/features/apps/AppsPage"), (m) => m.AppsPage);
const RemindersPage = page(() => import("@/features/reminders/RemindersPage"), (m) => m.RemindersPage);
const ReportsPage = page(() => import("@/features/reports/ReportsPage"), (m) => m.ReportsPage);
const PrintShell = page(() => import("@/features/print/PrintPages"), (m) => m.PrintShell);
const ReportPrint = page(() => import("@/features/print/PrintPages"), (m) => m.ReportPrint);
const ReceiptPrint = page(() => import("@/features/print/PrintPages"), (m) => m.ReceiptPrint);
const SettingsPage = page(() => import("@/features/settings/SettingsPage"), (m) => m.SettingsPage);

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
      <ConfirmProvider>
        <AppShell />
      </ConfirmProvider>
    </ReauthProvider>
  );
}

function AuthStep({ stage }: { stage: AuthStage | null }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <FullScreenLoader />;
  const current = me?.stage ?? null;
  if (current !== stage) return <Navigate to={current ? STAGE_PATH[current] : "/login"} replace state={location.state} />;
  return <Outlet />;
}

const lazyEl = (node: ReactNode) => <Suspense fallback={<ListSkeleton />}>{node}</Suspense>;

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useUser();
  return user.role === "admin" ? <>{children}</> : <Navigate to="/" replace />;
}

export const router = createBrowserRouter([
  { element: <AuthStep stage={null} />, children: [{ path: "/login", element: <LoginPage /> }] },
  { element: <AuthStep stage="mfa" />, children: [{ path: "/login/verificar", element: <MfaVerifyPage /> }] },
  { element: <AuthStep stage="mfa_setup" />, children: [{ path: "/login/configurar-2fa", element: <MfaSetupPage /> }] },
  {
    element: lazyEl(<PrintShell />),
    children: [
      { path: "/imprimir/reporte", element: <ReportPrint /> },
      { path: "/imprimir/recibo/:id", element: <ReceiptPrint /> },
    ],
  },
  {
    element: <Protected />,
    children: [
      { path: "/", element: lazyEl(<DashboardPage />) },
      { path: "/clientes", element: lazyEl(<ClientsPage />) },
      { path: "/clientes/:id", element: lazyEl(<ClientDetailPage />) },
      { path: "/proyectos", element: lazyEl(<ProjectsPage />) },
      { path: "/boveda", element: lazyEl(<VaultPage />) },
      { path: "/cobros", element: lazyEl(<InvoicesPage />) },
      { path: "/gastos", element: lazyEl(<AdminOnly><ExpensesPage /></AdminOnly>) },
      { path: "/apps", element: lazyEl(<AppsPage />) },
      { path: "/recordatorios", element: lazyEl(<RemindersPage />) },
      { path: "/reportes", element: lazyEl(<AdminOnly><ReportsPage /></AdminOnly>) },
      { path: "/ajustes/*", element: lazyEl(<SettingsPage />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
