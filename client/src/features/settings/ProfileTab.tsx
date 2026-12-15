import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { profileSchema } from "@shared/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useRefreshMe, useUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

export function ProfileTab() {
  const { user } = useUser();
  const refresh = useRefreshMe();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirty = name !== user.name || email !== user.email;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ name, email });
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      return setErrors(f);
    }
    setErrors({});
    setSaving(true);
    try {
      await api("/settings/profile", { method: "PATCH", body: parsed.data });
      await refresh();
      toast.success("Perfil actualizado");
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
    <Card>
      <CardHeader title="Apariencia" description="Elige el tema del panel. «Automático» sigue la configuración de tu dispositivo." />
      <CardBody>
        <ThemeToggle withLabels className="flex w-full sm:w-auto" />
      </CardBody>
    </Card>
    <Card>
      <CardHeader
        title="Perfil"
        description="Tu nombre y el correo con el que inicias sesión."
        action={<Badge tone="brand">{user.role === "admin" ? "Administrador" : "Asistente"}</Badge>}
      />
      <CardBody>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
            <Field label="Correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving} disabled={!dirty}>
              Guardar cambios
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
    </div>
  );
}
