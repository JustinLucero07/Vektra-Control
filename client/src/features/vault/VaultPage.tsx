import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AtSign, Check, Copy, CreditCard, Database, Eye, EyeOff, FolderUp, Globe, KeyRound, KeySquare, LayoutPanelTop,
  Mail, Pencil, Plus, Server, ExternalLink, StickyNote, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { VAULT_TYPES } from "@shared/enums";
import { PageHeader } from "@/layouts/AppShell";
import { Button } from "@/components/ui/Button";
import { FilterSelect, SearchInput } from "@/components/ui/Inputs";
import { EmptyState, ListSkeleton } from "@/components/ui/States";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { toOptions, useClientOptions } from "@/lib/queries";
import { useReauth } from "@/features/auth/ReauthProvider";
import { VaultForm } from "./VaultForm";
import { useNewParam } from "@/lib/useNewParam";

export interface VaultEntry {
  id: number; title: string; type: (typeof VAULT_TYPES.values)[number]; clientId: number | null; projectId: number | null;
  url: string | null; username: string | null; hasNotes: boolean; assistantVisible: boolean; lastRevealedAt: string | null;
  updatedAt: string; clientName: string | null; projectName: string | null; tags: string[];
}

export const VAULT_ICONS: Record<VaultEntry["type"], LucideIcon> = {
  hpanel: LayoutPanelTop, cpanel: LayoutPanelTop, wordpress: Globe, ftp: FolderUp, sftp: FolderUp, database: Database,
  registrar: Globe, email: Mail, social: AtSign, api_key: KeySquare, payment_gateway: CreditCard, otro: KeyRound,
};

const REVEAL_SECONDS = 30;

export function VaultPage() {
  const { user } = useUser();
  const isAdmin = user.role === "admin";
  const [urlQ] = useSearchParams();
  const [q, setQ] = useState(urlQ.get("q") ?? "");
  const [debounced, setDebounced] = useState(urlQ.get("q") ?? "");
  const [type, setType] = useState("");
  const [urlParams] = useSearchParams();
  const [clientId, setClientId] = useState(urlParams.get("clientId") ?? "");
  const [editing, setEditing] = useState<VaultEntry | "new" | null>(null);
  const clients = useClientOptions();
  const [creating, setCreating] = useNewParam();
  useEffect(() => {
    if (creating && isAdmin) {
      setEditing("new");
      setCreating(false);
    }
  }, [creating, setCreating, isAdmin]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams();
  if (debounced) params.set("q", debounced);
  if (type) params.set("type", type);
  if (clientId) params.set("clientId", clientId);

  const { data, isLoading } = useQuery({
    queryKey: ["vault", debounced, type, clientId],
    queryFn: () => api<VaultEntry[]>(`/vault?${params}`),
    placeholderData: (prev) => prev,
  });

  const filtered = !!(debounced || type || clientId);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Bóveda de accesos"
        description="Credenciales de tus clientes, cifradas con AES-256. Cada revelado queda registrado."
        actions={isAdmin && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Nuevo acceso</Button>}
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_200px_220px]">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, usuario, URL, cliente o etiqueta…" />
        <FilterSelect label="Todos los tipos" value={type} onChange={setType} options={toOptions(VAULT_TYPES)} />
        <FilterSelect label="Todos los clientes" value={clientId} onChange={setClientId} options={clients.data ?? []} />
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : !data?.length ? (
        <EmptyState
          icon={KeyRound}
          title={filtered ? "Sin resultados" : "La bóveda está vacía"}
          description={filtered ? "Prueba con otra búsqueda o quita los filtros." : "Guarda aquí los accesos de hPanel, WordPress, FTP, correos y más."}
          action={!filtered && isAdmin && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Agregar el primero</Button>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.map((e) => (
            <VaultCard key={e.id} entry={e} onEdit={isAdmin ? () => setEditing(e) : undefined} onTag={(t) => setQ(t)} />
          ))}
        </div>
      )}
      {data && data.length > 0 && (
        <p className="mt-4 text-center text-[12px] text-subtle">
          <span className="num">{data.length}</span> acceso{data.length === 1 ? "" : "s"}
        </p>
      )}

      {editing && <VaultForm entry={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-surface-3 hover:text-fg"
      aria-label={label}
      title={label}
    >
      {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function VaultCard({ entry, onEdit, onTag }: { entry: VaultEntry; onEdit?: () => void; onTag: (t: string) => void }) {
  const qc = useQueryClient();
  const { withReauth } = useReauth();
  const [revealed, setRevealed] = useState<{ secret: string; notes: string | null } | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState<"view" | "copy" | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const Icon = VAULT_ICONS[entry.type];

  useEffect(() => () => clearInterval(timer.current), []);

  const hide = () => {
    clearInterval(timer.current);
    setRevealed(null);
  };

  const fetchSecret = (purpose: "view" | "copy") =>
    withReauth(() => api<{ secret: string; notes: string | null }>(`/vault/${entry.id}/reveal`, { method: "POST", body: { purpose } }));

  const reveal = async () => {
    if (revealed) return hide();
    setBusy("view");
    try {
      const data = await fetchSecret("view");
      if (!data) return;
      setRevealed(data);
      setLeft(REVEAL_SECONDS);
      clearInterval(timer.current);
      timer.current = setInterval(() => {
        setLeft((s) => {
          if (s <= 1) {
            hide();
            return 0;
          }
          return s - 1;
        });
      }, 1000);
      qc.invalidateQueries({ queryKey: ["audit"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    setBusy("copy");
    try {
      const data = revealed ?? (await fetchSecret("copy"));
      if (!data) return;
      await navigator.clipboard.writeText(data.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast.success("Contraseña copiada", { description: "Se borrará del portapapeles en 30 segundos." });
      // Limpia el portapapeles si todavía contiene el secreto.
      setTimeout(async () => {
        try {
          if ((await navigator.clipboard.readText()) === data.secret) await navigator.clipboard.writeText("");
        } catch {
          /* el navegador puede no permitir leer el portapapeles */
        }
      }, 30_000);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="group rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
      <header className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-sky">
          <Icon className="size-[18px]" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14.5px] font-semibold tracking-tight">{entry.title}</h3>
          <p className="truncate text-[12.5px] text-muted">
            {VAULT_TYPES.names[entry.type]}
            {entry.clientName && <> · {entry.clientName}</>}
            {entry.projectName && <> · {entry.projectName}</>}
          </p>
        </div>
        {onEdit && (
          <button onClick={onEdit} className="grid size-8 place-items-center rounded-lg text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Editar ${entry.title}`}>
            <Pencil className="size-4" />
          </button>
        )}
      </header>

      <dl className="mt-4 space-y-1.5 text-[13px]">
        {entry.url && (
          <Row label="URL">
            <a href={entry.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 text-sky hover:text-cyan">
              <span className="truncate">{entry.url.replace(/^https?:\/\//, "")}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
          </Row>
        )}
        {entry.username && (
          <Row label="Usuario">
            <span className="num min-w-0 flex-1 truncate">{entry.username}</span>
            <CopyButton value={entry.username} label="Copiar usuario" />
          </Row>
        )}
        <Row label="Clave">
          <span className={cn("num min-w-0 flex-1 truncate", !revealed && "tracking-[0.2em] text-subtle")}>
            {revealed ? revealed.secret : "••••••••••••"}
          </span>
          {revealed && <span className="num text-[11px] text-subtle" aria-live="polite">{left}s</span>}
          <button
            onClick={reveal}
            disabled={busy !== null}
            className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-50"
            aria-label={revealed ? "Ocultar contraseña" : "Revelar contraseña"}
            title={revealed ? "Ocultar" : "Revelar"}
          >
            {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
          <button
            onClick={copy}
            disabled={busy !== null}
            className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-50"
            aria-label="Copiar contraseña"
            title="Copiar"
          >
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          </button>
        </Row>
      </dl>

      {revealed?.notes && (
        <div className="mt-3 flex gap-2 rounded-lg border border-line bg-bg/50 p-3 text-[12.5px] text-muted animate-fade-in">
          <StickyNote className="mt-0.5 size-3.5 shrink-0 text-subtle" />
          <p className="whitespace-pre-wrap break-words">{revealed.notes}</p>
        </div>
      )}

      <footer className="mt-3 flex flex-wrap items-center gap-1.5">
        {entry.tags.map((t) => (
          <button key={t} onClick={() => onTag(t)} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-[11.5px] text-muted hover:text-fg">
            #{t}
          </button>
        ))}
        {entry.hasNotes && !revealed && (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-subtle"><StickyNote className="size-3" /> con notas</span>
        )}
        <span className="ml-auto text-[11.5px] text-subtle">
          {entry.lastRevealedAt ? `revelado ${timeAgo(entry.lastRevealedAt)}` : "nunca revelado"}
        </span>
      </footer>
    </article>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex h-8 items-center gap-2 rounded-lg bg-surface-2/60 pl-3 pr-1">
      <dt className="w-14 shrink-0 text-[11.5px] text-subtle">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-1">{children}</dd>
    </div>
  );
}

