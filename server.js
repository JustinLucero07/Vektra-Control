// Archivo de entrada para Hostinger ("Archivo de entrada: server.js").
// Arranca el servidor ya compilado por `npm run build` (dist/server/index.js).
import { existsSync } from "node:fs";

if (!existsSync(new URL("./dist/server/index.js", import.meta.url))) {
  console.error("❌ No existe dist/server/index.js. Ejecuta primero: npm run build");
  process.exit(1);
}
await import("./dist/server/index.js");
