import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { businessSchema, type Business } from "@shared/schemas";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { TextareaField } from "@/components/ui/Inputs";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { useForm } from "@/lib/useForm";

const EMPTY = { name: "", legalName: "", ruc: "", email: "", phone: "", address: "", city: "", website: "", monthlyGoal: "", paymentInfo: "" };

export function BusinessTab() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["business"], queryFn: () => api<Business>("/settings/business") });
  const f = useForm(EMPTY);
  useEffect(() => {
    if (data) f.setValues(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, (data as Record<string, unknown>)[k] ?? ""])) as typeof EMPTY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const save = async () => {
    const ok = await f.submit(businessSchema, (d) => api("/settings/business", { method: "PUT", body: d }));
    if (ok) {
      toast.success("Datos del negocio guardados");
      qc.invalidateQueries({ queryKey: ["business"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    }
  };

  return (
    <div className="grid max-w-4xl gap-6">
      <Card>
        <CardHeader title="Datos del negocio" description="Aparecen en el encabezado de los reportes en PDF y en los recibos de pago." />
        <CardBody>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
            <Field label="Nombre comercial" {...f.field("name")} />
            <Field label="Razón social" optional {...f.field("legalName")} />
            <Field label="RUC" optional inputMode="numeric" {...f.field("ruc")} />
            <Field label="Sitio web" optional {...f.field("website")} />
            <Field label="Correo" optional type="email" {...f.field("email")} />
            <Field label="Teléfono / WhatsApp" optional type="tel" {...f.field("phone")} />
            <Field label="Dirección" optional {...f.field("address")} />
            <Field label="Ciudad" optional {...f.field("city")} />
            <TextareaField
              label="Datos para pagos"
              optional
              className="sm:col-span-2"
              rows={3}
              placeholder={"Banco Pichincha · Cta. corriente 2200000000\nA nombre de: … · RUC …"}
              {...f.field("paymentInfo")}
            />
            <div className="sm:col-span-2 border-t border-line pt-4">
              <Field
                label="Meta de ingresos mensual (USD)"
                optional
                inputMode="decimal"
                placeholder="Ej. 3000"
                hint="Se muestra en el dashboard con una barra de progreso."
                className="sm:max-w-xs"
                {...f.field("monthlyGoal")}
              />
            </div>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" loading={f.submitting}>Guardar</Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
