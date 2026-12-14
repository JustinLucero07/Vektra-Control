import type { Request } from "express";

export const clientIp = (req: Request) => (req.ip ?? "").replace(/^::ffff:/, "").slice(0, 45) || null;
export const clientUa = (req: Request) => (req.get("user-agent") ?? "").slice(0, 255) || null;
