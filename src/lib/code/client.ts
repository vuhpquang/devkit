import type { CodeEngine } from "./engine";

/** Calls into the ESLint / TypeScript worker, started on first use and shared by both playgrounds. */
let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

function start(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./code.heavy.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; value?: unknown; error?: string }>) => {
    const call = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.ok) call?.resolve(e.data.value);
    else call?.reject(new Error(e.data.error));
  };
  w.onerror = () => {
    for (const c of waiting.values()) c.reject(new Error("Couldn't load the TypeScript engine. Check your connection and try again."));
    waiting.clear();
    w.terminate();
    worker = null;
  };
  return (worker = w);
}

export function callCode<K extends keyof CodeEngine>(op: K, ...args: Parameters<CodeEngine[K]>): Promise<ReturnType<CodeEngine[K]>> {
  return new Promise((resolve, reject) => {
    // jsdom and very old browsers have no workers.
    if (typeof Worker === "undefined") return reject(new Error("This browser can't run the TypeScript engine."));
    const id = ++nextId;
    waiting.set(id, { resolve: resolve as (v: unknown) => void, reject });
    start().postMessage({ id, op, args });
  });
}
