import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CLIENT_STATUS, ID_TYPES } from "@shared/enums";
import { clientSchema } from "@shared/schemas";
import { FormDialog } from "@/components/FormDialog";
import { Field } from "@/components/ui/Field";
import { SelectField, TextareaField } from "@/components/ui/Inputs";
import { api } from "@/lib/api";
import { toOptions } from "@/lib/queries";
import { useForm } from "@/lib/useForm";

export interface Client {
  id: number; name: string; company: string | null; idType: string | null; idNumber: string | null; email: string | null;
  phone: string | null; whatsapp: string | null; address: string | null; city: string | null; country: string | null;
  notes: string | null; status: "activo" | "inactivo"; createdAt: string;
}

export function ClientForm({ client, onClose, onSaved }: { client?: Client | null; onClose: () => void; onSaved?: (id: number) => void }) {
  const qc = useQueryClient();
  const f = useForm({
    name: client?.name ?? "", company: client?.company ?? "", idType: client?.idType ?? "", idNumber: client?.idNumber ?? "",
    email: client?.email ?? "", phone: client?.phone ?? "", whatsapp: client?.whatsapp ?? "", address: client?.address ?? "",
    city: client?.city ?? "", country: client?.country ?? "Ecuador", notes: client?.notes ?? "", status: client?.status ?? "activo",
  });

  const save = async () => {
    let newId = client?.id ?? 0;
    const ok = await f.submit(clientSchema, async (data) => {
      const r = await api<{ id: number }>(client ? `/clients/${client.id}` : "/clients", { method: client ? "PATCH" : "POST", body: data });
      if (!client) newId = r.id;
    });
    if (ok) {
      toast.success(client ? "Cliente actualizado" : "Cliente creado");
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client"] });
      qc.invalidateQueries({ queryKey: ["options"] });
      onSaved?.(newId);
      onClose();
    }
  };

  return (
    <FormDialog title={client ? "Editar cliente" : "Nuevo cliente"} onClose={onClose} onSubmit={save} submitting={f.submitting}>
      <Field label="Nombre o contacto" autoFocus {...f.field("name")} />
      <Field label="Empresa" optional {...f.field("company")} />
      <SelectField label="Identificación" optional placeholder="—" options={toOptions(ID_TYPES)} {...f.field("idType")} />
      <Field label="Número RUC / cédula" optional inputMode="numeric" {...f.field("idNumber")} />
      <Field label="Correo" optional type="email" inputMode="email" {...f.field("email")} />
      <Field label="Teléfono" optional type="tel" {...f.field("phone")} />
      <Field label="WhatsApp" optional type="tel" {...f.field("whatsapp")} />
      <Field label="Ciudad" optional {...f.field("city")} />
      <Field label="Dirección" optional className="sm:col-span-2" {...f.field("address")} />
      <Field label="País" optional {...f.field("country")} />
      <SelectField label="Estado" options={toOptions(CLIENT_STATUS)} {...f.field("status")} />
      <TextareaField label="Notas" optional className="sm:col-span-2" {...f.field("notes")} />
    </FormDialog>
  );
}
