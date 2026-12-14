import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, KeyRound, RefreshCw, Smartphone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { changePasswordSchema, PASSWORD_MIN } from "@shared/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Dialog } from "@/components/ui/Dialog";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useRefreshMe, useUser } from "@/lib/auth";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useReauth } from "@/features/auth/ReauthProvider";
import { BackupCodesView } from "@/features/auth/BackupCodes";
import { TotpEnroll } from "@/features/auth/TotpEnroll";

export function SecurityTab() {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <TwoFactorCard />
      <PasswordCard />
      <div className="xl:col-span-2">
        <LoginAttemptsCard />
      </div>
    </div>
  );
}

function TwoFactorCard() {
  const { user } = useUser();
  const refresh = useRefreshMe();
  const { withReauth } = useReauth();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [busy, setBusy] = useState(false);
  const low = user.backupCodesLeft <= 3;

  const regenerate = async () => {
    setBusy(true);
    try {
      const res = await withReauth(() => api<{ backupCodes: string[] }>("/settings/mfa/backup-codes", { method: "POST", body: {} }));
      if (res) {
        setCodes(res.backupCodes);
        refresh();
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const startEnroll = async () => {
    // Asegura una reconfirmación reciente antes de abrir el asistente.
    const ok = await withReauth(() => api("/settings/mfa/reconfigure", { method: "POST", body: {} }).then(() => true));
    if (ok) setEnrolling(true);
  };

  return (
    <Card>
      <CardHeader
        title="Verificación en dos pasos"
        description="Código de Google Authenticator en cada inicio de sesión."
        action={<Badge tone="success" dot>Activa</Badge>}
      />
      <CardBody className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className={`grid size-9 place-items-center rounded-lg ${low ? "bg-warning/10 text-warning" : "bg-sky/10 text-sky"}`}>
            <KeyRound className="size-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium">Códigos de respaldo</p>
            <p className="text-[12.5px] text-muted">
              Te quedan <span className={`num ${low ? "text-warning" : "text-fg"}`}>{user.backupCodesLeft}</span> de 10
              {low && " · genera nuevos pronto"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<RefreshCw className="size-3.5" />} onClick={regenerate} loading={busy}>
            Generar nuevos códigos
          </Button>
          <Button variant="secondary" size="sm" icon={<Smartphone className="size-3.5" />} onClick={startEnroll}>
            Cambiar de celular
          </Button>
        </div>
      </CardBody>

      <Dialog
        open={!!codes}
        onClose={() => setCodes(null)}
        persistent
        title="Nuevos códigos de respaldo"
        description="Los anteriores ya no sirven. Guarda estos en un lugar seguro: no volverán a mostrarse."
        footer={<Button onClick={() => setCodes(null)}>Ya los guardé</Button>}
      >
        {codes && <BackupCodesView codes={codes} />}
      </Dialog>

      <Dialog
        open={enrolling}
        onClose={() => setEnrolling(false)}
        title="Vincular un nuevo celular"
        description="Tu código actual sigue funcionando hasta que confirmes el nuevo."
      >
        {enrolling && (
          <TotpEnroll
            start={() => api("/settings/mfa/reconfigure", { method: "POST", body: {} })}
            confirm={async (code) => {
              const res = await api<{ backupCodes: string[] }>("/settings/mfa/reconfigure/confirm", { method: "POST", body: { code } });
              setEnrolling(false);
              setCodes(res.backupCodes);
              toast.success("2FA vinculado al nuevo celular");
              refresh();
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

function PasswordCard() {
  const refresh = useRefreshMe();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse(form);
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      return setErrors(f);
    }
    setErrors({});
    setSaving(true);
    try {
      await api("/settings/password", { method: "POST", body: parsed.data });
      await refresh(); // la sesión se renovó: nuevo token CSRF
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success("Contraseña actualizada", { description: "Se cerraron tus sesiones en otros dispositivos." });
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && !err.fields) setErrors({ currentPassword: err.message });
      else if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Contraseña" description="Al cambiarla se cierran tus otras sesiones." />
      <CardBody>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Contraseña actual" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set("currentPassword")} error={errors.currentPassword} />
          <Field
            label="Nueva contraseña"
            type="password"
            autoComplete="new-password"
            value={form.newPassword}
            onChange={set("newPassword")}
            error={errors.newPassword}
            hint={`Mínimo ${PASSWORD_MIN} caracteres, con letras y números.`}
          />
          <Field label="Repite la nueva contraseña" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set("confirmPassword")} error={errors.confirmPassword} />
          <div className="flex justify-end">
            <Button type="submit" loading={saving} disabled={!form.currentPassword || !form.newPassword}>
              Cambiar contraseña
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

interface Attempt { id: number; email: string; ip: string | null; success: boolean; stage: "password" | "mfa"; createdAt: string }

function LoginAttemptsCard() {
  const { data, isLoading } = useQuery({ queryKey: ["login-attempts"], queryFn: () => api<Attempt[]>("/settings/login-attempts") });
  return (
    <Card>
      <CardHeader title="Intentos de acceso recientes" description="Los últimos 50 intentos de inicio de sesión al panel." />
      <div className="divide-y divide-line">
        {isLoading && <div className="px-5 py-8 text-center text-[13px] text-subtle">Cargando…</div>}
        {data?.length === 0 && <div className="px-5 py-8 text-center text-[13px] text-subtle">Sin intentos registrados.</div>}
        {data?.slice(0, 15).map((a) => (
          <div key={a.id} className="flex items-center gap-3 px-5 py-3">
            {a.success ? <CircleCheck className="size-4 shrink-0 text-success" /> : <XCircle className="size-4 shrink-0 text-danger" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px]">
                {a.success ? (a.stage === "mfa" ? "Ingreso completo" : "Contraseña correcta") : a.stage === "mfa" ? "Código 2FA incorrecto" : "Contraseña incorrecta"}
                <span className="text-subtle"> · {a.email}</span>
              </p>
              <p className="num text-[11.5px] text-subtle">{a.ip ?? "IP desconocida"}</p>
            </div>
            <time className="shrink-0 text-[12px] text-muted" title={formatDateTime(a.createdAt)} dateTime={a.createdAt}>
              {timeAgo(a.createdAt)}
            </time>
          </div>
        ))}
      </div>
    </Card>
  );
}
