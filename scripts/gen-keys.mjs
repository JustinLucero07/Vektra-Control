// Genera valores aleatorios seguros para las variables de entorno.
// Uso: npm run gen:keys
import { randomBytes } from "node:crypto";

console.log(`
# Copia estas líneas a tu .env (o a las variables de entorno de Hostinger).
# ¡Guarda VAULT_KEY en un lugar seguro FUERA del servidor! Sin ella no se
# pueden descifrar las credenciales de la bóveda.
SESSION_SECRET=${randomBytes(48).toString("base64url")}
VAULT_KEY=${randomBytes(32).toString("base64")}
CRON_TOKEN=${randomBytes(32).toString("base64url")}
`);
