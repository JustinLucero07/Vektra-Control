import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Archive, FolderKanban, KeyRound, Mail, MapPin, MessageCircle, Package, Pencil, Phone, Receipt, Wallet } from "lucide-react";
import { toast } from "sonner";
import { ID_TYPES, PAYMENT_METHODS, PROJECT_TYPES } from "@shared/enums";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Stat, ListSkeleton } from "@/components/ui/States";
import { useConfirm } from "@/components/ui/Confirm";
import { api, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { formatDate, formatUSD } from "@/lib/format";
import { ClientStatus, DueDate, InvoiceStatus, LicenseStatus, ProjectStatus } from "@/lib/status";
import { ClientForm, type Client } from "./ClientForm";

interface Detail {
  client: Client;
  projects: { id: number; name: string; type: keyof typeof PROJECT_TYPES.names; status: string; domain: string | null; domainRenewalDate: string | null; hostingRenewalDate: string | null }[];
  invoices: { id: number; number: string; concept: string; amount: string; amountPaid: string; status: string; issueDate: string; dueDate: string }[];
  payments: { id: number; amount: string; paidAt: string; method: keyof typeof PAYMENT_METHODS.names; reference: string | null; invoiceNumber: string; concept: string }[];
  licenses: { id: number; licenseKey: string; status: string; soldAt: string; expiresAt: string | null; appName: string }[];
  vaultCount: number;
  totals: { billed: string; paid: string; pending: string };
}

export function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { user } = useUser();
  const [editing, setEditing] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ["client", id], queryFn: () => api<Detail>(`/clients/${id}`) });

  if (isLoading) return <ListSkeleton rows={6} />;
  if (error || !data) return <p className="text-muted">{errorMessage(error)}</p>;
  const c = data.client;
  const whatsapp = (c.whatsapp ?? c.phone)?.replace(/\D/g, "").replace(/^0/, "593");

  const archive = async () => {
    if (!(await confirm({ title: `¿Archivar a ${c.name}?`, description: "Dejará de aparecer en las listas. Su historial de cobros y proyectos se conserva.", confirmLabel: "Archivar", danger: true }))) return;
    try {
      await api(`/clients/${c.id}`, { method: "DELETE" });
      toast.success("Cliente archivado");
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["options"] });
      navigate("/clientes");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <Link to="/clientes" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Clientes
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-semibold tracking-tight sm:text-2xl">{c.name}</h1>
              <ClientStatus s={c.status} />
            </div>
            <p className="mt-1 text-[13.5px] text-muted">
              {c.company ?? "Persona natural"}
              {c.idNumber && <> · {c.idType ? ID_TYPES.names[c.idType as keyof typeof ID_TYPES.names] : "ID"} <span className="num">{c.idNumber}</span></>}
              {" · "}cliente desde {formatDate(c.createdAt)}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            {user.role === "admin" && <Button variant="ghost" icon={<Archive className="size-4" />} onClick={archive}>Archivar</Button>}
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Editar</Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {c.email && <Chip href={`mailto:${c.email}`} icon={<Mail className="size-3.5" />}>{c.email}</Chip>}
        {c.phone && <Chip href={`tel:${c.phone}`} icon={<Phone className="size-3.5" />}>{c.phone}</Chip>}
        {whatsapp && <Chip href={`https://wa.me/${whatsapp}`} icon={<MessageCircle className="size-3.5" />}>WhatsApp</Chip>}
        {(c.address || c.city) && <Chip icon={<MapPin className="size-3.5" />}>{[c.address, c.city, c.country].filter(Boolean).join(", ")}</Chip>}
        <Chip to={`/boveda?clientId=${c.id}`} icon={<KeyRound className="size-3.5" />}>{data.vaultCount} acceso{data.vaultCount === 1 ? "" : "s"} en bóveda</Chip>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Facturado" value={formatUSD(data.totals.billed)} />
        <Stat label="Cobrado" value={formatUSD(data.totals.paid)} tone="success" />
        <Stat label="Saldo" value={formatUSD(data.totals.pending)} tone={Number(data.totals.pending) > 0 ? "warning" : undefined} />
      </div>

      {c.notes && <Card className="whitespace-pre-wrap p-5 text-[13.5px] text-muted">{c.notes}</Card>}

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Proyectos" icon={FolderKanban} count={data.projects.length} empty="Sin proyectos" link="/proyectos">
          {data.projects.map((p) => (
            <Line key={p.id} to={`/proyectos?id=${p.id}`} title={p.name} sub={`${PROJECT_TYPES.names[p.type]}${p.domain ? ` · ${p.domain}` : ""}`} aside={<ProjectStatus s={p.status} />} extra={p.domainRenewalDate && <span className="text-[12px] text-subtle">Dominio: <DueDate date={p.domainRenewalDate} /></span>} />
          ))}
        </Section>
        <Section title="Cobros" icon={Receipt} count={data.invoices.length} empty="Sin cobros" link="/cobros">
          {data.invoices.map((i) => (
            <Line key={i.id} to={`/cobros?id=${i.id}`} title={<><span className="num text-muted">{i.number}</span> · {i.concept}</>} sub={`Vence ${formatDate(i.dueDate)}`} aside={<div className="text-right"><p className="num text-[13px]">{formatUSD(i.amount)}</p><InvoiceStatus s={i.status} /></div>} />
          ))}
        </Section>
        <Section title="Pagos recibidos" icon={Wallet} count={data.payments.length} empty="Sin pagos">
          {data.payments.map((p) => (
            <Line key={p.id} title={<span className="num text-success">{formatUSD(p.amount)}</span>} sub={`${formatDate(p.paidAt)} · ${PAYMENT_METHODS.names[p.method]}${p.reference ? ` · ${p.reference}` : ""}`} aside={<span className="num text-[12px] text-subtle">{p.invoiceNumber}</span>} />
          ))}
        </Section>
        <Section title="Licencias" icon={Package} count={data.licenses.length} empty="Sin licencias" link="/apps">
          {data.licenses.map((l) => (
            <Line key={l.id} title={l.appName} sub={<span className="num">{l.licenseKey}</span>} aside={<LicenseStatus s={l.status} />} />
          ))}
        </Section>
      </div>
      {editing && <ClientForm client={c} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Chip({ href, to, icon, children }: { href?: string; to?: string; icon: ReactNode; children: ReactNode }) {
  const cls = "inline-flex h-8 max-w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-[12.5px] text-muted";
  const inner = <>{icon}<span className="truncate">{children}</span></>;
  if (to) return <Link to={to} className={`${cls} hover:border-line-strong hover:text-fg`}>{inner}</Link>;
  if (href) return <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className={`${cls} hover:border-line-strong hover:text-fg`}>{inner}</a>;
  return <span className={cls}>{inner}</span>;
}

function Section({ title, icon: Icon, count, empty, link, children }: { title: string; icon: typeof Receipt; count: number; empty: string; link?: string; children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={<span className="inline-flex items-center gap-2"><Icon className="size-4 text-subtle" />{title} <span className="num text-[12px] font-normal text-subtle">{count}</span></span>}
        action={link && <Link to={link} className="text-[12.5px] text-sky hover:text-cyan">Ver todos</Link>}
      />
      {count === 0 ? <p className="px-5 py-8 text-center text-[13px] text-subtle">{empty}</p> : <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">{children}</ul>}
    </Card>
  );
}

function Line({ title, sub, aside, extra, to }: { title: ReactNode; sub?: ReactNode; aside?: ReactNode; extra?: ReactNode; to?: string }) {
  const body = (
    <div className="flex items-center gap-3 px-5 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium">{title}</p>
        {sub && <p className="truncate text-[12.5px] text-muted">{sub}</p>}
        {extra}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  );
  return <li>{to ? <Link to={to} className="block transition-colors hover:bg-surface-2/60">{body}</Link> : body}</li>;
}
