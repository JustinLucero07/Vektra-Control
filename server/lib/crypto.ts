/**
 * Cifrado de la bóveda: AES-256-GCM.
 *
 * Formato de cada valor cifrado (todo en una columna de texto):
 *   v1.<kid>.<iv>.<tag>.<ciphertext>      (iv, tag y ciphertext en base64url)
 *
 * - IV aleatorio de 12 bytes, distinto en cada cifrado.
 * - Tag de autenticación de 16 bytes: cualquier alteración hace fallar el descifrado.
 * - AAD (datos asociados): liga el valor a su "contexto" (p. ej. "vault:secret"),
 *   así no se puede mover un valor cifrado de un campo a otro.
 * - kid: huella de la clave que cifró el valor. Permite rotar VAULT_KEY
 *   manteniendo la anterior en VAULT_KEY_PREVIOUS mientras se re-cifra.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";

const VERSION = "v1";

function parseKey(raw: string, name: string): Buffer {
  const trimmed = raw.trim();
  const key = /^[0-9a-f]{64}$/i.test(trimmed) ? Buffer.from(trimmed, "hex") : Buffer.from(trimmed, "base64");
  if (key.length !== 32) {
    throw new Error(`${name} debe ser de 32 bytes (base64 de 44 caracteres o hex de 64). Genera una con: npm run gen:keys`);
  }
  return key;
}

const keyId = (key: Buffer) => createHash("sha256").update(key).digest("hex").slice(0, 8);

const currentKey = parseKey(env.VAULT_KEY, "VAULT_KEY");
const keyring = new Map<string, Buffer>([[keyId(currentKey), currentKey]]);
if (env.VAULT_KEY_PREVIOUS) {
  const prev = parseKey(env.VAULT_KEY_PREVIOUS, "VAULT_KEY_PREVIOUS");
  keyring.set(keyId(prev), prev);
}
export const CURRENT_KID = keyId(currentKey);

export function encrypt(plain: string, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", currentKey, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, CURRENT_KID, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

export function decrypt(payload: string, aad: string): string {
  const parts = payload.split(".");
  if (parts.length !== 5 || parts[0] !== VERSION) throw new Error("Formato de cifrado no reconocido");
  const [, kid, ivB64, tagB64, ctB64] = parts as [string, string, string, string, string];
  const key = keyring.get(kid);
  if (!key) throw new Error("El valor fue cifrado con una VAULT_KEY que no está configurada");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64url")), decipher.final()]).toString("utf8");
}

/** ¿El valor está cifrado con una clave distinta a la actual? (para rotación) */
export const needsReencrypt = (payload: string) => payload.split(".")[1] !== CURRENT_KID;

export const hmac = (value: string) => createHmac("sha256", env.SESSION_SECRET).update(value).digest("hex");

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const randomHex = (bytes = 32) => randomBytes(bytes).toString("hex");

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
