import { useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { loginSchema } from "@shared/auth";
import { AuthCard, AuthLayout, FormError } from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { api, ApiError, errorMessage } from "@/lib/api";
import { ME_KEY } from "@/lib/auth";

const REASONS: Record<string, string> = {
  inactividad: "Cerramos tu sesión por inactividad. Vuelve a ingresar.",
  expirada: "Tu sesión expiró. Vuelve a ingresar.",
};

export function LoginPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const location = useLocation();
  const [formError, setFormError] = useState((location.state as { error?: string } | null)?.error ?? "");
  const [loading, setLoading] = useState(false);
  const reason = REASONS[params.get("motivo") ?? ""];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      return setErrors(f);
    }
    setErrors({});
    setLoading(true);
    try {
      const res = await api<{ stage: "mfa" | "mfa_setup" }>("/auth/login", { method: "POST", body: parsed.data });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      navigate(res.stage === "mfa" ? "/login/verificar" : "/login/configurar-2fa", { replace: true });
    } catch (err) {
      setFormError(errorMessage(err));
      if (err instanceof ApiError && err.code === "invalid_credentials") setPassword("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <AuthCard title="Iniciar sesión" description="Panel privado de administración de VektraSystems.">
        {reason && !formError && (
          <div className="mb-4 rounded-[10px] border border-sky/20 bg-sky/[0.06] px-3.5 py-2.5 text-[13px] text-sky">{reason}</div>
        )}
        <FormError>{formError}</FormError>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field
            label="Correo"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
          />
          <Field
            label="Contraseña"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <Button type="submit" size="lg" className="mt-2 w-full" loading={loading}>
            Continuar
            {!loading && <ArrowRight className="size-4" />}
          </Button>
        </form>
      </AuthCard>
    </AuthLayout>
  );
}
