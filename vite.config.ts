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
  build: {
    rolldownOptions: {
      output: {
        // React and the song list change rarely, so a code-only deploy leaves them cached in browsers and on the CDN.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "songs", test: /src[\\/]data[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` },
  },
});
