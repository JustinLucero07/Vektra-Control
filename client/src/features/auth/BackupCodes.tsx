import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";

/** Muestra los códigos de respaldo (una sola vez) con opciones para copiarlos o descargarlos. */
export function BackupCodesView({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Códigos copiados");
    setTimeout(() => setCopied(false), 2000);
  };
  const download = () => {
    const body = [
      "VEKTRA CONTROL · Códigos de respaldo 2FA",
      `Generados: ${new Date().toLocaleString("es-EC")}`,
      "",
      "Cada código sirve UNA sola vez si pierdes acceso a tu app autenticadora.",
      "Guárdalos fuera de tu computadora (gestor de contraseñas o papel).",
      "",
      ...codes,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "vektra-codigos-respaldo.txt" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-bg/60 p-3">
        {codes.map((c, i) => (
          <li key={c} className="num flex items-center gap-2 rounded-lg px-2 py-1.5 text-[14px] text-fg">
            <span className="w-4 text-right text-[11px] text-subtle">{i + 1}</span>
            {c}
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" onClick={copy} icon={copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}>
          {copied ? "Copiados" : "Copiar"}
        </Button>
        <Button variant="secondary" size="sm" onClick={download} icon={<Download className="size-3.5" />}>
          Descargar .txt
        </Button>
      </div>
    </div>
  );
}
