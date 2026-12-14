import { useEffect, useState } from "react";
import { Check, Copy, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { OtpInput } from "@/components/ui/OtpInput";
import { errorMessage } from "@/lib/api";

interface Props {
  /** Pide al servidor un nuevo secreto y su QR. */
  start: () => Promise<{ qr: string; secret: string }>;
  /** Confirma con el primer código; devuelve los códigos de respaldo. */
  confirm: (code: string) => Promise<void>;
}

/** Paso a paso para vincular una app autenticadora (usado en el primer ingreso y al cambiar de celular). */
export function TotpEnroll({ start, confirm }: Props) {
  const [data, setData] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    start().then(setData).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (c: string) => {
    setLoading(true);
    setError("");
    try {
      await confirm(c);
    } catch (e) {
      setError(errorMessage(e));
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const grouped = data?.secret.match(/.{1,4}/g)?.join(" ") ?? "";

  return (
    <div className="space-y-6">
      <Step n={1} title="Escanea el código QR">
        <p className="text-[13px] text-muted">
          En Google Authenticator toca <span className="text-fg">+</span> → <span className="text-fg">Escanear un código QR</span>.
        </p>
        <div className="mt-3 flex flex-col items-center gap-3">
          <div className="grid size-[176px] shrink-0 place-items-center rounded-xl bg-white p-2">
            {data ? (
              <img src={data.qr} alt="Código QR para la app autenticadora" className="size-full" />
            ) : (
              <LoaderCircle className="size-6 animate-spin text-subtle" />
            )}
          </div>
          <div className="w-full min-w-0 space-y-1.5">
            <p className="text-[12px] text-subtle">¿No puedes escanear? Ingresa esta clave manualmente:</p>
            <div className="flex items-center gap-1 rounded-lg border border-line bg-bg/60 py-1 pl-3 pr-1">
              <code className="num min-w-0 flex-1 break-all text-[12.5px] leading-relaxed tracking-wide text-fg">{grouped || "…"}</code>
              <button
                type="button"
                disabled={!data}
                onClick={async () => {
                  await navigator.clipboard.writeText(data!.secret);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="grid size-8 shrink-0 place-items-center rounded-md text-subtle hover:bg-surface-3 hover:text-fg"
                aria-label="Copiar clave"
              >
                {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </Step>

      <Step n={2} title="Ingresa el código de 6 dígitos">
        <div className="mt-3 space-y-3">
          <OtpInput value={code} onChange={setCode} onComplete={submit} disabled={loading || !data} invalid={!!error} />
          {error && <p className="text-[12.5px] text-danger animate-fade-in">{error}</p>}
          <Button size="lg" className="w-full" loading={loading} disabled={code.length !== 6} onClick={() => submit(code)}>
            Activar verificación
          </Button>
        </div>
      </Step>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-3.5">
      <span className="num grid size-6 shrink-0 place-items-center rounded-full border border-line-strong text-[11.5px] text-muted">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="text-[14px] font-medium">{title}</h3>
        {children}
      </div>
    </section>
  );
}
