import { createServer } from "node:http";

/**
 * Si la app no puede iniciar, en vez de caerse (y que Hostinger muestre un 503 sin explicación)
 * levanta una página mínima que dice QUÉ falla y cómo arreglarlo.
 * Nunca muestra valores de variables ni contraseñas: solo nombres y códigos de error.
 */
export function startDiagnosticServer(title: string, lines: string[]) {
  const port = Number(process.env.PORT) || 3000;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Vektra Control · configuración</title></head>
<body style="background:#07090E;color:#E8ECF3;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px">
<div style="max-width:560px;background:#0D1118;border:1px solid #1E2633;border-radius:14px;padding:28px">
<p style="color:#F5B544;font-size:12px;letter-spacing:.15em;text-transform:uppercase;margin:0 0 8px">Vektra Control no pudo iniciar</p>
<h1 style="font-size:19px;margin:0 0 16px">${esc(title)}</h1>
<ul style="color:#8691A5;font-size:14px;line-height:1.6;padding-left:18px;margin:0">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<p style="color:#5B6578;font-size:12px;margin:20px 0 0">Corrige las variables de entorno en Hostinger y vuelve a desplegar.</p>
</div></body></html>`;
  createServer((_req, res) => {
    res.writeHead(500, { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" });
    res.end(html);
  }).listen(port, () => console.error(`⚠️  Modo diagnóstico en el puerto ${port}: ${title}`));
}

export interface DbContext { host: string; port: number; user: string; name: string; route: string; passwordLength: number; passwordHasSpaces: boolean }

/** Traduce errores comunes de arranque (MySQL, red) a un mensaje útil. */
export function explainStartupError(err: unknown, db?: DbContext): { title: string; lines: string[] } {
  const e = err as {
    code?: string; errno?: number; cause?: { code?: string; sqlMessage?: string; message?: string }; message?: string;
    attempts?: { route: string; code: string; message: string }[];
  };
  const code = e?.cause?.code ?? e?.code ?? "DESCONOCIDO";
  const hints: Record<string, [string, string[]]> = {
    ER_ACCESS_DENIED_ERROR: ["MySQL rechazó el usuario o la contraseña", [
      "Revisa DB_USER y DB_PASSWORD: deben ser los de hPanel → Bases de datos MySQL, con el prefijo (ej. u123456789_vektra).",
      "Si cambiaste la contraseña del usuario MySQL, actualízala también en las variables.",
      "Usa DB_HOST=localhost.",
    ]],
    ER_DBACCESS_DENIED_ERROR: ["El usuario MySQL no tiene permiso sobre esa base", ["Revisa que DB_NAME sea la base asociada a ese usuario en hPanel."]],
    ER_BAD_DB_ERROR: ["La base de datos no existe", ["Revisa DB_NAME: debe ser el nombre completo con prefijo, ej. u123456789_vektra."]],
    ECONNREFUSED: ["No se pudo conectar a MySQL", ["Usa DB_HOST=localhost y DB_PORT=3306."]],
    ENOTFOUND: ["El servidor MySQL indicado no existe", ["Revisa DB_HOST; en Hostinger normalmente es localhost."]],
    ETIMEDOUT: ["La conexión a MySQL tardó demasiado", ["Usa DB_HOST=localhost y DB_PORT=3306."]],
    BOOTSTRAP_ADMIN: ["BOOTSTRAP_ADMIN_EMAIL o BOOTSTRAP_ADMIN_PASSWORD no son válidos", [
      `Motivo: ${e?.message ?? ""}`,
      "La contraseña debe tener mínimo 12 caracteres e incluir letras Y números (ej. VektraPanel2026seguro).",
      "Corrige la variable y vuelve a desplegar. Cuando entres al panel, borra ambas variables.",
    ]],
        ER_TABLE_EXISTS_ERROR: ["Ya existen tablas pero la app no tiene registro de migraciones", [
      "Probablemente se crearon tablas a medias o a mano sin la tabla __migrations.",
      "Solución: en phpMyAdmin borra todas las tablas de la base y vuelve a desplegar (la app las crea sola), o importa db/vektra-control-completo.sql completo en una base vacía.",
    ]],
  };
  const [title, lines] = hints[code] ?? ["Error al iniciar", [`Código: ${code}. Revisa los registros (logs) de la app en Hostinger.`]];
  const extra: string[] = [];
  // "Access denied for user 'u'@'origen'": el origen dice cómo vio MySQL la conexión.
  const seenFrom = (e?.cause?.sqlMessage ?? e?.message ?? "").match(/@'([^']+)'/)?.[1];
  if (seenFrom) extra.push(`MySQL vio la conexión desde: ${seenFrom}`);
  // Detalle de cada forma de conexión probada (socket y TCP).
  for (const a of e?.attempts ?? []) extra.push(`Intento por ${a.route}: ${a.code} — ${a.message}`);
  // Para errores sin código conocido, mostrar el mensaje real.
  if (!hints[code] && !e?.attempts) extra.push(`Mensaje: ${String(e?.cause?.message ?? e?.message ?? err).slice(0, 300)}`);
  if (db) {
    extra.push(
      `Configuración: DB_HOST=${db.host} · DB_PORT=${db.port}`,
      `DB_USER=${db.user} · DB_NAME=${db.name}`,
      `DB_PASSWORD recibida: ${db.passwordLength} caracteres${db.passwordHasSpaces ? " (¡tiene espacios al inicio o al final!)" : ""}`,
    );
  }
  return { title, lines: [...lines, ...extra, `Código técnico: ${code}`] };
}
