import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { VAULT_TYPES } from "@shared/enums";
import { vaultSchema } from "@shared/schemas";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Checkbox, SelectField, TextareaField } from "@/components/ui/Inputs";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useForm } from "@/lib/useForm";
import { toOptions, useClientOptions, useProjectOptions } from "@/lib/queries";
import { useReauth } from "@/features/auth/ReauthProvider";
import type { VaultEntry } from "./VaultPage";

/** Contraseña aleatoria fuerte (20 caracteres, sin ambiguos). */
function generatePassword(len = 20) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_=+?";
  const bytes = crypto.getRandomValues(new Uint32Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function VaultForm({ entry, onClose }: { entry: VaultEntry | null; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { withReauth } = useReauth();
  const clients = useClientOptions();
  const f = useForm({
    title: entry?.title ?? "",
    type: entry?.type ?? "hpanel",
    clientId: entry?.clientId ? String(entry.clientId) : "",
    projectId: entry?.projectId ? String(entry.projectId) : "",
    url: entry?.url ?? "",
    username: entry?.username ?? "",
    secret: "",
    notes: "",
    tags: entry?.tags.join(", ") ?? "",
    assistantVisible: entry?.assistantVisible ?? false,
  });
  const projects = useProjectOptions(f.values.clientId);
  const [notesLoaded, setNotesLoaded] = useState(!entry?.hasNotes);

  // En edición, las notas cifradas se cargan para poder editarlas (queda auditado).
  useEffect(() => {
    if (!entry?.hasNotes) return;
    withReauth(() => api<{ notes: string | null }>(`/vault/${entry.id}/reveal`, { method: "POST", body: { purpose: "edit" } }))
      .then((r) => {
        if (r) {
          f.set("notes", r.notes ?? "");
          setNotesLoaded(true);
        }
      })
      .catch((e) => toast.error(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!entry && !f.values.secret) return f.setErrors({ secret: "La contraseña es obligatoria" });
    const ok = await f.submit(
      vaultSchema,
      (data) => api(entry ? `/vault/${entry.id}` : "/vault", { method: entry ? "PATCH" : "POST", body: data }),
      (v) => ({
        ...v,
        tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
        // Si las notas cifradas no se cargaron, no se tocan.
        notes: entry && !notesLoaded ? undefined : v.notes,
      }),
    );
    if (ok) {
      toast.success(entry ? "Acceso actualizado" : "Acceso guardado y cifrado");
      qc.invalidateQueries({ queryKey: ["vault"] });
      onClose();
    }
  };

  const remove = async () => {
    if (!entry) return;
    const yes = await confirm({ title: `¿Eliminar «${entry.title}»?`, description: "La credencial se borrará definitivamente.", confirmLabel: "Eliminar", danger: true });
    if (!yes) return;
    try {
      const done = await withReauth(() => api(`/vault/${entry.id}`, { method: "DELETE" }));
      if (done) {
        toast.success("Acceso eliminado");
        qc.invalidateQueries({ queryKey: ["vault"] });
        onClose();
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={entry ? "Editar acceso" : "Nuevo acceso"}
      description="La contraseña y las notas se guardan cifradas con AES-256-GCM."
      footer={
        <>
          {entry && (
            <Button variant="ghost" className="mr-auto text-danger hover:text-danger" icon={<Trash2 className="size-4" />} onClick={remove}>
              Eliminar
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} loading={f.submitting}>{entry ? "Guardar cambios" : "Guardar acceso"}</Button>
        </>
      }
    >
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Nombre" placeholder="hPanel – Ferretería López" className="sm:col-span-2" {...f.field("title")} autoFocus />
        <SelectField label="Tipo" options={toOptions(VAULT_TYPES)} {...f.field("type")} />
        <SelectField
          label="Cliente"
          optional
          placeholder="Sin cliente"
          options={clients.data ?? []}
          {...f.field("clientId")}
          onChange={(e) => {
            f.set("clientId", e.target.value);
            f.set("projectId", "");
          }}
        />
        <SelectField label="Proyecto" optional placeholder="Sin proyecto" options={projects.data ?? []} {...f.field("projectId")} />
        <Field label="URL de acceso" optional placeholder="https://…" inputMode="url" {...f.field("url")} />
        <Field label="Usuario" optional autoComplete="off" spellCheck={false} {...f.field("username")} />
        <div className="space-y-1.5">
          <Field
            label="Contraseña / key"
            type="password"
            autoComplete="new-password"
            placeholder={entry ? "Vacío = conservar la actual" : ""}
            {...f.field("secret")}
          />
          <button type="button" onClick={() => f.set("secret", generatePassword())} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky hover:text-cyan">
            <Wand2 className="size-3.5" /> Generar contraseña segura
          </button>
        </div>
        <TextareaField
          label="Notas"
          optional
          className="sm:col-span-2"
          rows={3}
          placeholder={notesLoaded ? "Puertos, preguntas de seguridad, PIN… (se cifran)" : "Cargando notas cifradas…"}
          disabled={!notesLoaded}
          {...f.field("notes")}
        />
        <Field label="Etiquetas" optional placeholder="produccion, wordpress, cliente-vip" hint="Separadas por comas." className="sm:col-span-2" {...f.field("tags")} />
        <div className="sm:col-span-2">
          <Checkbox
            checked={f.values.assistantVisible}
            onChange={(v) => f.set("assistantVisible", v)}
            label="Visible para el asistente"
            description="Si lo desactivas, solo los administradores pueden ver este acceso."
          />
        </div>
      </form>
    </Dialog>
  );
}
