import { defineConfig } from "vite";
import path from "path";
import fs from "fs";

const rawPort = process.env.PORT || "5173";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH || "/";
const rootDir = path.resolve(import.meta.dirname);
const outDir = path.resolve(rootDir, "dist");

function copyStaticBrandAssets() {
  return {
    name: "copy-static-brand-assets",
    closeBundle() {
      const copies = ["icons", "fonts", "sw.js", "firebase-messaging-sw.js"];
      for (const rel of copies) {
        const src = path.join(rootDir, rel);
        const dest = path.join(outDir, rel);
        if (fs.existsSync(src)) {
          fs.cpSync(src, dest, { recursive: true, force: true });
        }
      }
    },
  };
}

export default defineConfig({
  base: basePath,
  root: rootDir,
  publicDir: false,
  plugins: [copyStaticBrandAssets()],
  build: {
    outDir,
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    headers: {
      "Cache-Control": "no-store",
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
