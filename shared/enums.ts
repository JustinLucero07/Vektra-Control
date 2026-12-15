/** Valores permitidos (BD + validación) y sus etiquetas en español. */
const labels = <const T extends readonly string[]>(values: T, names: Record<T[number], string>) => ({ values, names });

export const ID_TYPES = labels(["ruc", "cedula", "pasaporte", "otro"] as const, {
  ruc: "RUC", cedula: "Cédula", pasaporte: "Pasaporte", otro: "Otro",
});
export const CLIENT_STATUS = labels(["activo", "inactivo"] as const, { activo: "Activo", inactivo: "Inactivo" });

export const PROJECT_TYPES = labels(["web", "tienda", "app", "landing", "otro"] as const, {
  web: "Sitio web", tienda: "Tienda online", app: "Aplicación", landing: "Landing page", otro: "Otro",
});
export const PROJECT_STATUS = labels(["en_desarrollo", "entregado", "mantenimiento", "pausado"] as const, {
  en_desarrollo: "En desarrollo", entregado: "Entregado", mantenimiento: "Mantenimiento", pausado: "Pausado",
});

export const VAULT_TYPES = labels(
  ["hpanel", "cpanel", "wordpress", "ftp", "sftp", "database", "registrar", "email", "social", "api_key", "payment_gateway", "otro"] as const,
  {
    hpanel: "hPanel", cpanel: "cPanel", wordpress: "WordPress admin", ftp: "FTP", sftp: "SFTP", database: "Base de datos",
    registrar: "Registrador de dominio", email: "Correo", social: "Redes sociales", api_key: "API / Key",
    payment_gateway: "Pasarela de pago", otro: "Otro",
  },
);

export const INVOICE_STATUS = labels(["pendiente", "parcial", "pagado", "vencido", "anulado"] as const, {
  pendiente: "Pendiente", parcial: "Parcial", pagado: "Pagado", vencido: "Vencido", anulado: "Anulado",
});
export const PAYMENT_METHODS = labels(["transferencia", "efectivo", "paypal", "tarjeta", "otros"] as const, {
  transferencia: "Transferencia", efectivo: "Efectivo", paypal: "PayPal", tarjeta: "Tarjeta", otros: "Otros",
});

export const EXPENSE_FREQ = labels(["mensual", "anual"] as const, { mensual: "Mensual", anual: "Anual" });

export const APP_STATUS = labels(["activa", "beta", "descontinuada"] as const, {
  activa: "Activa", beta: "Beta", descontinuada: "Descontinuada",
});
export const LICENSE_STATUS = labels(["activa", "suspendida", "revocada", "vencida"] as const, {
  activa: "Activa", suspendida: "Suspendida", revocada: "Revocada", vencida: "Vencida",
});

export const REMINDER_TYPES = labels(["dominio", "hosting", "ssl", "licencia", "cobro", "gasto", "otro"] as const, {
  dominio: "Dominio", hosting: "Hosting", ssl: "SSL", licencia: "Licencia", cobro: "Cobro", gasto: "Pago recurrente", otro: "Otro",
});
export const REMINDER_STATUS = labels(["pendiente", "hecho", "descartado"] as const, {
  pendiente: "Pendiente", hecho: "Hecho", descartado: "Descartado",
});
