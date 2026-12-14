export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, "bad_request", details);
export const unauthorized = (msg = "Sesión no válida o expirada") => new HttpError(401, msg, "unauthorized");
export const forbidden = (msg = "No tienes permiso para esta acción") => new HttpError(403, msg, "forbidden");
export const notFound = (msg = "No encontrado") => new HttpError(404, msg, "not_found");
export const conflict = (msg: string) => new HttpError(409, msg, "conflict");
