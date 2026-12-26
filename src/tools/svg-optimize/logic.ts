import { optimize } from "svgo/browser";

export interface SvgOptions {
  /** Decimals kept in paths. */
  precision: number;
  keepIds: boolean;
  /** Width and height go, the viewBox stays: the picture then fills its box. */
  removeSize: boolean;
  pretty: boolean;
}

export function optimizeText(svg: string, o: SvgOptions): string {
  if (!/<svg[\s>]/i.test(svg)) throw new Error("This doesn't look like an SVG.");
  try {
    return optimize(svg, {
      multipass: true,
      floatPrecision: o.precision,
      js2svg: { pretty: o.pretty, indent: 2 },
      plugins: [{ name: "preset-default", params: { overrides: o.keepIds ? { cleanupIds: false } : {} } }, ...(o.removeSize ? (["removeDimensions"] as const) : [])],
    }).data;
  } catch (e) {
    throw new Error((e as Error).message.split("\n")[0].replace(/^SvgoParserError:\s*/, "").replace(/^<input>:(\d+):(\d+):\s*/, "Line $1, column $2: "));
  }
}
