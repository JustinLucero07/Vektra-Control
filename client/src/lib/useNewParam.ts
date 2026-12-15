import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

/**
 * Estado "creando" de una página, que también se abre con ?nuevo=1
 * (lo usan el buscador Ctrl+K y las acciones rápidas del celular).
 */
export function useNewParam(): [boolean, (v: boolean) => void] {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get("nuevo") === "1");
  useEffect(() => {
    if (params.get("nuevo") === "1") {
      setOpen(true);
      const next = new URLSearchParams(params);
      next.delete("nuevo");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
  return [open, setOpen];
}
