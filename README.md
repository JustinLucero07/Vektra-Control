<p align="center">
  <img src="brand/vektra-wordmark-white.png" alt="Vektra Systems" height="48">
</p>

<h3 align="center">Vektra Control</h3>
<p align="center">Panel de administración privado de VektraSystems: clientes, proyectos, bóveda de accesos, cobros, gastos, apps, recordatorios y reportes.</p>

---

> ⚠️ **ADVERTENCIA IMPORTANTE: `VAULT_KEY`**
>
> Las contraseñas y notas de la bóveda (y el secreto de tu 2FA) se cifran con la variable `VAULT_KEY`.
> **Si pierdes esa clave, las credenciales guardadas NO se pueden recuperar**, ni siquiera con un respaldo de MySQL.
> Guarda una copia de `VAULT_KEY` en tu gestor de contraseñas personal, fuera del servidor y fuera de GitHub, apenas la generes.
> La única excepción es el respaldo cifrado de **Ajustes → Respaldo** con la opción «Incluir contraseñas»: ese archivo sí sirve sin `VAULT_KEY`.

---

## Índice

1. [Módulos](#módulos)
2. [Desarrollo local](#desarrollo-local)
3. [Despliegue en Hostinger, paso a paso](#despliegue-en-hostinger-paso-a-paso)
4. [Tablas de la base de datos (SQL)](#tablas-de-la-base-de-datos-sql)
5. [Primer administrador](#primer-administrador)
6. [Cron: cobros recurrentes y avisos por correo](#cron-cobros-recurrentes-y-avisos-por-correo)
7. [Respaldos](#respaldos)
8. [Seguridad](#seguridad)
9. [Roles: administrador y asistente](#roles-administrador-y-asistente)
10. [Comandos](#comandos)
11. [Estructura del proyecto](#estructura-del-proyecto)

---

## Módulos

| Módulo | Qué hace |
|---|---|
| **Dashboard** | Ingresos del mes y del año, monto por cobrar y vencido, gastos y utilidad, gráfica de 12 meses, renovaciones de los próximos 30 días y cobros pendientes |
| **Clientes** | Contacto, empresa, RUC o cédula, notas y una ficha con el historial de proyectos, cobros, pagos, licencias y accesos |
| **Proyectos** | Tipo, tecnología, estado, dominio, hosting, fechas de renovación (dominio, hosting y SSL), precio y plan de mantenimiento mensual |
| **Bóveda** | Accesos cifrados con AES-256-GCM. Búsqueda rápida, etiquetas, revelar o copiar con reconfirmación y auditoría, y ocultado automático a los 30 s |
| **Apps y licencias** | Tus productos: versión, precio, demo y repositorio. Licencias vendidas con clave `VK-XXXX-…`, estado y vencimiento |
| **Cobros y pagos** | Numeración `VK-2026-0001`, abonos parciales y estado automático (pendiente, parcial, pagado, vencido o anulado). Los mantenimientos generan un cobro cada mes sin duplicarse |
| **Gastos** | Por categoría, con gastos recurrentes mensuales o anuales que se registran solos |
| **Recordatorios** | Vencimientos de dominios, hosting, SSL, licencias, cobros y pagos, más recordatorios manuales. Aviso opcional por correo |
| **Reportes** | Ingresos, cobros, gastos y resumen por cliente, filtrados por fechas y cliente. Se exportan a **Excel (.xlsx)** o **CSV** |
| **Ajustes** | Perfil, contraseña, 2FA, sesiones, usuarios, auditoría y respaldo cifrado |

## Desarrollo local

```bash
npm install

# MySQL local con Docker (o usa uno que ya tengas instalado)
docker run -d --name vektra-mysql -p 3307:3306 \
  -e MYSQL_ROOT_PASSWORD=rootdev -e MYSQL_DATABASE=vektra_control \
  -e MYSQL_USER=vektra -e MYSQL_PASSWORD=vektradev mysql:8.0

cp .env.example .env
npm run gen:keys          # copia SESSION_SECRET, VAULT_KEY y CRON_TOKEN al .env
```

Valores de `.env` para desarrollo:

```ini
NODE_ENV=development
APP_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=vektra
DB_PASSWORD=vektradev
DB_NAME=vektra_control
```

```bash
npm run db:migrate        # crea las tablas
npm run create-admin      # crea tu usuario
npm run db:seed           # (opcional) datos de ejemplo; no corre en producción
npm run dev               # http://localhost:5173
```

## Despliegue en Hostinger, paso a paso

> Los nombres de los menús de hPanel pueden variar un poco según la versión.

### Paso 1. Crear la base de datos y anotar las credenciales

1. Entra a **hPanel → Sitios web → (vektrasystems.com) → Bases de datos → Bases de datos MySQL**.
2. En «Crear nueva base de datos MySQL y usuario» completa:
   - **Nombre de la base de datos:** `vektra` (Hostinger le agrega un prefijo, por ejemplo `u123456789_vektra`).
   - **Usuario:** `vektra` (quedará como `u123456789_vektra`).
   - **Contraseña:** una fuerte. Usa el generador y guárdala en tu gestor de contraseñas.
3. Pulsa **Crear**. En la lista de abajo verás el nombre completo de la base y del usuario, **con el prefijo**.

Estos datos van a las variables de entorno así:

| Variable | Valor | Ejemplo |
|---|---|---|
| `DB_HOST` | `localhost` (la app y la BD están en el mismo hosting) | `localhost` |
| `DB_PORT` | `3306` | `3306` |
| `DB_NAME` | nombre completo **con prefijo** | `u123456789_vektra` |
| `DB_USER` | usuario completo **con prefijo** | `u123456789_vektra` |
| `DB_PASSWORD` | la contraseña del punto 2 | `••••••••` |

> Si la app no conecta con `localhost`, usa el «Host» que muestra hPanel en esa misma sección (algo como `srv1234.hstgr.io` o una IP).

### Paso 2. Subir el código a GitHub

1. Crea un repositorio **privado** en GitHub, por ejemplo `vektra-control`.
2. En tu computadora, dentro del proyecto:

```bash
git remote add origin https://github.com/TU_USUARIO/vektra-control.git
git push -u origin main
```

`.env` nunca se sube porque está en `.gitignore`. Antes del primer push revisa `git status` para confirmarlo.

### Paso 3. Crear la app web y el subdominio `panel.vektrasystems.com`

**Opción recomendada: crear el subdominio desde la propia app web.**

1. hPanel → **Sitios web → Agregar sitio web → App web Node.js**.
2. Elige **Importar repositorio de Git** o **Conectar con GitHub**, autoriza a Hostinger y selecciona el repositorio `vektra-control` y la rama `main`.
3. Cuando te pida el dominio, elige **usar un subdominio** de `vektrasystems.com` y escribe `panel`.

**Si la app web solo te deja elegir dominios que ya existen,** crea primero el subdominio con el diálogo «Agregar subdominio» de hPanel (Dominios → Subdominios):

- **Subdominio:** `panel` (queda como `panel.vektrasystems.com`).
- **Carpeta:** deja la que propone (`/public_html/panel`). La app Node.js no la usa, así que da igual.
- Pulsa **Agregar subdominio** y vuelve al punto 1 para elegirlo en la app web.

> No subas archivos a esa carpeta a mano: todo el tráfico de `panel.vektrasystems.com` lo atiende la app Node.js.

4. **Configuración de compilación:**

   | Campo | Valor |
   |---|---|
   | Versión de Node.js | **20.x** o **22.x** |
   | Comando de instalación | `npm install` |
   | Comando de compilación | `npm run build` |
   | Comando de inicio | `npm start` |
   | Archivo de entrada | `server.js` (viene así por defecto; arranca `dist/server/index.js`) |

### Paso 4. Variables de entorno

En la configuración de la app web, en **Variables de entorno**, agrega todas las variables siguientes. Copia `SESSION_SECRET`, `VAULT_KEY` y `CRON_TOKEN` desde la salida de `npm run gen:keys` en tu computadora.

```ini
NODE_ENV=production
APP_URL=https://panel.vektrasystems.com
APP_TIMEZONE=America/Guayaquil
DB_HOST=localhost
DB_PORT=3306
DB_USER=u123456789_vektra
DB_PASSWORD=tu-contraseña-de-mysql
DB_NAME=u123456789_vektra
DB_SSL=false
DB_CONNECTION_LIMIT=5
SESSION_SECRET=...
VAULT_KEY=...
CRON_TOKEN=...
SESSION_IDLE_MINUTES=30
SESSION_MAX_HOURS=12
TRUST_PROXY=1
AUTO_MIGRATE=true
# Opcional: avisos por correo (ver más abajo)
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=panel@vektrasystems.com
SMTP_PASSWORD=...
SMTP_FROM=Vektra Control <panel@vektrasystems.com>
ALERT_EMAIL=tu-correo@gmail.com
```

No definas `PORT`: Hostinger lo asigna solo.

### Paso 5. Desplegar y verificar

1. Pulsa **Desplegar**. Al arrancar, la app **crea todas las tablas sola** (`AUTO_MIGRATE=true`).
2. Activa el **SSL** del subdominio en hPanel → Seguridad → SSL, si no se activó automáticamente.
3. Comprueba:
   - `https://panel.vektrasystems.com/api/health` debe responder `{"ok":true}`.
   - `https://panel.vektrasystems.com/robots.txt` debe mostrar `Disallow: /`.
4. Crea tu usuario ([Primer administrador](#primer-administrador)) e inicia sesión. El panel te pedirá configurar Google Authenticator.

Desde ese momento, cada `git push` a `main` vuelve a desplegar la app automáticamente.

## Tablas de la base de datos (SQL)

**No hace falta crear las tablas a mano:** la app las crea al arrancar.

Si aun así prefieres crearlas tú, el archivo **[`db/vektra-control-completo.sql`](db/vektra-control-completo.sql)** contiene el SQL de **todas** las tablas en un solo archivo, junto con las categorías iniciales de gastos y el registro de migraciones (para que la app sepa que ya existen). Está probado en MySQL 8 y en MariaDB 11.

Para importarlo:

1. hPanel → Bases de datos → **phpMyAdmin** → entra a tu base `u123456789_vektra`.
2. Pestaña **Importar** → selecciona `db/vektra-control-completo.sql` → **Continuar**.
   - También puedes abrir el archivo, copiar todo su contenido y pegarlo en la pestaña **SQL**.
3. Deberías ver **22 tablas**: 21 de la app más `__migrations`.

| Grupo | Tablas |
|---|---|
| Seguridad | `users`, `backup_codes`, `sessions`, `login_attempts`, `audit_logs`, `settings` |
| Clientes y bóveda | `clients`, `projects`, `vault_entries`, `tags`, `vault_entry_tags` |
| Finanzas y apps | `invoices`, `payments`, `recurring_charges`, `expenses`, `expense_categories`, `apps`, `licenses` |
| Recordatorios | `reminders`, `reminder_dismissals`, `notification_log` |

Si cambias el esquema en el futuro, regenera el archivo con `npm run db:generate` seguido de `npm run db:sql`.

## Primer administrador

**Opción A, por SSH:** hPanel → Avanzado → Acceso SSH. Luego:

```bash
cd ~/ruta/de/la/app     # hPanel muestra la ruta de la app
npm run create-admin
```

**Opción B, sin SSH:**

1. Agrega `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` en las variables de entorno (contraseña de mínimo 12 caracteres, con letras y números) y redespliega o reinicia la app. El admin se crea **solo si no hay ningún usuario**.
2. Inicia sesión y configura el 2FA.
3. **Borra esas dos variables** y reinicia la app.

Para agregar un asistente, entra a **Ajustes → Usuarios** dentro del panel.

## Cron: cobros recurrentes y avisos por correo

La app ejecuta sus tareas programadas al arrancar y cada 6 horas mientras está encendida:

- generar los cobros de mantenimiento y los gastos recurrentes,
- marcar cobros vencidos y licencias expiradas,
- enviar avisos por correo,
- limpiar sesiones.

Para que corran aunque la app haya estado dormida, crea también un cron en hPanel:

1. hPanel → **Avanzado → Cron Jobs** → tipo **Personalizado**.
2. Comando (reemplaza `TU_CRON_TOKEN`):

   ```bash
   curl -fsS -X POST -H "Authorization: Bearer TU_CRON_TOKEN" https://panel.vektrasystems.com/api/cron/run > /dev/null
   ```

3. Frecuencia: **una vez al día**, por ejemplo a las 07:00. Las tareas no duplican nada aunque corran varias veces.

**Avisos por correo:** con las variables `SMTP_*` y `ALERT_EMAIL` configuradas, recibes un solo correo de resumen cuando algo cruza los 30 días, 7 días o 1 día antes de vencer, o cuando ya venció. Cada aviso se envía una sola vez.

Para la cuenta de correo, usa una de Hostinger (hPanel → Correos → crear `panel@vektrasystems.com`) con `smtp.hostinger.com`, puerto `465` y SSL.

## Respaldos

1. **Automáticos de Hostinger:** hPanel → Archivos → Copias de seguridad (incluyen MySQL).
2. **De MySQL:** phpMyAdmin → Exportar, o por SSH: `mysqldump -u USUARIO -p BASE > vektra-$(date +%F).sql`.
3. **Respaldo cifrado del panel:** Ajustes → Respaldo.
   - Descarga un JSON con todas las tablas, cifrado con AES-256-GCM y una frase de paso que eliges tú.
   - Si marcas «Incluir contraseñas de la bóveda», van descifradas **dentro** del archivo cifrado, así que el respaldo sirve aunque se pierda la `VAULT_KEY`.
   - Para abrirlo en tu computadora:

     ```bash
     npm run backup:decrypt -- vektra-respaldo-2026-12-15-10-30.json
     ```

> Ten en cuenta que en los respaldos de MySQL (puntos 1 y 2) las contraseñas de la bóveda siguen cifradas con `VAULT_KEY`. Guarda la clave por separado.

## Seguridad

| Medida | Detalle |
|---|---|
| Contraseñas | bcrypt cost 12, mínimo 12 caracteres |
| 2FA | TOTP obligatorio, con protección contra reutilizar un código y 10 códigos de respaldo de un solo uso. Un admin puede reiniciar el 2FA de otro usuario |
| Bloqueo | 5 fallos (contraseña o 2FA) en 15 min bloquean la cuenta 15 min, sin revelar si el correo existe |
| Rate limit | 20 intentos de acceso cada 15 min por IP y 300 peticiones por minuto en la API |
| Sesiones | Cookie `__Host-` (`httpOnly`, `secure`, `sameSite=strict`). En la BD solo se guarda el HMAC del token. Se cierran tras 30 min de inactividad (también en pantalla) y duran como máximo 12 h |
| CSRF | Token por sesión en una cabecera, más verificación del `Origin` |
| Cabeceras | helmet: CSP estricta sin CDN externos, HSTS, `frame-ancestors 'none'`, `no-referrer`, `X-Robots-Tag: noindex` y `robots.txt` con `Disallow: /` |
| Bóveda | AES-256-GCM con un IV aleatorio por valor. El AAD liga cada valor a su registro y campo. Revelar o copiar pide reconfirmar la identidad si pasaron más de 10 min y queda auditado. El portapapeles se limpia a los 30 s |
| Auditoría | Toda acción queda registrada: quién, qué, cuándo, IP y navegador. Nunca guarda secretos |
| Rotar `VAULT_KEY` | Pon la clave actual en `VAULT_KEY_PREVIOUS`, define una `VAULT_KEY` nueva, ejecuta `npm run vault:rotate` y luego borra `VAULT_KEY_PREVIOUS` |

## Roles: administrador y asistente

| | Admin | Asistente |
|---|---|---|
| Dashboard | Completo | Sin gastos ni utilidad |
| Clientes, proyectos, recordatorios | Todo | Ver, crear y editar; no archivar |
| Cobros | Todo | Ver y registrar abonos |
| Bóveda | Todo | Solo ver los accesos marcados «Visible para el asistente» |
| Apps y licencias | Todo | Solo ver |
| Gastos, reportes, usuarios, auditoría, respaldo | ✓ | ✗ |

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo con recarga en vivo (http://localhost:5173) |
| `npm run build` | Compila la interfaz y el servidor en `dist/` |
| `npm start` | Arranca en producción |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:generate` | (desarrollo) Genera una migración a partir de cambios en el esquema |
| `npm run db:sql` | Regenera `db/vektra-control-completo.sql` |
| `npm run db:seed` | Datos de ejemplo (solo en desarrollo) |
| `npm run create-admin` | Crea un usuario desde la consola (`-- --role assistant` para un asistente) |
| `npm run gen:keys` | Genera `SESSION_SECRET`, `VAULT_KEY` y `CRON_TOKEN` |
| `npm run vault:rotate` | Vuelve a cifrar la bóveda con una `VAULT_KEY` nueva |
| `npm run backup:decrypt -- archivo.json` | Descifra un respaldo del panel |
| `npm run typecheck` | Revisión de tipos TypeScript |

## Estructura del proyecto

```
├── server/             API Express (TypeScript)
│   ├── config/         variables de entorno validadas con Zod
│   ├── db/             conexión MySQL, esquema Drizzle y migrador
│   ├── jobs/           tareas programadas (recurrentes, vencimientos, correo)
│   ├── lib/            cifrado, contraseñas, TOTP, sesiones, auditoría, fechas, dinero
│   ├── middleware/     autenticación, seguridad, validación, errores
│   └── modules/        auth, vault, clients, projects, invoices, expenses, apps,
│                       reminders, dashboard, reports, backup, users, settings, audit, cron
├── client/             interfaz React + Vite + Tailwind
│   ├── public/         robots.txt, manifest, íconos y logos
│   └── src/            componentes, pantallas por módulo y estilos
├── shared/             validaciones Zod y enums compartidos por servidor y cliente
├── db/
│   ├── migrations/     migraciones SQL versionadas
│   └── vektra-control-completo.sql   todas las tablas en un solo archivo
├── scripts/            migrate, create-admin, seed, gen-keys, vault-rotate, backup-decrypt, export-sql
├── brand/              logos transparentes
└── docs/               propuesta de la fase 1
```
