import { useState } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AuthCard, AuthLayout } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { ME_KEY, useLogout } from "@/lib/auth";
import { BackupCodesView } from "./BackupCodes";
import { TotpEnroll } from "./TotpEnroll";

export function MfaSetupPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const logout = useLogout();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);

  if (codes) {
    return (
      <AuthLayout>
        <AuthCard
          title="Guarda tus códigos de respaldo"
          description="Si pierdes tu celular, cada código te permite entrar una vez. No volverán a mostrarse."
        >
          <BackupCodesView codes={codes} />
          <label className="mt-5 flex cursor-pointer items-start gap-3 text-[13px] text-muted">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--color-blue)]"
            />
            Los guardé en un lugar seguro (gestor de contraseñas o papel).
          </label>
          <Button
            size="lg"
            className="mt-5 w-full"
            disabled={!saved}
            onClick={async () => {
              await qc.invalidateQueries({ queryKey: ME_KEY });
              navigate("/", { replace: true });
            }}
          >
            Entrar al panel <ArrowRight className="size-4" />
          </Button>
        </AuthCard>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthCard
        title="Activa la verificación en dos pasos"
        description="Es obligatoria: protege los accesos de tus clientes aunque alguien conozca tu contraseña."
      >
        <TotpEnroll
          start={() => api("/auth/mfa/setup", { method: "POST", body: {} })}
          confirm={async (code) => {
            const res = await api<{ backupCodes: string[] }>("/auth/mfa/setup/confirm", { method: "POST", body: { code } });
            setCodes(res.backupCodes);
          }}
        />
        <div className="mt-6 border-t border-line pt-4 text-center">
          <button
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
            className="text-[13px] text-muted hover:text-fg"
          >
            Cancelar y salir
          </button>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
