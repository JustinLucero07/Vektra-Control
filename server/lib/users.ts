import { sql } from "drizzle-orm";
import { passwordSchema, emailSchema, type Role } from "@shared/auth";
import { db } from "../db/client";
import { users } from "../db/schema";
import { hashPassword } from "./password";
import { audit } from "./audit";
import { findUserByEmail } from "../modules/auth/service";

export async function countUsers() {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(users);
  return Number(row?.n ?? 0);
}

export async function createUser(input: { email: string; name: string; password: string; role: Role }) {
  const email = emailSchema.parse(input.email);
  passwordSchema.parse(input.password);
  if (await findUserByEmail(email)) throw new Error(`Ya existe un usuario con el correo ${email}`);
  const [res] = await db.insert(users).values({
    email,
    name: input.name.trim(),
    role: input.role,
    passwordHash: await hashPassword(input.password),
    passwordChangedAt: null,
  });
  const id = res.insertId;
  await audit(null, { action: "user.created", userId: null, entityType: "user", entityId: id, metadata: { email, role: input.role } });
  return id;
}
