import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { OtpInput } from "@/components/ui/OtpInput";
import { Field } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { api, ApiError, errorMessage } from "@/lib/api";
import { ME_KEY } from "@/lib/auth";
import type { MeResponse } from "@shared/auth";

type Ctx = {
  /** Ejecuta una acción sensible; si el servidor pide reconfirmar identidad, muestra el diálogo y reintenta. */
  withReauth: <T>(action: () => Promise<T>) => Promise<T | undefined>;
};
const ReauthContext = createContext<Ctx | null>(null);

export function ReauthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"code" | "password">("code");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ask = () =>
    new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setCode("");
      setPassword("");
      setError("");
      setMode("code");
      setOpen(true);
    });

  const close = (ok: boolean) => {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const submit = async (body: { code: string } | { password: string }) => {
    setLoading(true);
    setError("");
    try {
      const res = await api<{ reauthValidUntil: string }>("/auth/reauth", { method: "POST", body });
      qc.setQueryData<MeResponse | null>(ME_KEY, (me) => (me ? { ...me, session: { ...me.session, reauthValidUntil: res.reauthValidUntil } } : me));
      close(true);
    } catch (e) {
      setError(errorMessage(e));
      setCode("");
      if (e instanceof ApiError && e.code === "locked") close(false);
    } finally {
      setLoading(false);
    }
  };

  const withReauth = useCallback(async <T,>(action: () => Promise<T>) => {
    try {
      return await action();
    } catch (e) {
      if (e instanceof ApiError && e.code === "reauth_required") {
        if (await ask()) return action();
        return undefined;
      }
      throw e;
    }
  }, []);

  return (
    <ReauthContext.Provider value={{ withReauth }}>
      {children}
      <Dialog
        open={open}
        onClose={() => close(false)}
        size="sm"
        title="Confirma que eres tú"
        description="Por seguridad, esta acción requiere verificar tu identidad. Valdrá por 10 minutos."
      >
        <div className="mb-5 grid size-11 place-items-center rounded-xl bg-sky/10 text-sky">
          <ShieldCheck className="size-5" />
        </div>
        {mode === "code" ? (
          <div className="space-y-3">
            <OtpInput value={code} onChange={setCode} onComplete={(c) => submit({ code: c })} disabled={loading} invalid={!!error} autoFocus />
            {error && <p className="text-[12.5px] text-danger">{error}</p>}
            <Button className="w-full" loading={loading} disabled={code.length !== 6} onClick={() => submit({ code })}>
              Confirmar
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ password });
            }}
          >
            <Field label="Contraseña" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} autoFocus />
            <Button type="submit" className="w-full" loading={loading} disabled={!password}>
              Confirmar
            </Button>
          </form>
        )}
        <button
          onClick={() => {
            setMode(mode === "code" ? "password" : "code");
            setError("");
          }}
          className="mt-4 text-[13px] font-medium text-sky hover:text-cyan"
        >
          {mode === "code" ? "Usar mi contraseña" : "Usar código 2FA"}
        </button>
      </Dialog>
    </ReauthContext.Provider>
  );
}

export function useReauth() {
  const ctx = useContext(ReauthContext);
  if (!ctx) throw new Error("useReauth fuera de ReauthProvider");
  return ctx;
}
