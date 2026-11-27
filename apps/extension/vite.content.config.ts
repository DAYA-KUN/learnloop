import { defineConfig } from "vite";
import { resolve } from "path";
import { copyFileSync, readdirSync, existsSync } from "fs";

/**
 * Content script MUST be a single IIFE file with no imports.
 * Chrome content_scripts cannot load ES module graphs.
 */
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, "src/content/index.tsx"),
      name: "LearnLoopContent",
      formats: ["iife"],
      fileName: () => "content.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        assetFileNames: "assets/content-[hash][extname]",
      },
    },
  },
  plugins: [
    {
      name: "copy-content-css",
      closeBundle() {
        const assets = resolve(__dirname, "dist/assets");
        if (!existsSync(assets)) return;
        const css = readdirSync(assets).find((f) => f.startsWith("content-") && f.endsWith(".css"));
        if (css) copyFileSync(resolve(assets, css), resolve(__dirname, "dist/content.css"));
      },
    },
  ],
});
