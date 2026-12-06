import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The GitHub Pages mirror lives under /uratuj/; the Coolify server serves from the root.
  base: process.env.BASE_PATH ?? "/",
  server: {
    proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` },
  },
});
