import encodeWebp from "@jsquash/webp/encode";
import type { ConvertOptions, Converted } from "./image";
import { createEngine, type ImageEngine } from "./imageEngine";

/** Requests from `imageWeb.ts`; conversions run here so a big photo doesn't freeze the page. */
export type Job =
  | { op: "info"; data: Uint8Array }
  | { op: "svgSize"; width: number; height: number; options: ConvertOptions }
  | { op: "convert"; data: Uint8Array; options: ConvertOptions }
  | { op: "encode"; rgba: Uint8Array; width: number; height: number; options: ConvertOptions };

let engine: Promise<ImageEngine> | null = null;
function load(): Promise<ImageEngine> {
  engine ??= fetch(__IMG_WASM__)
    .then(async (res) => {
      if (!res.ok) throw new Error();
      return createEngine((await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance);
    })
    .catch(() => {
      engine = null;
      throw new Error("Couldn't load the image converter. Check your connection and try again.");
    });
  return engine;
}

async function run(job: Job) {
  let e = await load();
  if (job.op === "info") return e.info(job.data);
  if (job.op === "svgSize") return e.svgSize(job.width, job.height, job.options);
  const o = job.options;
  const make = (format: ConvertOptions["format"] | "rgba"): Converted =>
    job.op === "convert"
      ? e.convert(job.data, { ...o, format })
      : e.encode(job.rgba, job.width, job.height, { ...o, format });
  if (o.format !== "webp" || o.lossless) return make(o.format);
  // Lossy WebP: libwebp, like the app.
  const px = make("rgba");
  const image = new ImageData(new Uint8ClampedArray(px.bytes), px.width, px.height);
  return { ...px, bytes: new Uint8Array(await encodeWebp(image, { quality: o.quality ?? 85 })) };
}

self.onmessage = async (ev: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = ev.data;
  try {
    self.postMessage({ id, result: await run(job) });
  } catch (err) {
    // A trap (out of memory) leaves the instance unusable: start a fresh one next time.
    const trap = err instanceof WebAssembly.RuntimeError;
    if (trap) engine = null;
    self.postMessage({ id, error: trap ? "This image is too large for the browser. Try the Mac app." : (err as Error).message });
  }
};
