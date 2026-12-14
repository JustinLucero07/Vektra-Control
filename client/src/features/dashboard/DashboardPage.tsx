import { Link } from "react-router";
import { ArrowUpRight, KeyRound, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { useUser } from "@/lib/auth";
import { NAV_GROUPS } from "@/lib/nav";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("es-EC", { hour: "numeric", hourCycle: "h23", timeZone: "America/Guayaquil" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

const today = new Intl.DateTimeFormat("es-EC", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Guayaquil" }).format(new Date());

export function DashboardPage() {
  const { user } = useUser();
  const modules = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.to !== "/" && (!i.adminOnly || user.role === "admin"));
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-8 animate-fade-up">
      <header>
        <p className="eyebrow first-letter:uppercase">{today}</p>
        <h1 className="mt-2 text-[26px] font-semibold tracking-tight sm:text-[30px]">
          {greeting()}, <span className="brand-text">{firstName}</span>
        </h1>
        <p className="mt-1.5 text-[14px] text-muted">Aquí verás tus ingresos, cobros pendientes y próximas renovaciones.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex items-start gap-4 p-5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
            <ShieldCheck className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[14.5px] font-semibold">Cuenta protegida</h2>
              <Badge tone="success" dot>2FA activo</Badge>
            </div>
            <p className="mt-1 text-[13px] text-muted">
              Sesión segura con cierre automático tras {useUser().session.idleMinutes} min de inactividad.
            </p>
          </div>
        </Card>
        <Card className="flex items-start gap-4 p-5">
          <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${user.backupCodesLeft <= 3 ? "bg-warning/10 text-warning" : "bg-sky/10 text-sky"}`}>
            <KeyRound className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14.5px] font-semibold">
              <span className="num">{user.backupCodesLeft}</span> códigos de respaldo
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              {user.backupCodesLeft <= 3 ? "Te quedan pocos. " : "Úsalos solo si pierdes tu celular. "}
              <Link to="/ajustes/seguridad" className="font-medium text-sky hover:text-cyan">
                Gestionar
              </Link>
            </p>
          </div>
        </Card>
      </div>

      <section>
        <h2 className="eyebrow mb-3">Módulos</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {modules.map(({ to, label, icon: Icon, phase }) => (
            <Link
              key={to}
              to={to}
              className="group relative flex flex-col gap-4 rounded-2xl sm:gap-6 border border-line bg-surface p-4 transition-[border-color,background-color] duration-200 hover:border-line-strong hover:bg-surface-2/60"
            >
              <div className="flex items-start justify-between">
                <div className="grid size-9 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition-colors group-hover:text-sky">
                  <Icon className="size-[18px]" strokeWidth={1.8} />
                </div>
                <ArrowUpRight className="size-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <div>
                <p className="text-[14px] font-medium">{label}</p>
                <p className="mt-0.5 text-[12px] text-subtle">{phase ? "En construcción" : "Disponible"}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
