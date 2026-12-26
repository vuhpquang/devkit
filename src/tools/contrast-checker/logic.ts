import { contrastRatio, hslToRgb, rgbToHsl, type Rgba } from "../color-converter/logic";

/** The closest lightness of `color` that reaches `target` on `other`; null when neither black nor white end does. */
export function suggest(color: Rgba, other: Rgba, target: number): Rgba | null {
  const { h, s, l } = rgbToHsl(color);
  let best: Rgba | null = null;
  let distance = Infinity;
  for (let i = 0; i <= 1000; i++) {
    const lightness = i / 10;
    const d = Math.abs(lightness - l);
    if (d >= distance) continue;
    const [r, g, b] = hslToRgb(h, s / 100, lightness / 100).map(Math.round);
    const c = { r, g, b, a: 1 };
    if (contrastRatio(c, other) >= target) {
      best = c;
      distance = d;
    }
  }
  return best;
}
