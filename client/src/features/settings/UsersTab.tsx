import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldOff, UserRound } from "lucide-react";
import { toast } from "sonner";
import { newUserSchema } from "@shared/schemas";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { SelectField } from "@/components/ui/Inputs";
import { FormDialog } from "@/components/FormDialog";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { useForm } from "@/lib/useForm";
import { useReauth } from "@/features/auth/ReauthProvider";

interface U { id: number; name: string; email: string; role: "admin" | "assistant"; isActive: boolean; totpEnabled: boolean; lastLoginAt: string | null; lastLoginIp: string | null }

export function UsersTab() {
  const qc = useQueryClient();
  const me = useUser().user;
  const confirm = useConfirm();
  const { withReauth } = useReauth();
  const [creating, setCreating] = useState(false);
  const { data } = useQuery({ queryKey: ["users"], queryFn: () => api<U[]>("/users") });

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      if ((await withReauth(fn)) !== undefined) {
        toast.success(msg);
        qc.invalidateQueries({ queryKey: ["users"] });
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader
        title="Usuarios"
        description="El asistente puede gestionar clientes, proyectos y registrar abonos. No ve gastos, reportes, auditoría ni la bóveda (salvo accesos marcados)."
        action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setCreating(true)}>Nuevo usuario</Button>}
      />
      <ul className="divide-y divide-line">
        {data?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-muted"><UserRound className="size-[18px]" /></div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13.5px] font-medium">{u.name}</p>
                <Badge tone={u.role === "admin" ? "brand" : "neutral"}>{u.role === "admin" ? "Administrador" : "Asistente"}</Badge>
                {!u.isActive && <Badge tone="danger">Desactivado</Badge>}
                {!u.totpEnabled && <Badge tone="warning">2FA pendiente</Badge>}
              </div>
              <p className="truncate text-[12.5px] text-muted">{u.email} · {u.lastLoginAt ? `último ingreso ${timeAgo(u.lastLoginAt)}` : "nunca ingresó"}</p>
            </div>
            {u.id !== me.id && (
              <div className="flex gap-2">
                {u.totpEnabled && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<ShieldOff className="size-3.5" />}
                    onClick={async () => (await confirm({ title: `¿Reiniciar el 2FA de ${u.name}?`, description: "Deberá configurarlo de nuevo en su próximo ingreso. Se cierran sus sesiones.", confirmLabel: "Reiniciar 2FA", danger: true })) && act(() => api(`/users/${u.id}/reset-2fa`, { method: "POST", body: {} }), "2FA reiniciado")}
                  >
                    Reiniciar 2FA
                  </Button>
                )}
                <Button variant={u.isActive ? "danger" : "secondary"} size="sm" onClick={() => act(() => api(`/users/${u.id}`, { method: "PATCH", body: { isActive: !u.isActive } }), u.isActive ? "Usuario desactivado" : "Usuario activado")}>
                  {u.isActive ? "Desactivar" : "Activar"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {creating && <NewUser onClose={() => setCreating(false)} />}
    </Card>
  );
}

function NewUser({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { withReauth } = useReauth();
  const f = useForm({ name: "", email: "", password: "", role: "assistant" });
  const save = async () => {
    const ok = await f.submit(newUserSchema, (d) => withReauth(() => api("/users", { method: "POST", body: d })).then((r) => { if (r === undefined) throw new Error("Cancelado"); }));
    if (ok) {
      toast.success("Usuario creado", { description: "Comparte la contraseña por un canal seguro. Configurará su 2FA al ingresar." });
      qc.invalidateQueries({ queryKey: ["users"] });
      onClose();
    }
  };
  return (
    <FormDialog title="Nuevo usuario" onClose={onClose} onSubmit={save} submitting={f.submitting} size="md" submitLabel="Crear usuario">
      <Field label="Nombre" {...f.field("name")} />
      <Field label="Correo" type="email" {...f.field("email")} />
      <Field label="Contraseña inicial" type="password" autoComplete="new-password" hint="Mínimo 12 caracteres, letras y números." {...f.field("password")} />
      <SelectField label="Rol" options={[{ value: "assistant", label: "Asistente (limitado)" }, { value: "admin", label: "Administrador" }]} {...f.field("role")} />
    </FormDialog>
  );
}
