import { useState } from "react";
import { DatabaseBackup, Download, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { backupSchema } from "@shared/schemas";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Checkbox } from "@/components/ui/Inputs";
import { ApiError, errorMessage, getCsrfToken } from "@/lib/api";
import { useForm } from "@/lib/useForm";
import { useReauth } from "@/features/auth/ReauthProvider";

export function BackupTab() {
  const { withReauth } = useReauth();
  const [lastFile, setLastFile] = useState<string | null>(null);
  const f = useForm({ passphrase: "", confirm: "", includeSecrets: true });

  const exportBackup = async () => {
    await f.submit(backupSchema, async (data) => {
      const doFetch = async () => {
        const res = await fetch("/api/backup/export", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": getCsrfToken() },
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => null))?.error ?? {};
          throw new ApiError(res.status, err.message ?? "No se pudo exportar", err.code);
        }
        return res;
      };
      const res = await withReauth(doFetch);
      if (!res) return;
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="(.+)"/)?.[1] ?? "vektra-respaldo.json";
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
      setLastFile(name);
      f.setValues({ passphrase: "", confirm: "", includeSecrets: data.includeSecrets });
      toast.success("Respaldo descargado");
    }).catch((e) => toast.error(errorMessage(e)));
  };

  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-[1.2fr_1fr]">
      <Card>
        <CardHeader title="Respaldo completo cifrado" description="Descarga todos los datos del panel en un archivo JSON cifrado con AES-256-GCM." />
        <CardBody>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); exportBackup(); }} noValidate>
            <Field label="Frase de paso del respaldo" type="password" autoComplete="new-password" hint="Mínimo 12 caracteres. Sin ella el archivo no se puede abrir." {...f.field("passphrase")} />
            <Field label="Repite la frase de paso" type="password" autoComplete="new-password" {...f.field("confirm")} />
            <Checkbox
              checked={f.values.includeSecrets}
              onChange={(v) => f.set("includeSecrets", v)}
              label="Incluir contraseñas de la bóveda"
              description="Van descifradas DENTRO del archivo cifrado: así el respaldo sirve aunque se pierda la VAULT_KEY."
            />
            <Button type="submit" className="w-full" icon={<Download className="size-4" />} loading={f.submitting}>Descargar respaldo</Button>
            {lastFile && <p className="text-center text-[12.5px] text-success">✓ {lastFile}</p>}
          </form>
        </CardBody>
      </Card>
      <div className="space-y-4">
        <Card className="p-5">
          <div className="flex gap-3">
            <ShieldAlert className="size-5 shrink-0 text-warning" />
            <div className="space-y-2 text-[13px] text-muted">
              <p className="font-medium text-fg">Guarda la frase de paso por separado</p>
              <p>Usa una frase distinta a tu contraseña del panel y guárdala en tu gestor de contraseñas. Si la pierdes, el respaldo no se puede abrir.</p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex gap-3">
            <DatabaseBackup className="size-5 shrink-0 text-sky" />
            <div className="space-y-2 text-[13px] text-muted">
              <p className="font-medium text-fg">Para abrir un respaldo</p>
              <p>En tu computadora, dentro del proyecto:</p>
              <code className="num block rounded-lg bg-bg/70 px-3 py-2 text-[12px] text-fg">npm run backup:decrypt -- archivo.json</code>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
