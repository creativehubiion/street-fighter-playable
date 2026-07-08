import { defineConfig } from "vite";

// Dev server with hot reload for on-the-fly editing.
// For final ad-network delivery we can add a single-file inline build step later.
export default defineConfig({
  root: ".",
  // Relative base so the build works under a GitHub Pages /repo/ subpath.
  base: "./",
  server: {
    host: true,
    port: 5173,
    open: false,
  },
  build: {
    outDir: "dist",
    target: "es2018",
    assetsInlineLimit: 0,
  },
});
