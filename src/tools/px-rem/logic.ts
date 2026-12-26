const round = (n: number) => String(Number(n.toFixed(4)));

/** Every px length in `text` (a number alone counts too) as rem or em. Lengths up to `keep` px stay: hairlines shouldn't scale. */
export function pxTo(text: string, base: number, unit: "rem" | "em", keep = 0): { value: string; count: number } {
  let count = 0;
  const conv = (n: string) => {
    count++;
    const v = Number(n) / base;
    return v === 0 ? "0" : `${round(v)}${unit}`;
  };
  const value = text
    .split("\n")
    .map((l) => (/^\s*-?\d*\.?\d+\s*$/.test(l) ? l.replace(/-?\d*\.?\d+/, conv) : l.replace(/(?<![\w.#-])(-?\d*\.?\d+)px\b/gi, (all, n: string) => (Math.abs(Number(n)) <= keep ? all : conv(n)))))
    .join("\n");
  return { value, count };
}

export function remTo(text: string, base: number): { value: string; count: number } {
  let count = 0;
  const conv = (n: string) => (count++, Number(n) === 0 ? "0" : `${round(Number(n) * base)}px`);
  const value = text
    .split("\n")
    .map((l) => (/^\s*-?\d*\.?\d+\s*$/.test(l) ? l.replace(/-?\d*\.?\d+/, conv) : l.replace(/(?<![\w.#-])(-?\d*\.?\d+)r?em\b/gi, (_, n: string) => conv(n))))
    .join("\n");
  return { value, count };
}
