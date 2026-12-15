import { datetime, decimal } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const createdAt = () => datetime({ mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`);
export const updatedAt = () =>
  datetime({ mode: "date" })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => new Date());
export const deletedAt = () => datetime({ mode: "date" });
/** Montos: DECIMAL(12,2), devueltos como string para no perder precisión. */
export const amount = () => decimal({ precision: 12, scale: 2 });
