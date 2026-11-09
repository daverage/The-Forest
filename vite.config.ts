import { defineConfig } from "vite";

// Relative base so the build works on any static host (GitHub Pages sub-paths included).
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    sourcemap: true,
  },
  server: {
    host: true,
  },
});
