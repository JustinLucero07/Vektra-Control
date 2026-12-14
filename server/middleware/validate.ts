import type { Request } from "express";
import type { z } from "zod";

/** Valida y devuelve el body tipado. Lanza ZodError (lo convierte en 400 el manejador de errores). */
export const parseBody = <S extends z.ZodType>(schema: S, req: Request): z.output<S> => schema.parse(req.body ?? {});

export const parseQuery = <S extends z.ZodType>(schema: S, req: Request): z.output<S> => schema.parse(req.query ?? {});
