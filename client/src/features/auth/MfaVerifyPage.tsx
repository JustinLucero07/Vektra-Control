import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthCard, AuthLayout, FormError } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { OtpInput } from "@/components/ui/OtpInput";
import { api, ApiError, errorMessage } from "@/lib/api";
import { ME_KEY, useLogout } from "@/lib/auth";

export function MfaVerifyPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useLogout();
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const verify = async (body: { code: string } | { backupCode: string }) => {
    setLoading(true);
    setError("");
    try {
      const res = await api<{ backupCodesLeft: number }>("/auth/mfa/verify", { method: "POST", body });
      if ("backupCode" in body) {
        toast.warning(`Usaste un código de respaldo. Te quedan ${res.backupCodesLeft}.`, {
          description: res.backupCodesLeft <= 3 ? "Genera nuevos en Ajustes → Seguridad." : undefined,
        });
      }
      await qc.invalidateQueries({ queryKey: ME_KEY });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && !from.startsWith("/login") ? from : "/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setCode("");
      // Cuenta bloqueada o sesión expirada: vuelve al inicio mostrando el motivo.
      if (err instanceof ApiError && (err.code === "locked" || err.code === "unauthorized")) {
        await qc.invalidateQueries({ queryKey: ME_KEY });
        navigate("/login", { replace: true, state: { error: err.message } });
      }
    } finally {
      setLoading(false);
    }
  };

  const submitBackup = (e: FormEvent) => {
    e.preventDefault();
    if (backup.replace(/[^a-z0-9]/gi, "").length !== 10) return setError("El código de respaldo tiene 10 caracteres");
    verify({ backupCode: backup });
  };

  const back = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <AuthLayout>
      <AuthCard
        title="Verificación en dos pasos"
        description={
          mode === "totp"
            ? "Ingresa el código de 6 dígitos de tu app autenticadora."
            : "Ingresa uno de tus códigos de respaldo. Cada uno sirve una sola vez."
        }
      >
        <FormError>{error}</FormError>
        {mode === "totp" ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky/10 text-sky">
                <ShieldCheck className="size-[18px]" />
              </div>
              <p className="text-[12.5px] leading-snug text-muted">
                Abre <span className="text-fg">Google Authenticator</span> y busca <span className="text-fg">Vektra Control</span>.
              </p>
            </div>
            <OtpInput value={code} onChange={setCode} onComplete={(c) => verify({ code: c })} disabled={loading} invalid={!!error} autoFocus />
            <Button size="lg" className="w-full" loading={loading} disabled={code.length !== 6} onClick={() => verify({ code })}>
              Verificar
            </Button>
          </div>
        ) : (
          <form onSubmit={submitBackup} className="space-y-4">
            <Field
              label="Código de respaldo"
              placeholder="XXXXX-XXXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="[&_input]:num [&_input]:tracking-widest"
              value={backup}
              onChange={(e) => setBackup(e.target.value.toUpperCase())}
              autoFocus
            />
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Verificar
            </Button>
          </form>
        )}
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[13px]">
          <button
            onClick={() => {
              setMode(mode === "totp" ? "backup" : "totp");
              setError("");
            }}
            className="font-medium text-sky hover:text-cyan"
          >
            {mode === "totp" ? "Usar un código de respaldo" : "Usar la app autenticadora"}
          </button>
          <button onClick={back} className="text-muted hover:text-fg">
            Cancelar
          </button>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
