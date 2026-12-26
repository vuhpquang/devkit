import type { ConvertOptions, Converted, ImageInfo } from "./image";

/** What `web/img-wasm` exports: the app's Rust image code (`src-tauri/src/img_core.rs`) behind a plain C ABI. */
interface Exports {
  memory: WebAssembly.Memory;
  dk_alloc(len: number): number;
  dk_free(ptr: number, len: number): void;
  dk_convert(data: number, len: number, opts: number, optsLen: number): number;
  dk_encode(data: number, len: number, w: number, h: number, opts: number, optsLen: number): number;
  dk_svg_size(w: number, h: number, opts: number, optsLen: number): number;
  dk_info(data: number, len: number): number;
}

export interface ImageEngine {
  convert(data: Uint8Array, o: EngineOptions): Converted;
  /** Encodes RGBA pixels. */
  encode(rgba: Uint8Array, width: number, height: number, o: EngineOptions): Converted;
  /** The size an SVG of this natural size is rendered at. */
  svgSize(width: number, height: number, o: EngineOptions): { width: number; height: number };
  info(data: Uint8Array): ImageInfo;
}

/** `rgba` = raw pixels, for the lossy WebP encoder. */
export type EngineOptions = Omit<ConvertOptions, "format"> & { format: ConvertOptions["format"] | "rgba" };

export function createEngine(instance: WebAssembly.Instance): ImageEngine {
  const x = instance.exports as unknown as Exports;
  const put = (bytes: Uint8Array): [number, number] => {
    const ptr = x.dk_alloc(bytes.length);
    if (!ptr) throw new Error("Not enough memory for this image.");
    new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes);
    return [ptr, bytes.length];
  };
  const opts = (o: EngineOptions) => put(new TextEncoder().encode(JSON.stringify(o)));
  const read = (ptr: number): Uint8Array => {
    const head = new DataView(x.memory.buffer, ptr, 8);
    const ok = head.getUint32(0, true);
    const len = head.getUint32(4, true);
    const bytes = new Uint8Array(x.memory.buffer, ptr + 8, len).slice();
    x.dk_free(ptr, len + 8);
    if (!ok) throw new Error(new TextDecoder().decode(bytes));
    return bytes;
  };
  const sized = (b: Uint8Array): Converted => {
    const v = new DataView(b.buffer);
    return { width: v.getUint32(0, true), height: v.getUint32(4, true), bytes: b.subarray(8) };
  };
  return {
    convert: (data, o) => sized(read(x.dk_convert(...put(data), ...opts(o)))),
    encode: (rgba, w, h, o) => sized(read(x.dk_encode(...put(rgba), w, h, ...opts(o)))),
    svgSize: (w, h, o) => {
      const r = sized(read(x.dk_svg_size(w, h, ...opts(o))));
      return { width: r.width, height: r.height };
    },
    info: (data) => JSON.parse(new TextDecoder().decode(read(x.dk_info(...put(data))))) as ImageInfo,
  };
}
