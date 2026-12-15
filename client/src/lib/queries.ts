import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export interface ClientOption { id: number; name: string; company: string | null }
export interface ProjectOption { id: number; name: string; clientId: number; clientName: string }

/** Opciones de clientes y proyectos para los selects de los formularios. */
export function useClientOptions() {
  return useQuery({
    queryKey: ["options", "clients"],
    queryFn: () => api<ClientOption[]>("/clients/options"),
    staleTime: 60_000,
    select: (rows) => rows.map((c) => ({ value: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name })),
  });
}

export function useProjectOptions(clientId?: string | number | null) {
  return useQuery({
    queryKey: ["options", "projects"],
    queryFn: () => api<ProjectOption[]>("/projects/options"),
    staleTime: 60_000,
    select: (rows) =>
      rows
        .filter((p) => !clientId || p.clientId === Number(clientId))
        .map((p) => ({ value: p.id, label: clientId ? p.name : `${p.name} · ${p.clientName}` })),
  });
}

export const toOptions = (e: { values: readonly string[]; names: Record<string, string> }) =>
  e.values.map((v) => ({ value: v, label: e.names[v]! }));
