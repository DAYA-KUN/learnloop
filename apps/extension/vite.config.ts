import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { copyFileSync, mkdirSync, readdirSync, statSync, existsSync } from "fs";

function copyPublicAssets() {
  return {
    name: "copy-public-assets",
    closeBundle() {
      const pub = resolve(__dirname, "public");
      const dist = resolve(__dirname, "dist");
      mkdirSync(dist, { recursive: true });
      for (const name of readdirSync(pub)) {
        const src = resolve(pub, name);
        if (statSync(src).isFile()) copyFileSync(src, resolve(dist, name));
      }
    },
  };
}

/** Extension pages + background (ES modules are OK here). */
export default defineConfig({
  plugins: [react(), copyPublicAssets()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, "popup.html"),
        sidepanel: resolve(__dirname, "sidepanel.html"),
        background: resolve(__dirname, "src/background/index.ts"),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === "background") return "background.js";
          return "assets/[name]-[hash].js";
        },
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
