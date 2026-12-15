// Descifra un respaldo exportado desde Ajustes → Respaldo.
// Uso: npm run backup:decrypt -- vektra-respaldo-XXXX.json [salida.json]
// No necesita la base de datos ni la VAULT_KEY: solo la frase de paso del respaldo.
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createInterface } from "node:readline/promises";

const [input, output = input?.replace(/\.json$/, "") + ".descifrado.json"] = process.argv.slice(2);
if (!input) {
  console.error("Uso: npm run backup:decrypt -- archivo.json [salida.json]");
  process.exit(1);
}
const file = JSON.parse(readFileSync(input, "utf8"));
if (file.format !== "vektra-control-backup") throw new Error("No es un respaldo de Vektra Control");

const rl = createInterface({ input: process.stdin, output: process.stdout });
const passphrase = await rl.question("Frase de paso del respaldo: ");
rl.close();

try {
  const { N, r, p, keyLen, salt } = file.kdf;
  const key = scryptSync(passphrase, Buffer.from(salt, "base64"), keyLen, { N, r, p, maxmem: 128 * 1024 * 1024 });
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(file.iv, "base64"));
  decipher.setAAD(Buffer.from("vektra-backup-v1"));
  decipher.setAuthTag(Buffer.from(file.tag, "base64"));
  const plain = gunzipSync(Buffer.concat([decipher.update(Buffer.from(file.data, "base64")), decipher.final()]));
  writeFileSync(output, plain, { mode: 0o600 });
  console.log(`✓ Respaldo descifrado en ${output}\n⚠️  Contiene contraseñas en texto plano: guárdalo en un lugar seguro y bórralo al terminar.`);
} catch {
  console.error("❌ Frase de paso incorrecta o archivo dañado.");
  process.exit(1);
}
