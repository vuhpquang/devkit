import "./processShim";
import { createCodeEngine, type CodeEngine } from "./engine";
import { TS_LIBS } from "./tsLibs";

/** ESLint and TypeScript off the main thread. One request in, one answer out; see `client.ts`. */
export type CodeCall = { [K in keyof CodeEngine]: { id: number; op: K; args: Parameters<CodeEngine[K]> } }[keyof CodeEngine];

let engine: CodeEngine | null = null;

self.onmessage = (e: MessageEvent<CodeCall>) => {
  const { id, op, args } = e.data;
  try {
    engine ??= createCodeEngine(TS_LIBS);
    const run = engine[op] as (...a: unknown[]) => unknown;
    self.postMessage({ id, ok: true, value: run(...args) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: (err as Error).message ?? String(err) });
  }
};
