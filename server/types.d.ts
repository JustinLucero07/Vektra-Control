import type { SessionRow, UserRow } from "./lib/session";

declare global {
  namespace Express {
    interface Request {
      session?: SessionRow;
      user?: UserRow;
    }
  }
}
export {};
