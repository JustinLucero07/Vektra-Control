import { Router } from "express";
import { createCipheriv, randomBytes, scryptSync } from "node:crypto";
import { gzipSync } from "node:zlib";
import { backupSchema } from "@shared/schemas";
import { pool } from "../../db/client";
import { audit } from "../../lib/audit";
import { decrypt } from "../../lib/crypto";
import { requireAuth, requireRecentAuth, requireRole } from "../../middleware/auth";
import { parseBody } from "../../middleware/validate";

export const backupRouter = Router();
backupRouter.use(requireAuth, requireRole("admin"));

const TABLES = [
  "users", "clients", "projects", "vault_entries", "tags", "vault_entry_tags", "apps", "licenses",
  "recurring_charges", "invoices", "payments", "expense_categories", "expenses", "reminders",
  "reminder_dismissals", "settings", "audit_logs",
];
export const KDF = { name: "scrypt", N: 2 ** 15, r: 8, p: 1, keyLen: 32 } as const;

/**
 * Respaldo completo en JSON cifrado con una frase de paso (scrypt + AES-256-GCM).
 * Con "includeSecrets" las contraseñas de la bóveda van descifradas DENTRO del archivo
 * cifrado: así el respaldo sirve aunque se pierda la VAULT_KEY del servidor.
 */
backupRouter.post("/export", requireRecentAuth, async (req, res) => {
  const { passphrase, includeSecrets } = parseBody(backupSchema, req);
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const [rows] = await pool.query(`SELECT * FROM \`${t}\``);
    data[t] = rows as unknown[];
  }
  // Nunca exportar secretos TOTP ni hashes de códigos de respaldo.
  data.users = (data.users as Record<string, unknown>[]).map(({ totp_secret_enc: _a, totp_pending_enc: _b, ...u }) => u);
  if (includeSecrets) {
    data.vault_entries = (data.vault_entries as Record<string, unknown>[]).map((e) => {
      const id = e.id as number;
      try {
        return {
          ...e,
          secret: decrypt(e.secret_enc as string, `vault:${id}:secret`),
          notes: e.notes_enc ? decrypt(e.notes_enc as string, `vault:${id}:notes`) : null,
        };
      } catch {
        return { ...e, secret: null, notes: null, decrypt_error: true };
      }
    });
  }

  const payload = gzipSync(Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), tables: data })));
  const salt = randomBytes(16);
  const key = scryptSync(passphrase, salt, KDF.keyLen, { N: KDF.N, r: KDF.r, p: KDF.p, maxmem: 128 * 1024 * 1024 });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("vektra-backup-v1"));
  const ct = Buffer.concat([cipher.update(payload), cipher.final()]);
  const file = {
    format: "vektra-control-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    includesVaultSecrets: includeSecrets,
    kdf: { ...KDF, salt: salt.toString("base64") },
    cipher: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: ct.toString("base64"),
  };
  await audit(req, { action: "backup.export", metadata: { includeSecrets, tables: TABLES.length } });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="vektra-respaldo-${stamp}.json"`);
  res.send(JSON.stringify(file));
});
