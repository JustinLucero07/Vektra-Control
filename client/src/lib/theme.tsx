import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemePref = "light" | "dark" | "system";
type Resolved = "light" | "dark";

const KEY = "vk-theme";
const media = () => window.matchMedia("(prefers-color-scheme: dark)");
const resolve = (p: ThemePref): Resolved => (p === "system" ? (media().matches ? "dark" : "light") : p);

function apply(resolved: Resolved, animate: boolean) {
  const r = document.documentElement;
  if (animate) {
    r.classList.add("theme-transition");
    window.setTimeout(() => r.classList.remove("theme-transition"), 300);
  }
  r.setAttribute("data-theme", resolved);
  r.style.colorScheme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#07090E" : "#F6F7F9");
}

const Ctx = createContext<{ pref: ThemePref; resolved: Resolved; setPref: (p: ThemePref) => void } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() => (localStorage.getItem(KEY) as ThemePref) || "system");
  const [resolved, setResolved] = useState<Resolved>(() => resolve(pref));

  const setPref = useCallback((p: ThemePref) => {
    localStorage.setItem(KEY, p);
    setPrefState(p);
    const r = resolve(p);
    setResolved(r);
    apply(r, true);
  }, []);

  // Si está en "Automático", sigue los cambios del sistema operativo.
  useEffect(() => {
    apply(resolved, false);
    if (pref !== "system") return;
    const m = media();
    const onChange = () => {
      const r = resolve("system");
      setResolved(r);
      apply(r, true);
    };
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pref]);

  return <Ctx.Provider value={{ pref, resolved, setPref }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTheme fuera de ThemeProvider");
  return c;
}

/** Colores actuales del tema (para gráficas SVG, que no leen variables CSS). */
export function useThemeColors() {
  const { resolved } = useTheme();
  const [colors, setColors] = useState(() => readColors());
  useEffect(() => setColors(readColors()), [resolved]);
  return colors;
}

function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(`--color-${n}`).trim();
  return {
    bg: v("bg"), surface: v("surface"), line: v("line"), lineStrong: v("line-strong"), fg: v("fg"), muted: v("muted"),
    subtle: v("subtle"), cyan: v("cyan"), sky: v("sky"), blue: v("blue"), violet: v("violet"), success: v("success"),
    warning: v("warning"), danger: v("danger"),
  };
}
