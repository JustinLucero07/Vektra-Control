import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const ISSUER = "Vektra Control";

export function newTotpSecret() {
  return generateSecret(); // base32, 20 bytes
}

export async function totpQr(secret: string, email: string) {
  const uri = generateURI({ issuer: ISSUER, label: email, secret });
  const qr = await QRCode.toDataURL(uri, {
    margin: 1,
    width: 240,
    errorCorrectionLevel: "M",
    color: { dark: "#07090E", light: "#FFFFFF" },
  });
  return { uri, qr };
}

/**
 * Verifica un código TOTP con tolerancia de ±30 s.
 * Devuelve el paso de tiempo usado (para guardarlo y rechazar su reutilización) o null.
 */
export async function verifyTotp(secret: string, code: string, lastStep: number | null): Promise<number | null> {
  try {
    const res = await verify({
      secret,
      token: code,
      epochTolerance: 30,
      ...(lastStep ? { afterTimeStep: lastStep } : {}),
    });
    return res.valid && "timeStep" in res ? res.timeStep : null;
  } catch {
    return null;
  }
}

// Códigos de respaldo: 10 códigos de 10 caracteres sin letras ambiguas (0/O, 1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateBackupCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(10);
    return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  });
}
export const formatBackupCode = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;
export const hashBackupCode = (c: string) => bcrypt.hash(c, 10);
export const verifyBackupCode = (c: string, hash: string) => bcrypt.compare(c, hash);
