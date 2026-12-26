import wasm from "jq-web/jq.wasm?url";

type Jq = { raw: (json: string, filter: string, flags?: string[]) => string };

/** Runs a jq filter (jq itself, compiled to WebAssembly). Throws jq's own message. */
export async function runJq(json: string, filter: string, flags: string[]): Promise<string> {
  // Read by the loader line that vite.heavy.ts patches.
  (globalThis as { __DEVKIT_JQ_WASM__?: string }).__DEVKIT_JQ_WASM__ = wasm;
  const jq = (await (await import("jq-web")).default) as Jq;
  return jq.raw(json, filter, flags);
}
