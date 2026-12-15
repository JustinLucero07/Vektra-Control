import { Router } from "express";
import { z } from "zod";
import { pool } from "../../db/client";
import { isAdmin } from "../../lib/route";
import { requireAuth } from "../../middleware/auth";
import { parseQuery } from "../../middleware/validate";

/** Buscador global (Ctrl+K): clientes, proyectos, cobros, accesos y apps. Nunca devuelve secretos. */
export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.get("/", async (req, res) => {
  const { q } = parseQuery(z.object({ q: z.string().trim().min(1).max(80) }), req);
  const term = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const admin = isAdmin(req);
  const run = async (sql: string, params: unknown[]) => (await pool.query(sql, params))[0] as Record<string, unknown>[];

  const [clients, projects, invoices, vault, apps] = await Promise.all([
    run(
      `SELECT id, name, company, id_number idNumber FROM clients WHERE deleted_at IS NULL
       AND (name LIKE ? OR company LIKE ? OR id_number LIKE ? OR email LIKE ? OR phone LIKE ?) ORDER BY name LIMIT 6`,
      [term, term, term, term, term],
    ),
    run(
      `SELECT p.id, p.name, p.domain, c.name clientName FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.deleted_at IS NULL AND (p.name LIKE ? OR p.domain LIKE ? OR p.url LIKE ? OR p.technology LIKE ?) ORDER BY p.name LIMIT 6`,
      [term, term, term, term],
    ),
    run(
      `SELECT i.id, i.number, i.concept, i.status, i.amount, c.name clientName FROM invoices i JOIN clients c ON c.id = i.client_id
       WHERE i.number LIKE ? OR i.concept LIKE ? OR c.name LIKE ? ORDER BY i.issue_date DESC LIMIT 6`,
      [term, term, term],
    ),
    run(
      `SELECT v.id, v.title, v.type, v.username, c.name clientName FROM vault_entries v LEFT JOIN clients c ON c.id = v.client_id
       WHERE (v.title LIKE ? OR v.username LIKE ? OR v.url LIKE ? OR c.name LIKE ?) ${admin ? "" : "AND v.assistant_visible = 1"}
       ORDER BY v.updated_at DESC LIMIT 6`,
      [term, term, term, term],
    ),
    run(`SELECT id, name, version FROM apps WHERE deleted_at IS NULL AND (name LIKE ? OR description LIKE ?) LIMIT 4`, [term, term]),
  ]);
  res.json({ clients, projects, invoices, vault, apps });
});
