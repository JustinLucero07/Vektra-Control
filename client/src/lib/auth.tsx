import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { MeResponse } from "@shared/auth";
import { api, ApiError, setCsrfToken } from "./api";

export const ME_KEY = ["auth", "me"] as const;

async function fetchMe(): Promise<MeResponse | null> {
  try {
    const me = await api<MeResponse>("/auth/me");
    setCsrfToken(me.csrfToken);
    return me;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      setCsrfToken("");
      return null;
    }
    throw e;
  }
}

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 60_000, retry: false, refetchOnWindowFocus: false });
}

/** Devuelve el usuario autenticado (solo usar dentro de rutas protegidas). */
export function useUser() {
  const { data } = useMe();
  if (!data) throw new Error("useUser fuera de una ruta protegida");
  return data;
}

export function useRefreshMe() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: ME_KEY }), [qc]);
}

export function useLogout() {
  const qc = useQueryClient();
  return useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } catch {
      /* aunque falle, limpiamos el estado local */
    }
    setCsrfToken("");
    qc.clear();
    qc.setQueryData(ME_KEY, null);
  }, [qc]);
}
