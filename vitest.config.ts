import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: { __APP_BUILD__: JSON.stringify("0"), __WEB__: "false" },
  test: {
    // Node 25 and later have a localStorage of their own, empty without a file, that hides jsdom's.
    execArgv: ["--no-experimental-webstorage"],
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Shared CI runners are slower than a laptop: the default 5 s timed out on two render-heavy tests there.
    testTimeout: 15000,
  },
});
