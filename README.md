<p align="center">
  <img src="brand/vektra-wordmark-white.png" alt="Vektra Systems" height="48">
</p>

<h3 align="center">Vektra Control</h3>
<p align="center">Panel de administración privado de VektraSystems: clientes, proyectos, bóveda de accesos, cobros, gastos y reportes.</p>

---

> ⚠️ **ADVERTENCIA IMPORTANTE — `VAULT_KEY`**
>
> Todas las contraseñas y notas de la bóveda (y el secreto de tu 2FA) se cifran con la variable `VAULT_KEY`.
> **Si pierdes esa clave, las credenciales guardadas NO se pueden recuperar de ninguna forma**, ni siquiera con un respaldo de la base de datos.
> Guarda una copia de `VAULT_KEY` en tu gestor de contraseñas personal (fuera del servidor y fuera de GitHub) apenas la generes.

---

## Índice

1. [Qué incluye](#qué-incluye)
2. [Requisitos](#requisitos)
3. [Desarrollo local](#desarrollo-local)
4. [Subir a GitHub](#subir-a-github)
5. [Desplegar en Hostinger](#desplegar-en-hostinger)
6. [Migraciones y primer administrador](#migraciones-y-primer-administrador)
7. [Respaldos](#respaldos)
8. [Seguridad](#seguridad)
9. [Comandos](#comandos)
10. [Estructura del proyecto](#estructura-del-proyecto)
11. [Estado por fases](#estado-por-fases)

---

## Qué incluye

- **Backend:** Node.js 20+, Express 5, MySQL con Drizzle ORM y migraciones versionadas.
- **Frontend:** React 19, Vite, TailwindCSS 4. Está en español, en modo oscuro y se adapta al celular (se puede instalar como app desde el navegador).
- **Un solo proyecto y un solo proceso:** Express sirve la API y la interfaz compilada. No usa Redis, Docker ni workers, y no necesita binarios nativos para funcionar.
- **Seguridad:**
  - Contraseñas con bcrypt (cost 12) y 2FA TOTP obligatorio, con códigos de respaldo.
  - Sesiones en MySQL con cookie `httpOnly`, `secure` y `sameSite=strict`, que se cierran por inactividad.
  - Protección CSRF, helmet con una CSP estricta, rate limiting y bloqueo tras 5 intentos fallidos.
  - Bóveda cifrada con AES-256-GCM.
  - Auditoría de cada acción y `noindex` en todo el panel.

## Requisitos

- Node.js **20.12 o superior** (en Hostinger elige 20 o 22).
- MySQL 8 o MariaDB 10.6+ (la de Hostinger sirve).
- Una app autenticadora en tu celular: Google Authenticator, Authy, 1Password, etc.

## Desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Base de datos local (si no tienes MySQL instalado, con Docker):
docker run -d --name vektra-mysql -p 3307:3306 \
  -e MYSQL_ROOT_PASSWORD=rootdev -e MYSQL_DATABASE=vektra_control \
  -e MYSQL_USER=vektra -e MYSQL_PASSWORD=vektradev mysql:8.0

# 3. Variables de entorno
cp .env.example .env
npm run gen:keys        # genera SESSION_SECRET, VAULT_KEY y CRON_TOKEN → pégalos en .env
```

En `.env` para desarrollo usa:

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
# 4. Crear tablas y tu usuario
npm run db:migrate
npm run create-admin

# 5. Arrancar (API en :3000 + interfaz con recarga en vivo en :5173)
npm run dev
```

Abre **http://localhost:5173**, inicia sesión y escanea el QR con tu app autenticadora.

> En el primer inicio de sesión el panel te obliga a configurar el 2FA. Guarda los 10 códigos de respaldo que te muestra, porque no se vuelven a mostrar.

## Subir a GitHub

1. Crea un repositorio **privado** en GitHub (por ejemplo `vektra-control`).
2. Revisa que `.env` **no** se vaya a subir. Ya está en `.gitignore`, y puedes confirmarlo con `git status`.
3. Sube el código:

```bash
git remote add origin git@github.com:TU_USUARIO/vektra-control.git
git push -u origin main
```

Cada `git push` a `main` desplegará automáticamente en Hostinger una vez que lo conectes (siguiente sección).

## Desplegar en Hostinger

> Los nombres de los menús pueden variar un poco según la versión de hPanel.

### 1. Crear la base de datos

1. hPanel → **Bases de datos → Bases de datos MySQL**.
2. Crea una base de datos y un usuario con una contraseña fuerte. Anota el **nombre de la base**, el **usuario**, la **contraseña** y el **host** (normalmente `localhost`).

### 2. Crear la app web

1. hPanel → **Sitios web → Agregar sitio web → App web (Node.js)**.
2. Elige **Importar repositorio de Git / Conectar con GitHub**, autoriza a Hostinger y selecciona tu repositorio y la rama `main`.
3. **Dominio:** elige o crea el subdominio `panel.vektrasystems.com`.
4. **Configuración de compilación:**

   | Campo | Valor |
   |---|---|
   | Versión de Node.js | 20.x o 22.x |
   | Comando de instalación | `npm install` |
   | Comando de compilación | `npm run build` |
   | Comando de inicio | `npm start` |
   | Archivo de entrada (si lo pide) | `dist/server/index.js` |
   | Directorio de salida (si lo pide) | `dist` |

5. **Variables de entorno:** agrega todas las de `.env.example` con tus valores reales:

   | Variable | Valor en producción |
   |---|---|
   | `NODE_ENV` | `production` |
   | `APP_URL` | `https://panel.vektrasystems.com` |
   | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | los del paso 1 |
   | `SESSION_SECRET`, `VAULT_KEY`, `CRON_TOKEN` | generados con `npm run gen:keys` en tu PC |
   | `TRUST_PROXY` | `1` |
   | `AUTO_MIGRATE` | `true` |
   | `SMTP_*`, `ALERT_EMAIL` | opcional (avisos por correo) |

   No definas `PORT`: Hostinger lo asigna solo y la app lo lee de `process.env.PORT`.

6. Pulsa **Desplegar**. Cuando termine, activa el **SSL** del subdominio (hPanel → Seguridad → SSL) si no se activó solo.

### 3. Verificar

- `https://panel.vektrasystems.com/api/health` debe responder `{"ok":true}`.
- `https://panel.vektrasystems.com/robots.txt` debe mostrar `Disallow: /`.

### Auto-deploy

Hostinger vuelve a compilar y reiniciar la app con cada `git push` a `main`. Las migraciones nuevas se aplican solas al arrancar (`AUTO_MIGRATE=true`).

## Migraciones y primer administrador

### Migraciones

Con `AUTO_MIGRATE=true` (el valor recomendado) la app aplica las migraciones pendientes cada vez que arranca, así que no tienes que hacer nada.

Para correrlas a mano, por SSH (hPanel → Avanzado → Acceso SSH), entra a la carpeta de la app y ejecuta:

```bash
npm run db:migrate
```

Los archivos SQL de cada versión están en `db/migrations/` y se aplican en orden. Nunca se modifican una vez publicados.

### Crear el primer administrador

**Opción A, por SSH (recomendada):**

```bash
cd ~/ruta/de/la/app      # hPanel te muestra la ruta de la app
npm run create-admin
```

El script pide tu correo, tu nombre y la contraseña (mínimo 12 caracteres, con letras y números). La contraseña no se muestra en pantalla.

Para crear un usuario **asistente** con permisos limitados:

```bash
npm run create-admin -- --role assistant
```

**Opción B, sin SSH:**

1. Agrega las variables `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` en Hostinger y reinicia la app. El admin se crea **solo si todavía no existe ningún usuario**.
2. Inicia sesión y configura el 2FA.
3. **Borra esas dos variables** y reinicia la app.

## Respaldos

Tienes tres capas, de la más fácil a la más completa:

1. **Respaldos automáticos de Hostinger:** hPanel → Archivos → Copias de seguridad. Incluyen la base de datos.
2. **Respaldo manual de MySQL:** hPanel → Bases de datos → phpMyAdmin → Exportar. Por SSH:
   ```bash
   mysqldump -u USUARIO -p NOMBRE_BD > vektra-$(date +%F).sql
   ```
3. **Respaldo completo cifrado desde el panel:** Ajustes → Respaldo. Exporta un JSON cifrado con todos los datos. Llega en la fase 6.

Ten en cuenta que los datos de la bóveda dentro de cualquier respaldo siguen cifrados con `VAULT_KEY`. **Un respaldo sin la `VAULT_KEY` correcta no permite recuperar las contraseñas.** Guarda la clave por separado de los respaldos.

## Seguridad

| Medida | Detalle |
|---|---|
| Contraseñas | bcrypt cost 12, mínimo 12 caracteres |
| 2FA | TOTP obligatorio con protección contra reutilizar un código y 10 códigos de respaldo de un solo uso |
| Bloqueo | 5 fallos (contraseña o 2FA) en 15 min bloquean la cuenta 15 min. El mensaje es idéntico si el correo no existe |
| Rate limit | 20 intentos de acceso cada 15 min por IP y 300 peticiones por minuto en la API |
| Sesiones | Token de 256 bits en una cookie `__Host-` (`httpOnly`, `secure`, `sameSite=strict`). En la BD solo se guarda su HMAC. Se cierran tras 30 min de inactividad y duran como máximo 12 h. Se renuevan al completar el 2FA |
| CSRF | Token por sesión en una cabecera, más verificación del `Origin` |
| Cabeceras | helmet: CSP estricta, HSTS, `frame-ancestors 'none'`, `no-referrer`, `X-Robots-Tag: noindex` |
| Bóveda | AES-256-GCM con un IV aleatorio por valor y un tag de autenticación. Revelar un dato pide reconfirmar la identidad (válido 10 min) y queda auditado |
| Auditoría | Quién, qué, cuándo, IP y navegador. Nunca guarda secretos |
| Cambio de contraseña | Cierra todas las demás sesiones |

**Rotar `VAULT_KEY`** (si sospechas que se filtró): el comando `npm run vault:rotate` llega en la fase 3. Este es el procedimiento:

1. Pon la clave actual en `VAULT_KEY_PREVIOUS`.
2. Genera una nueva `VAULT_KEY`.
3. Ejecuta `npm run vault:rotate`.
4. Borra `VAULT_KEY_PREVIOUS`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo: API con recarga más la interfaz en http://localhost:5173 |
| `npm run build` | Compila la interfaz (`dist/client`) y el servidor (`dist/server`) |
| `npm start` | Arranca en producción (lee `process.env.PORT`) |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:generate` | (desarrollo) Genera una migración nueva a partir de cambios en el esquema |
| `npm run db:seed` | Datos de ejemplo. **No corre en producción** |
| `npm run create-admin` | Crea un usuario desde la consola |
| `npm run gen:keys` | Genera `SESSION_SECRET`, `VAULT_KEY` y `CRON_TOKEN` aleatorios |
| `npm run typecheck` | Revisión de tipos TypeScript |

## Estructura del proyecto

```
├── server/             API Express (TypeScript)
│   ├── config/         variables de entorno validadas con Zod
│   ├── db/             conexión MySQL y esquema Drizzle
│   ├── lib/            cifrado, contraseñas, TOTP, sesiones, auditoría, fechas
│   ├── middleware/     autenticación, seguridad, validación, errores
│   └── modules/        una carpeta por módulo (rutas + lógica)
├── client/             interfaz React + Vite + Tailwind
│   ├── public/         robots.txt, íconos y logos
│   └── src/            componentes, pantallas y estilos
├── shared/             validaciones Zod compartidas por servidor y cliente
├── db/migrations/      migraciones SQL versionadas
├── scripts/            migrate, create-admin, seed, gen-keys, build
├── brand/              logos transparentes en varias versiones
└── docs/               documentación de diseño y fases
```

## Estado por fases

- [x] **Fase 1:** esquema de base de datos, estructura y sistema de diseño (`docs/FASE-1-PROPUESTA.md`)
- [x] **Fase 2:** base del proyecto, autenticación, 2FA, sesiones, auditoría y ajustes de seguridad
- [ ] **Fase 3:** bóveda de accesos cifrada
- [ ] **Fase 4:** clientes y proyectos
- [ ] **Fase 5:** cobros y pagos, gastos, apps y licencias
- [ ] **Fase 6:** dashboard, recordatorios (más email y cron), reportes CSV/Excel y respaldo cifrado
