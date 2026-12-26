import { expect, it } from "vitest";
import { contrastRatio, parseColor, type Rgba } from "../color-converter/logic";
import { suggest } from "./logic";

const c = (s: string) => (parseColor(s) as { color: Rgba }).color;

it("moves a colour just far enough", () => {
  const fixed = suggest(c("#9aa0a6"), c("#ffffff"), 4.5)!;
  const r = contrastRatio(fixed, c("#ffffff"));
  expect(r).toBeGreaterThanOrEqual(4.5);
  expect(r).toBeLessThan(4.7);
  expect(suggest(c("#777777"), c("#777777"), 7)).toBeNull();
  expect(suggest(c("#000000"), c("#ffffff"), 7)).toEqual({ r: 0, g: 0, b: 0, a: 1 });
});
