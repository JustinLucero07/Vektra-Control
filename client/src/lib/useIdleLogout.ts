import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ME_KEY, useLogout, useUser } from "./auth";

/**
 * Cierra la sesión si no hay actividad durante el tiempo configurado en el servidor.
 * Así nadie puede ver datos en una pantalla olvidada abierta.
 */
export function useIdleLogout() {
  const { session } = useUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const last = useRef(Date.now());
  const lastPing = useRef(Date.now());

  useEffect(() => {
    const limit = session.idleMinutes * 60_000;
    const bump = () => {
      last.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart", "visibilitychange"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = setInterval(async () => {
      if (Date.now() - last.current > limit) {
        clearInterval(timer);
        await logout();
        navigate("/login?motivo=inactividad", { replace: true });
        return;
      }
      // Si hay actividad real en pantalla, mantiene viva la sesión del servidor.
      if (Date.now() - last.current < 60_000 && Date.now() - lastPing.current > 5 * 60_000) {
        lastPing.current = Date.now();
        qc.invalidateQueries({ queryKey: ME_KEY });
      }
    }, 15_000);
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [session.idleMinutes, logout, navigate, qc]);
}
