import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEngine } from "../src/lib/imageEngine";

const WASM = "web/img-wasm/target/wasm32-unknown-unknown/release/devkit_img_wasm.wasm";

// Needs `npm run build:wasm`; the web deploy always builds it first.
describe.skipIf(!existsSync(WASM))("image engine (wasm)", async () => {
  const load = async () => createEngine((await WebAssembly.instantiate(readFileSync(WASM), {})).instance);
  const pixels = (w: number, h: number) => new Uint8Array(w * h * 4).map((_, i) => [10, 200, 30, 255][i % 4]);

  it("encodes, reads back and resizes every format", async () => {
    const e = await load();
    for (const format of ["png", "jpeg", "gif", "bmp", "tiff"] as const) {
      const made = e.encode(pixels(40, 20), 40, 20, { format });
      expect(e.info(made.bytes)).toMatchObject({ format, width: 40, height: 20 });
      const small = e.convert(made.bytes, { format: "png", resize: { width: 10 } });
      expect([small.width, small.height], format).toEqual([10, 5]);
    }
    const lossless = e.encode(pixels(8, 8), 8, 8, { format: "webp", lossless: true });
    expect(e.info(lossless.bytes)).toMatchObject({ format: "webp", width: 8 });
    const ico = e.encode(pixels(64, 64), 64, 64, { format: "ico", icoSizes: [16, 32] });
    expect(ico.bytes[4]).toBe(2);
    expect(e.encode(pixels(2, 2), 2, 2, { format: "rgba" }).bytes).toHaveLength(16);
  });

  it("sizes SVGs like the app and reports errors", async () => {
    const e = await load();
    expect(e.svgSize(24, 12, { format: "png", resize: { width: 48 } })).toEqual({ width: 48, height: 24 });
    expect(e.svgSize(24, 12, { format: "png" })).toEqual({ width: 24, height: 12 });
    expect(() => e.info(new Uint8Array([1, 2, 3]))).toThrow("Couldn't read the image");
  });
});
