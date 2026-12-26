import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execSync } from "node:child_process";
import { imageWasm, lazyTools, sitePages } from "./vite.web";

/** Build number shown in About ("Version 0.3.0 (57)"): the commit count, like the Swift apps' builds. */
function buildNumber(): string {
  try {
    return execSync("git rev-list --count HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "0";
  }
}

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  // `--mode web`: the version at devkit.vuhpquang.com. Everything else is the app.
  const web = mode === "web";
  const wasm = web ? imageWasm(__dirname) : null;
  return {
  plugins: [...(wasm ? [lazyTools(), wasm.plugin, sitePages(__dirname, "dist-web")] : []), react(), tailwindcss()],

  define: {
    __APP_BUILD__: JSON.stringify(buildNumber()),
    __WEB__: JSON.stringify(web),
    __IMG_WASM__: JSON.stringify(wasm?.url ?? ""),
  },
  worker: { format: "es" as const },
  optimizeDeps: { exclude: ["@jsquash/webp"] },

  // A desktop app loads its bundle from disk; one ~1 MB chunk is fine.
  build: { chunkSizeWarningLimit: 2000, outDir: web ? "dist-web" : "dist" },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
  };
});
