import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { isWeb } from "./platform";

/** HTTP for the online tools: the Tauri plugin in the app (scoped hosts, no CORS), the browser's own fetch on the web. */
export const fetch: (url: string, init?: RequestInit) => Promise<Response> = (url, init) =>
  isWeb ? window.fetch(url, init) : tauriFetch(url, init);
