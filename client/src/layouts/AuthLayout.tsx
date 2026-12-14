import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { Wordmark } from "@/components/ui/Logo";

/** Pantallas de acceso: fondo negro con partículas tenues y un resplandor de marca. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-bg">
      {/* Fondo */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_35%,black,transparent)]" />
        <div className="absolute left-1/2 top-[-18%] h-[520px] w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(47_166_242/0.16),transparent)] blur-2xl" />
        <div className="absolute left-[58%] top-[-6%] h-[300px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_225_230/0.09),transparent)] blur-2xl" />
      </div>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-12">
        <div className="mb-9 flex flex-col items-center gap-3 animate-fade-up">
          <Wordmark className="h-9" />
          <span className="eyebrow text-[10.5px] tracking-[0.32em] text-subtle">Control</span>
        </div>
        <div className="w-full max-w-[400px] animate-fade-up [animation-delay:60ms]">{children}</div>
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[12px] text-subtle">
        <Lock className="size-3" aria-hidden />
        Acceso restringido · Conexión cifrada
      </footer>
    </div>
  );
}

export function AuthCard({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface/80 p-6 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-7">
      <h1 className="text-[19px] font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{description}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" className="mb-4 rounded-[10px] border border-danger/25 bg-danger/[0.07] px-3.5 py-2.5 text-[13px] text-danger animate-fade-in">
      {children}
    </div>
  );
}
