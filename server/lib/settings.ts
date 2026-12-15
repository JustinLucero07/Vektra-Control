import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { settings } from "../db/schema";
import type { Business } from "@shared/schemas";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  if (!row) return fallback;
  const v = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
  return { ...(fallback as object), ...(v as object) } as T;
}

export async function setSetting(key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
}

export const DEFAULT_BUSINESS: Business = {
  name: "VektraSystems", legalName: null, ruc: null, email: null, phone: null, address: null,
  city: null, website: "vektrasystems.com", monthlyGoal: null, paymentInfo: null,
};
export const getBusiness = () => getSetting<Business>("business", DEFAULT_BUSINESS);
