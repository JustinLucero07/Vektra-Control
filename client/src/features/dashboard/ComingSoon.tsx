import { useLocation } from "react-router";
import { Construction } from "lucide-react";
import { ALL_ITEMS } from "@/lib/nav";
import { PageHeader } from "@/layouts/AppShell";

export function ComingSoon() {
  const { pathname } = useLocation();
  const item = ALL_ITEMS.find((i) => i.to !== "/" && pathname.startsWith(i.to));
  const Icon = item?.icon ?? Construction;
  return (
    <div className="animate-fade-up">
      <PageHeader title={item?.label ?? "Próximamente"} />
      <div className="dot-grid flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-20 text-center">
        <div className="grid size-12 place-items-center rounded-2xl border border-line bg-surface text-sky">
          <Icon className="size-5" strokeWidth={1.8} />
        </div>
        <h2 className="mt-4 text-[15px] font-semibold">Módulo en construcción</h2>
        <p className="mt-1 max-w-sm text-[13px] text-muted">
          Este módulo llega en la fase {item?.phase ?? "siguiente"} del desarrollo de Vektra Control.
        </p>
      </div>
    </div>
  );
}
