// Compila el servidor (TypeScript) a un solo archivo JS en dist/server.
// Las dependencias de node_modules quedan externas; el código de /shared se incluye.
import { build } from "esbuild";

await build({
  entryPoints: ["server/index.ts"],
  outfile: "dist/server/index.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  packages: "external",
  sourcemap: true,
  logLevel: "info",
  alias: { "@shared": "./shared" },
});
