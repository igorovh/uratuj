import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  // The GitHub Pages mirror lives under /uratuj/; the Coolify server serves from the root.
  base: process.env.BASE_PATH ?? "/",
  input: {
    main: resolve(import.meta.dirname, "index.html"),
    admin: resolve(import.meta.dirname, "admin.html"),
  },
  server: {
    proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` },
  },
});
