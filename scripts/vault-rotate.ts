// Re-cifra todos los secretos con la VAULT_KEY actual.
// Uso: 1) VAULT_KEY_PREVIOUS = clave vieja, VAULT_KEY = clave nueva
//      2) npm run vault:rotate
//      3) Borra VAULT_KEY_PREVIOUS cuando termine sin errores.
import { eq, isNotNull } from "drizzle-orm";
import { db, initDb, pool } from "../server/db/client";
import { users, vaultEntries } from "../server/db/schema";
import { decrypt, encrypt, needsReencrypt } from "../server/lib/crypto";

let done = 0;
let failed = 0;
await initDb();
try {
  const entries = await db.select().from(vaultEntries);
  for (const e of entries) {
    try {
      const patch: Partial<typeof vaultEntries.$inferInsert> = {};
      if (needsReencrypt(e.secretEnc)) {
        patch.secretEnc = encrypt(decrypt(e.secretEnc, `vault:${e.id}:secret`), `vault:${e.id}:secret`);
      }
      if (e.notesEnc && needsReencrypt(e.notesEnc)) {
        patch.notesEnc = encrypt(decrypt(e.notesEnc, `vault:${e.id}:notes`), `vault:${e.id}:notes`);
      }
      if (Object.keys(patch).length) {
        await db.update(vaultEntries).set(patch).where(eq(vaultEntries.id, e.id));
        done++;
      }
    } catch (err) {
      failed++;
      console.error(`  ✗ Acceso #${e.id} (${e.title}):`, (err as Error).message);
    }
  }
  const us = await db.select().from(users).where(isNotNull(users.totpSecretEnc));
  for (const u of us) {
    if (u.totpSecretEnc && needsReencrypt(u.totpSecretEnc)) {
      await db
        .update(users)
        .set({ totpSecretEnc: encrypt(decrypt(u.totpSecretEnc, "user:totp"), "user:totp"), totpPendingEnc: null })
        .where(eq(users.id, u.id));
      done++;
    }
  }
  console.log(`\n✓ Re-cifrados: ${done}. Fallidos: ${failed}.`);
  if (failed) {
    console.log("  No borres VAULT_KEY_PREVIOUS hasta resolver los fallidos.");
    process.exitCode = 1;
  } else {
    console.log("  Ya puedes borrar VAULT_KEY_PREVIOUS.");
  }
} finally {
  await pool.end();
}
