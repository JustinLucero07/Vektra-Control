# Vektra Control — Fase 1: Propuesta

Esquema de base de datos, estructura del proyecto, decisiones técnicas y sistema de diseño.
**Nada de esto está implementado todavía.** Revísalo y apruébalo (o pide cambios) antes de pasar a la Fase 2.

---

## 1. Decisiones técnicas clave

| Tema | Decisión | Por qué |
|---|---|---|
| Lenguaje | **TypeScript** en servidor, cliente y validaciones compartidas | Menos errores; los esquemas Zod se escriben una vez y los usan backend y frontend |
| Estructura | **Un solo `package.json`** en la raíz | Hostinger "App web" instala, compila y arranca un solo proyecto |
| Compilación | `vite build` (cliente) + `tsup` (servidor) → carpeta `dist/` | `npm run build` y `npm start` = `node dist/server/index.js` |
| Contraseñas | **bcryptjs, cost 12** (JavaScript puro) | argon2 necesita binario nativo compilado; en hosting compartido suele fallar al instalar |
| 2FA | `otplib` (TOTP) + `qrcode` (JS puro) | Compatible con Google Authenticator |
| Sesiones | **Propias, guardadas en MySQL** (tabla `sessions`) | `express-session` con MemoryStore pierde sesiones al reiniciar y tiene fugas de memoria; sin Redis |
| Cookie | `__Host-vk_sid`: httpOnly, secure, sameSite=strict, path=/ | El prefijo `__Host-` impide que otro subdominio la sobrescriba |
| Expiración | 30 min de inactividad, 12 h como máximo absoluto | Configurable por env |
| CSRF | Token por sesión enviado en cabecera `X-CSRF-Token` + verificación de `Origin` | Defensa en capas además de sameSite=strict |
| Rate limiting | `express-rate-limit` en memoria (un solo proceso, sin Redis) + bloqueo de cuenta en BD tras 5 fallos (15 min) | El bloqueo sobrevive a reinicios |
| Cifrado de la bóveda | **AES-256-GCM**, IV aleatorio de 12 bytes por campo, tag de 16 bytes, AAD que liga el valor a su campo | Formato `v1.<iv>.<tag>.<cifrado>` (base64) con versión de clave, que permite rotar `VAULT_KEY` con `npm run vault:rotate` |
| Secreto TOTP | También cifrado con `VAULT_KEY` | Un volcado de la BD no permite saltarse el 2FA |
| Tareas programadas | Endpoint `POST /api/cron/run` protegido con `CRON_TOKEN`, llamado por el cron de hPanel; además se ejecuta al iniciar sesión | Sin workers aparte; los cobros recurrentes se generan aunque el cron falle |
| Excel | `exceljs` (JS puro) | Exporta `.xlsx` y `.csv` |
| Frontend | React 18 + React Router + TanStack Query + Tailwind + Recharts + lucide-react | Ligero, con caché de datos y gráficas |
| Fuentes | Inter (texto) y JetBrains Mono (montos, claves de licencia), alojadas en el propio servidor | Sin CDN externo, así la CSP de helmet sigue siendo estricta |

Todo el dinero se guarda como `DECIMAL(12,2)`, nunca como float. Las fechas de negocio son `DATE` y las marcas de tiempo, `DATETIME` en UTC. La zona horaria de la interfaz es America/Guayaquil (configurable).

---

## 2. Esquema de base de datos (MySQL / Drizzle)

Leyenda: 🔒 = cifrado con AES-256-GCM · FK = clave foránea · `*` = obligatorio.
Todas las tablas de negocio tienen `created_at`, `updated_at` y, donde aplica, `deleted_at` (borrado suave, para no perder historial).

### 2.1 Usuarios y seguridad

**users**
| Campo | Tipo | Notas |
|---|---|---|
| id* | INT PK | |
| email* | VARCHAR(190) UNIQUE | |
| name* | VARCHAR(120) | |
| password_hash* | VARCHAR(100) | bcrypt cost 12 |
| role* | ENUM('admin','assistant') | |
| totp_secret_enc | TEXT 🔒 | null hasta activar el 2FA |
| totp_enabled* | BOOLEAN | El 2FA es obligatorio: sin él solo se puede entrar a la pantalla de configuración del 2FA |
| failed_attempts* | TINYINT | se reinicia al entrar bien |
| locked_until | DATETIME | bloqueo tras 5 fallos |
| password_changed_at | DATETIME | cambiar la contraseña invalida las demás sesiones |
| last_login_at / last_login_ip | DATETIME / VARCHAR(45) | |
| is_active* | BOOLEAN | |

**backup_codes**: id, user_id FK, code_hash (bcrypt), used_at. Se generan 10 códigos, se muestran una sola vez y cada uno sirve una vez.

**sessions**
| Campo | Tipo | Notas |
|---|---|---|
| id* | CHAR(64) PK | SHA-256 del token; el token real solo existe en la cookie |
| user_id* | FK users | |
| mfa_verified* | BOOLEAN | contraseña correcta pero sin 2FA = sesión "a medias" |
| csrf_token* | CHAR(64) | |
| reauth_at | DATETIME | última reconfirmación (para "revelar" en la bóveda, ventana de 10 min) |
| ip, user_agent | | |
| created_at, last_activity_at, expires_at | DATETIME | |

**login_attempts**: id, email, ip, success, reason, created_at. Sirve para el bloqueo y para mostrar en Ajustes los intentos recientes.

**audit_logs**
| Campo | Tipo | Notas |
|---|---|---|
| id* | BIGINT PK | |
| user_id | FK users (null = sistema/cron) | |
| action* | VARCHAR(64) | p. ej. `auth.login`, `vault.reveal`, `invoice.create`, `backup.export` |
| entity_type / entity_id | VARCHAR(40) / INT | |
| ip / user_agent | | |
| metadata | JSON | qué cambió (**nunca** contraseñas ni secretos) |
| created_at* | DATETIME | índice (created_at), (entity_type, entity_id), (user_id) |

La auditoría solo admite inserciones: la app no tiene ninguna ruta para editarla ni borrarla.

### 2.2 Clientes y proyectos

**clients**
| Campo | Tipo |
|---|---|
| id*, name* | INT, VARCHAR(150) |
| company | VARCHAR(150) |
| id_type | ENUM('ruc','cedula','pasaporte','otro') |
| id_number | VARCHAR(20) |
| email, phone, whatsapp | |
| address, city, country | country por defecto 'Ecuador' |
| notes | TEXT |
| status* | ENUM('activo','inactivo') |

El historial de proyectos, cobros, pagos, licencias y accesos de cada cliente se obtiene con consultas a las tablas relacionadas; no se duplican datos.

**projects**
| Campo | Tipo | Notas |
|---|---|---|
| id*, client_id* FK, name* | | |
| type* | ENUM('web','tienda','app','landing','otro') | |
| status* | ENUM('en_desarrollo','entregado','mantenimiento','pausado') | |
| url, technology | VARCHAR | technology: texto libre (WordPress, React, Laravel…) |
| domain, domain_registrar, hosting_provider | VARCHAR | |
| domain_renewal_date, hosting_renewal_date, ssl_expiry_date | DATE | alimentan los recordatorios |
| price | DECIMAL(12,2) | precio del desarrollo |
| start_date, delivered_at | DATE | |
| notes | TEXT | |

El plan de mantenimiento mensual de un proyecto se guarda como un **cargo recurrente** (ver 2.5) vinculado al proyecto. Así funciona también para cobros recurrentes que no son de mantenimiento.

### 2.3 Bóveda de accesos

**vault_entries**
| Campo | Tipo | Notas |
|---|---|---|
| id*, title* | | p. ej. "hPanel – Ferretería López" |
| type* | ENUM('hpanel','cpanel','wordpress','ftp','sftp','database','registrar','email','social','api_key','payment_gateway','otro') | |
| client_id / project_id | FK (al menos uno) | |
| url | VARCHAR(500) | |
| username | VARCHAR(190) | en claro para poder buscar (ver la pregunta 3) |
| secret_enc* | TEXT 🔒 | contraseña o key |
| notes_enc | TEXT 🔒 | |
| key_version* | TINYINT | para rotar la clave |
| assistant_visible* | BOOLEAN | por defecto **false** |
| last_revealed_at | DATETIME | |
| created_by | FK users | |

**tags** (id, name UNIQUE, color) y **vault_entry_tags** (entry_id, tag_id). La búsqueda rápida busca en título, usuario, URL, etiquetas, cliente y proyecto. Los secretos nunca se buscan.

Revelar y copiar usan `POST /api/vault/:id/reveal`, que exige `reauth_at` de menos de 10 min (si no, pide código 2FA o contraseña), devuelve el secreto con `Cache-Control: no-store` y escribe `vault.reveal` en la auditoría. La lista nunca incluye secretos.

### 2.4 Apps en venta y licencias

**apps**: id, name*, slug UNIQUE, description, version, price DECIMAL, demo_url, repo_url, status ENUM('activa','beta','descontinuada').

**licenses**
| Campo | Tipo | Notas |
|---|---|---|
| id*, app_id* FK, client_id* FK | | |
| license_key* | VARCHAR(64) UNIQUE | se puede generar automáticamente (`VK-XXXX-XXXX-XXXX-XXXX`) |
| sold_at* | DATE | |
| price | DECIMAL(12,2) | |
| status* | ENUM('activa','suspendida','revocada','vencida') | |
| expires_at | DATE | null = de por vida |
| invoice_id | FK invoices | cobro asociado (opcional) |
| notes | TEXT | |

### 2.5 Cobros y pagos

**invoices** (cobros)
| Campo | Tipo | Notas |
|---|---|---|
| id*, number* | VARCHAR(20) UNIQUE | `VK-2026-0001`, correlativo por año |
| client_id* FK, project_id FK | | |
| concept* | VARCHAR(255) | |
| amount* | DECIMAL(12,2) | |
| currency* | CHAR(3) | 'USD' |
| issue_date*, due_date* | DATE | |
| status* | ENUM('pendiente','parcial','pagado','vencido','anulado') | **se calcula**, no se elige a mano (excepto "anulado") |
| amount_paid* | DECIMAL(12,2) | suma de los abonos, se recalcula en cada abono |
| recurring_charge_id | FK | si lo generó un cargo recurrente |
| period | CHAR(7) | 'YYYY-MM'; UNIQUE (recurring_charge_id, period) para que el mismo mes **nunca se genere dos veces** |
| notes | TEXT | |

**payments** (abonos): id, invoice_id* FK, amount*, paid_at* DATE, method* ENUM('transferencia','efectivo','paypal','tarjeta','otros'), reference, notes, created_by.

**recurring_charges**
| Campo | Tipo | Notas |
|---|---|---|
| id*, client_id* FK, project_id FK | | |
| concept*, amount*, currency* | | "Mantenimiento mensual – sitio X" |
| day_of_month* | TINYINT 1–28 | día en que se emite |
| due_days* | TINYINT | días de plazo para pagar (por defecto 5) |
| start_date*, end_date | DATE | |
| is_active* | BOOLEAN | |
| last_generated_period | CHAR(7) | |

La generación es idempotente: si el cron no corre varios meses, al correr crea los meses faltantes, y gracias al UNIQUE nunca duplica.

### 2.6 Gastos

**expense_categories**: id, name, color. Vienen creadas: Hosting, Dominios, Licencias, Suscripciones, Publicidad, Herramientas, Otros.

**expenses**
| Campo | Tipo | Notas |
|---|---|---|
| id*, category_id* FK | | |
| description*, vendor | | vendor: Hostinger, Google, Meta… |
| amount*, currency* | | |
| date* | DATE | |
| payment_method | ENUM igual que en payments | |
| is_recurring* | BOOLEAN | |
| frequency | ENUM('mensual','anual') | |
| next_date | DATE | el cron crea la siguiente ocurrencia y avanza esta fecha |
| parent_id | FK expenses | ocurrencias generadas a partir de una plantilla |
| client_id / project_id | FK | si el gasto es atribuible a un cliente (p. ej. un hosting que revendes) |
| notes | TEXT | |

### 2.7 Recordatorios

Los vencimientos automáticos **no se copian a una tabla**: se calculan al consultar, a partir de
`projects` (dominio, hosting, SSL), `licenses.expires_at`, `invoices` vencidas o por vencer y `expenses` recurrentes. Así nunca quedan desfasados si cambias una fecha.

**reminders** (solo los manuales): id, title*, due_date*, type ENUM('dominio','hosting','ssl','licencia','cobro','otro'), client_id, project_id, notes, status ENUM('pendiente','hecho','descartado').

**reminder_dismissals**: (source_key UNIQUE, dismissed_at). Sirve para marcar como "hecho" un vencimiento automático, p. ej. `project:12:domain:2027-01-05`.

**notification_log**: (source_key, threshold ENUM('30d','7d','1d','vencido') UNIQUE juntos, sent_at). Evita enviar el mismo email dos veces.

### 2.8 Ajustes

**settings**: key PK, value JSON. Guarda el nombre del negocio, el prefijo de factura, los días de alerta (30/7/1), si los emails están activos, el email de destino y la zona horaria.

### 2.9 Relaciones (resumen)

```
clients ─┬─< projects ─┬─< vault_entries >─ tags
         │             ├─< recurring_charges ─< invoices ─< payments
         ├─< invoices  └─< reminders
         ├─< licenses >─ apps
         └─< vault_entries
users ─< sessions · backup_codes · audit_logs
expense_categories ─< expenses
```
Borrar un cliente con proyectos o cobros no está permitido (se archiva con `deleted_at`).

---

## 3. Permisos del rol "asistente"

| Módulo | Admin | Asistente |
|---|---|---|
| Dashboard | completo | sin utilidad ni gastos |
| Clientes, proyectos, recordatorios | todo | ver y editar, no borrar |
| Cobros y pagos | todo | ver y registrar abonos |
| Gastos, reportes | todo | sin acceso |
| Bóveda | todo | solo las entradas con `assistant_visible`, y revelar se audita igual |
| Apps y licencias | todo | ver |
| Ajustes: usuarios, auditoría, respaldos | sí | no (solo su perfil y su 2FA) |

---

## 4. Estructura de carpetas

```
vektra-control/
├── package.json             # scripts: dev, build, start, db:generate, db:migrate, db:seed,
│                            #          create-admin, gen:keys, vault:rotate
├── .env.example  .gitignore  README.md
├── drizzle.config.ts  tsconfig.json  vite.config.ts  tailwind.config.ts  tsup.config.ts
│
├── server/
│   ├── index.ts             # arranque, escucha en process.env.PORT
│   ├── app.ts               # express, helmet+CSP, noindex, rutas /api, estáticos y SPA fallback
│   ├── config/env.ts        # variables de entorno validadas con Zod (no arranca si falta algo)
│   ├── db/
│   │   ├── client.ts        # pool mysql2 (connectionLimit bajo para hosting compartido)
│   │   └── schema/          # tablas Drizzle por dominio: auth.ts, clients.ts, vault.ts, billing.ts…
│   ├── lib/                 # crypto.ts (AES-GCM), password.ts, totp.ts, session.ts,
│   │                        # audit.ts, mailer.ts, export.ts (csv/xlsx), money.ts, dates.ts
│   ├── middleware/          # requireAuth, requireRole, requireRecentAuth, csrf,
│   │                        # rateLimit, validate(zod), errorHandler
│   ├── modules/             # un módulo por área: routes.ts + service.ts
│   │   ├── auth/  users/  clients/  projects/  vault/  apps/  licenses/
│   │   ├── invoices/  expenses/  reminders/  dashboard/  reports/
│   │   └── settings/  backup/  cron/
│   └── jobs/                # recurring-charges.ts, recurring-expenses.ts, reminder-emails.ts
│
├── client/
│   ├── index.html
│   ├── public/              # robots.txt, favicon.ico, iconos, logos transparentes
│   └── src/
│       ├── main.tsx  router.tsx
│       ├── styles/          # tokens de diseño + Tailwind
│       ├── components/ui/   # Button, Input, Select, Dialog, Table, Badge, Card, Toast,
│       │                    # SecretField, MoneyInput, DatePicker, EmptyState, Skeleton
│       ├── layouts/         # AppShell (barra lateral en escritorio, barra inferior en móvil), AuthLayout
│       ├── features/        # una carpeta por módulo (páginas, formularios, hooks)
│       └── lib/             # api.ts (fetch con CSRF), format.ts (USD, fechas), auth context
│
├── shared/                  # esquemas Zod y enums usados por servidor y cliente
├── db/
│   ├── migrations/          # SQL versionado generado por drizzle-kit (se sube a git)
│   └── seed/                # datos de ejemplo (se niega a correr si NODE_ENV=production)
├── scripts/                 # migrate.ts, create-admin.ts, seed.ts, gen-keys.ts, vault-rotate.ts
├── brand/                   # logos originales procesados (ya generados, ver abajo)
└── docs/
```

---

## 5. Sistema de diseño (a partir de tus logos)

**Dirección:** oscuro, sobrio y técnico. Mucho espacio negativo, bordes finos y una sola nota de color: el degradado cian → azul del isotipo. El color se usa poco (botón primario, elemento activo del menú, gráficas, foco), así destaca. Nada de brillos ni sombras pesadas.

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#07090E` | fondo de la app |
| `surface` | `#0D1118` | tarjetas, barra lateral |
| `surface-2` | `#131925` | inputs, hover, filas |
| `border` | `#1E2633` | bordes de 1px |
| `text` | `#E8ECF3` | texto principal |
| `muted` | `#8691A5` | etiquetas, texto secundario |
| `brand-cyan` | `#22E1E6` | inicio del degradado (del logo: `#00EEE8` / `#5EE5E9`) |
| `brand-sky` | `#2FA6F2` | color de acento principal |
| `brand-blue` | `#1C68F1` | fin del degradado, botón primario |
| `brand-violet` | `#7E6BE6` | acento secundario, solo en gráficas |
| `success` | `#2DD4A3` | pagado |
| `warning` | `#F5B544` | por vencer, parcial |
| `danger` | `#F2576B` | vencido, bloqueado |

- **Tipografía:** Inter (tamaños 13/14/16/20/28) con interletrado amplio en mayúsculas pequeñas para etiquetas, como el "SYSTEMS" del logo. JetBrains Mono con cifras tabulares para montos y claves.
- **Componentes:** radio de 10px, inputs de 40px de alto (44px en móvil), y estado de foco con anillo `brand-sky`.
- **Móvil:** barra inferior con 5 accesos (Inicio, Clientes, Cobros, Bóveda, Más). Las tablas se convierten en tarjetas.
- **Login:** fondo negro con el isotipo VS a color y un patrón de puntos muy tenue que imita las "partículas" del logo.

### Logos transparentes (ya generados en `/brand`)
| Archivo | Uso |
|---|---|
| `vektra-wordmark-color.png` / `-white` / `-black` | logotipo horizontal "VEKTRA SYSTEMS" |
| `vektra-vs-color.png` / `-white` / `-black` | isotipo VS con texto |
| `vektra-isotipo-color.png` / `-white` / `-black` | solo el símbolo VS (barra lateral colapsada, login) |
| `favicon.ico`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | navegador y "agregar a pantalla de inicio" en el celular |

---

## 6. Preguntas para confirmar antes de la Fase 2

1. **TypeScript**: ¿de acuerdo? (Lo recomiendo.)
2. **bcryptjs en vez de argon2**: ¿de acuerdo, por el tema de binarios nativos en Hostinger?
3. **Usuario de la bóveda en claro** para poder buscar por él (la contraseña y las notas sí van cifradas). La otra opción es cifrarlo también y buscar solo por título, cliente y etiquetas.
4. **Zona horaria y país por defecto**: America/Guayaquil y Ecuador (por el RUC/cédula). ¿Correcto?
5. **Numeración de cobros** `VK-2026-0001`: ¿te sirve o prefieres otro formato?
