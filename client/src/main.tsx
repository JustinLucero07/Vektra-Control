import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { router } from "./router";
import { ME_KEY } from "./lib/auth";
import { setUnauthorizedHandler } from "./lib/api";
import { ThemeProvider, useTheme } from "./lib/theme";
import "./styles/index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

// Si cualquier petición responde "sesión expirada", se actualiza el estado y el router redirige al login.
setUnauthorizedHandler(() => {
  queryClient.setQueryData(ME_KEY, null);
  router.navigate("/login?motivo=expirada", { replace: true });
});

function ThemedToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "!bg-surface !border !border-line !text-fg !rounded-xl !shadow-2xl !shadow-black/50 !font-sans",
          description: "!text-muted",
        },
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <ThemedToaster />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
