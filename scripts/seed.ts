// Datos de ejemplo para desarrollo. Se niega a correr en producción.
// Uso: npm run db:seed
import { sql } from "drizzle-orm";
import { env } from "../server/config/env";
import { db, initDb, pool } from "../server/db/client";
import { apps, clients, expenseCategories, expenses, licenses, payments, projects, recurringCharges, reminders, vaultEntries } from "../server/db/schema";
import { encrypt } from "../server/lib/crypto";
import { addDays, addMonths, today } from "../server/lib/dates";
import { ensureDefaultCategories } from "../server/modules/expenses/routes";
import { generateLicenseKey } from "../server/modules/apps/routes";
import { generateRecurringInvoices, insertInvoice, refreshInvoice } from "../server/modules/invoices/service";

if (env.isProd) {
  console.error("❌ El seed está desactivado en producción (NODE_ENV=production).");
  process.exit(1);
}

await initDb();
try {
  const [existing] = await db.select({ n: sql<number>`COUNT(*)` }).from(clients);
  if (Number(existing?.n) > 0) {
    console.log("ℹ️  Ya hay clientes en la base de datos: no se agregan datos de ejemplo.");
    process.exit(0);
  }
  const t = today();
  await ensureDefaultCategories();

  const clientData = [
    { name: "Carlos López", company: "Ferretería López", idType: "ruc" as const, idNumber: "1790012345001", email: "carlos@ferrelopez.ec", phone: "0991234567", city: "Quito" },
    { name: "María Andrade", company: "Clínica Dental Sonríe", idType: "ruc" as const, idNumber: "0991234567001", email: "maria@sonrie.ec", phone: "0987654321", city: "Guayaquil" },
    { name: "Andrés Vera", company: "Vera Fitness", idType: "cedula" as const, idNumber: "1712345678", email: "andres@verafit.com", phone: "0976543210", city: "Cuenca" },
    { name: "Lucía Paredes", company: "Paredes & Asociados", idType: "ruc" as const, idNumber: "1798765432001", email: "lucia@paredesabogados.ec", phone: "0965432109", city: "Quito" },
    { name: "Restaurante El Fogón", company: null, idType: "ruc" as const, idNumber: "1791122334001", email: "pedidos@elfogon.ec", phone: "0954321098", city: "Ambato" },
  ];
  const clientIds: number[] = [];
  for (const c of clientData) clientIds.push((await db.insert(clients).values(c))[0].insertId);

  const projectData = [
    { clientId: clientIds[0]!, name: "Tienda online Ferretería", type: "tienda" as const, status: "mantenimiento" as const, url: "https://ferrelopez.ec", technology: "WooCommerce", domain: "ferrelopez.ec", domainRegistrar: "NIC.ec", hostingProvider: "Hostinger", domainRenewalDate: addDays(t, 12), hostingRenewalDate: addDays(t, 48), sslExpiryDate: addDays(t, 5), price: "1800.00", startDate: addMonths(t, -8), fee: "60.00" },
    { clientId: clientIds[1]!, name: "Web Clínica Sonríe", type: "web" as const, status: "mantenimiento" as const, url: "https://sonrie.ec", technology: "WordPress + Elementor", domain: "sonrie.ec", domainRegistrar: "Hostinger", hostingProvider: "Hostinger", domainRenewalDate: addDays(t, 26), hostingRenewalDate: addDays(t, 26), price: "950.00", startDate: addMonths(t, -5), fee: "40.00" },
    { clientId: clientIds[2]!, name: "App de reservas Vera Fitness", type: "app" as const, status: "en_desarrollo" as const, technology: "React Native + Node", domain: "verafit.com", hostingProvider: "Hostinger VPS", domainRenewalDate: addDays(t, 140), price: "3200.00", startDate: addMonths(t, -1) },
    { clientId: clientIds[3]!, name: "Landing Paredes & Asociados", type: "landing" as const, status: "entregado" as const, url: "https://paredesabogados.ec", technology: "Astro", domain: "paredesabogados.ec", domainRegistrar: "GoDaddy", hostingProvider: "Hostinger", domainRenewalDate: addDays(t, -3), price: "450.00", startDate: addMonths(t, -3) },
    { clientId: clientIds[4]!, name: "Menú digital El Fogón", type: "web" as const, status: "mantenimiento" as const, url: "https://elfogon.ec", technology: "Next.js", domain: "elfogon.ec", hostingProvider: "Vercel", domainRenewalDate: addDays(t, 75), price: "600.00", startDate: addMonths(t, -4), fee: "25.00" },
  ];
  for (const { fee, ...p } of projectData) {
    const id = (await db.insert(projects).values(p))[0].insertId;
    if (fee) {
      await db.insert(recurringCharges).values({ clientId: p.clientId, projectId: id, concept: `Mantenimiento mensual – ${p.name}`, amount: fee, dayOfMonth: 1, startDate: addMonths(`${t.slice(0, 7)}-01`, -3) });
    }
  }
  await generateRecurringInvoices();

  // Cobros de desarrollo con abonos
  const devInvoices = [
    { clientId: clientIds[2]!, concept: "App de reservas – 50% anticipo", amount: "1600.00", issueDate: addMonths(t, -1), dueDate: addDays(addMonths(t, -1), 7), pay: ["1600.00"] },
    { clientId: clientIds[2]!, concept: "App de reservas – 50% entrega", amount: "1600.00", issueDate: addDays(t, -2), dueDate: addDays(t, 20), pay: ["400.00"] },
    { clientId: clientIds[3]!, concept: "Landing page corporativa", amount: "450.00", issueDate: addMonths(t, -3), dueDate: addDays(addMonths(t, -3), 10), pay: ["450.00"] },
    { clientId: clientIds[1]!, concept: "Rediseño sección de servicios", amount: "220.00", issueDate: addDays(t, -25), dueDate: addDays(t, -10), pay: [] },
  ];
  for (const { pay, ...inv } of devInvoices) {
    const { id } = await insertInvoice(inv);
    for (const amount of pay) await db.insert(payments).values({ invoiceId: id, amount, paidAt: addDays(inv.issueDate, 3), method: "transferencia", reference: `TRX-${1000 + id}` });
    await refreshInvoice(id);
  }
  // Pagar los mantenimientos de meses anteriores
  const [old] = await pool.query(`SELECT id, amount, issue_date FROM invoices WHERE recurring_charge_id IS NOT NULL AND issue_date < ?`, [`${t.slice(0, 7)}-01`]);
  for (const r of old as { id: number; amount: string; issue_date: string }[]) {
    await db.insert(payments).values({ invoiceId: r.id, amount: r.amount, paidAt: addDays(r.issue_date, 2), method: "transferencia" });
    await refreshInvoice(r.id);
  }

  // Bóveda
  const vault = [
    { title: "hPanel – Ferretería López", type: "hpanel" as const, clientId: clientIds[0]!, url: "https://hpanel.hostinger.com", username: "carlos@ferrelopez.ec", secret: "Fx!9kLq2#mPz", tags: ["hostinger"] },
    { title: "WordPress admin – Sonríe", type: "wordpress" as const, clientId: clientIds[1]!, url: "https://sonrie.ec/wp-admin", username: "admin_sonrie", secret: "Wp$Sonrie2026", tags: ["wordpress"] },
    { title: "Stripe – Vera Fitness", type: "payment_gateway" as const, clientId: clientIds[2]!, url: "https://dashboard.stripe.com", username: "andres@verafit.com", secret: "sk_test_ejemplo_123", tags: ["pagos"] },
    { title: "Correo corporativo – Paredes", type: "email" as const, clientId: clientIds[3]!, url: "https://mail.hostinger.com", username: "lucia@paredesabogados.ec", secret: "Correo#2026!", tags: [] },
  ];
  for (const v of vault) {
    const id = (await db.insert(vaultEntries).values({ title: v.title, type: v.type, clientId: v.clientId, url: v.url, username: v.username, secretEnc: "" }))[0].insertId;
    await db.update(vaultEntries).set({ secretEnc: encrypt(v.secret, `vault:${id}:secret`) }).where(sql`id = ${id}`);
  }

  // Apps y licencias
  const posId = (await db.insert(apps).values({ name: "Vektra POS", slug: "vektra-pos", description: "Punto de venta para pequeños comercios con inventario y facturación.", version: "2.4.0", price: "350.00", status: "activa" }))[0].insertId;
  const citasId = (await db.insert(apps).values({ name: "Vektra Citas", slug: "vektra-citas", description: "Agenda online con recordatorios por WhatsApp.", version: "1.1.0", price: "180.00", status: "beta" }))[0].insertId;
  await db.insert(licenses).values([
    { appId: posId, clientId: clientIds[0]!, licenseKey: generateLicenseKey(), soldAt: addMonths(t, -6), price: "350.00", expiresAt: addDays(t, 18) },
    { appId: posId, clientId: clientIds[4]!, licenseKey: generateLicenseKey(), soldAt: addMonths(t, -2), price: "350.00" },
    { appId: citasId, clientId: clientIds[1]!, licenseKey: generateLicenseKey(), soldAt: addMonths(t, -1), price: "180.00", expiresAt: addMonths(t, 11) },
  ]);

  // Gastos (6 meses)
  const cats = await db.select().from(expenseCategories);
  const cat = (n: string) => cats.find((c) => c.name === n)!.id;
  for (let m = 5; m >= 0; m--) {
    const d = addMonths(`${t.slice(0, 7)}-05`, -m);
    if (d > t) continue;
    await db.insert(expenses).values([
      { categoryId: cat("Suscripciones"), description: "Google Workspace", vendor: "Google", amount: "14.00", date: d, paymentMethod: "tarjeta" },
      { categoryId: cat("Herramientas"), description: "Figma Professional", vendor: "Figma", amount: "15.00", date: d, paymentMethod: "tarjeta" },
      { categoryId: cat("Publicidad"), description: "Campaña Meta Ads", vendor: "Meta", amount: (40 + m * 12).toFixed(2), date: addDays(d, 8), paymentMethod: "tarjeta" },
    ]);
  }
  await db.insert(expenses).values({ categoryId: cat("Hosting"), description: "Hostinger Business (renovación anual)", vendor: "Hostinger", amount: "95.88", date: addMonths(t, -2), paymentMethod: "tarjeta", isRecurring: true, frequency: "anual", nextDate: addMonths(t, 10) });

  await db.insert(reminders).values({ title: "Enviar propuesta de rediseño a Paredes & Asociados", dueDate: addDays(t, 4), type: "otro", clientId: clientIds[3]! });

  console.log("✓ Datos de ejemplo creados: 5 clientes, 5 proyectos, cobros, abonos, bóveda, apps, licencias y gastos.");
} catch (e) {
  console.error("❌", e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
