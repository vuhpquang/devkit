import type { ConvertOptions, Converted, ImageInfo } from "./image";
import type { Job } from "./imageWorker";
import { isSvg, parseSvg, rasterize } from "./svgRaster";

/** The web version of the image commands: the app's Rust code as WebAssembly in a worker, SVGs drawn by the browser. */

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function start(): Worker {
  const w = new Worker(new URL("./imageWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ id: number; result?: never; error?: string }>) => {
    const p = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error !== undefined) p?.reject(new Error(e.data.error));
    else p?.resolve(e.data.result as never);
  };
  w.onerror = () => {
    for (const p of waiting.values()) p.reject(new Error("The image converter stopped. Reload the page and try again."));
    waiting.clear();
    worker = null;
  };
  return w;
}

function send<T>(job: Job): Promise<T> {
  worker ??= start();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (v: never) => void, reject });
    worker!.postMessage({ id, job });
  });
}

const parse = (data: Uint8Array) => parseSvg(new TextDecoder().decode(data));

export async function convertImage(data: Uint8Array, options: ConvertOptions): Promise<Converted> {
  if (!isSvg(data)) return send({ op: "convert", data, options });
  const svg = parse(data);
  const { width, height } = await send<{ width: number; height: number }>({ op: "svgSize", width: svg.width, height: svg.height, options });
  return send({ op: "encode", rgba: await rasterize(svg, width, height), width, height, options });
}

export async function imageInfo(data: Uint8Array): Promise<ImageInfo> {
  if (!isSvg(data)) return send({ op: "info", data });
  const { width, height } = parse(data);
  return { format: "svg", width, height, hasAlpha: true };
}
