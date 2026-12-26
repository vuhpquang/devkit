/// <reference types="vite/client" />

/** True in the web build (vite.config.ts, `--mode web`). */
declare const __WEB__: boolean;
/** URL of the image engine in the web build ("" elsewhere). */
declare const __IMG_WASM__: string;

/** Commit count at build time (vite.config.ts). */
declare const __APP_BUILD__: string;
