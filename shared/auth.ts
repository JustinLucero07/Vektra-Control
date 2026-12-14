import { z } from "zod";

export const ROLES = ["admin", "assistant"] as const;
export type Role = (typeof ROLES)[number];

export const PASSWORD_MIN = 12;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Correo no válido")
  .max(190);

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Mínimo ${PASSWORD_MIN} caracteres`)
  .max(128, "Máximo 128 caracteres")
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), "Debe incluir letras y números");

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "El código tiene 6 dígitos");

export const backupCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .transform((v) => v.replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().length(10, "Código de respaldo no válido"));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingresa tu contraseña").max(128),
});

export const mfaVerifySchema = z.union([
  z.object({ code: totpCodeSchema }),
  z.object({ backupCode: backupCodeSchema }),
]);

export const mfaConfirmSchema = z.object({ code: totpCodeSchema });

export const reauthSchema = z.union([
  z.object({ code: totpCodeSchema }),
  z.object({ password: z.string().min(1).max(128) }),
]);

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Mínimo 2 caracteres").max(120),
  email: emailSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual").max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contraseñas no coinciden",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Debe ser distinta a la actual",
  });

export type AuthStage = "mfa" | "mfa_setup" | "ok";

export interface MeResponse {
  stage: AuthStage;
  csrfToken: string;
  user: {
    id: number;
    name: string;
    email: string;
    role: Role;
    totpEnabled: boolean;
    backupCodesLeft: number;
  };
  session: { reauthValidUntil: string | null; idleMinutes: number };
}
