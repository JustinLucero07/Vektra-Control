import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: r("./client"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@shared": r("./shared"), "@": r("./client/src") },
  },
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:3000", changeOrigin: false } },
  },
  build: {
    outDir: r("./dist/client"),
    emptyOutDir: true,
    sourcemap: false,
    // Nunca incrustar archivos como data: URI (la CSP solo permite fuentes de "self").
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
});
