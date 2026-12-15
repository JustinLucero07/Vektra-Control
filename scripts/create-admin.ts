// Crea un usuario desde la consola.
// Uso:  npm run create-admin
//       npm run create-admin -- --email tu@correo.com --name "Tu Nombre" [--role assistant]
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { parseArgs } from "node:util";
import { PASSWORD_MIN } from "../shared/auth";
import { initDb, pool } from "../server/db/client";
import { createUser } from "../server/lib/users";

const { values } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string" }, role: { type: "string", default: "admin" } },
});

const rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY });

// Si la entrada viene de un pipe (no es una terminal), se leen las líneas en orden.
const piped: string[] = [];
let pipedReady: Promise<void> | null = null;
if (!stdin.isTTY) {
  pipedReady = new Promise((done) => {
    rl.on("line", (l) => piped.push(l));
    rl.on("close", () => done());
  });
}
async function ask(question: string) {
  if (pipedReady) {
    await pipedReady;
    stdout.write(question + "\n");
    return piped.shift() ?? "";
  }
  return rl.question(question);
}

/** Pregunta una contraseña sin mostrarla en pantalla. */
async function askHidden(question: string) {
  if (pipedReady) return ask(question);
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  const original = out._writeToOutput;
  let muted = false;
  out._writeToOutput = (s: string) => {
    if (!muted) return original.call(rl, s);
    if (s.includes("\n")) stdout.write("\n");
    else stdout.write("•".repeat(s.length ? 1 : 0));
  };
  const promise = rl.question(question);
  muted = true;
  const answer = await promise;
  out._writeToOutput = original;
  return answer;
}

try {
  await initDb();
  console.log("\n  Vektra Control · Crear usuario\n");
  const role = values.role === "assistant" ? "assistant" : "admin";
  const email = values.email ?? (await ask("  Correo: "));
  const name = values.name ?? (await ask("  Nombre: "));
  const password = await askHidden(`  Contraseña (mín. ${PASSWORD_MIN}, letras y números): `);
  const confirm = await askHidden("  Repite la contraseña: ");
  if (password !== confirm) throw new Error("Las contraseñas no coinciden");

  const id = await createUser({ email, name: name || "Administrador", password, role });
  console.log(`\n  ✓ Usuario #${id} creado (${role}).`);
  console.log("  Inicia sesión en el panel: se te pedirá configurar el 2FA con Google Authenticator.\n");
} catch (err) {
  const msg = err instanceof Error && "issues" in err ? (err as { issues: { message: string }[] }).issues.map((i) => i.message).join(", ") : (err as Error).message;
  console.error(`\n  ❌ ${msg}\n`);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
