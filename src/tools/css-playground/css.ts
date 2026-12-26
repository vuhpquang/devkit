/** The CSS each part of the playground writes. */

export interface Stop {
  color: string;
  at: number;
}
export interface Gradient {
  kind: "linear" | "radial" | "conic";
  angle: number;
  stops: Stop[];
}
export const gradientCss = (g: Gradient): string => {
  const stops = [...g.stops].sort((a, b) => a.at - b.at).map((s) => `${s.color} ${s.at}%`).join(", ");
  return g.kind === "linear" ? `linear-gradient(${g.angle}deg, ${stops})` : g.kind === "radial" ? `radial-gradient(circle, ${stops})` : `conic-gradient(from ${g.angle}deg, ${stops})`;
};

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}
export function shadowCss(list: Shadow[]): string {
  return list
    .map((s) => {
      const n = parseInt(s.color.slice(1), 16);
      return `${s.inset ? "inset " : ""}${[s.x, s.y, s.blur, s.spread].map((v) => (v ? `${v}px` : "0")).join(" ")} rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${s.opacity}%)`;
    })
    .join(",\n    ");
}

export type Bezier = [number, number, number, number];
export const EASINGS: { name: string; value: Bezier }[] = [
  { name: "ease", value: [0.25, 0.1, 0.25, 1] },
  { name: "ease-in", value: [0.42, 0, 1, 1] },
  { name: "ease-out", value: [0, 0, 0.58, 1] },
  { name: "ease-in-out", value: [0.42, 0, 0.58, 1] },
  { name: "Quick out", value: [0.16, 1, 0.3, 1] },
  { name: "Sharp", value: [0.4, 0, 0.6, 1] },
  { name: "Overshoot", value: [0.34, 1.4, 0.64, 1] },
];
export const bezierCss = (b: Bezier) => EASINGS.find((e) => e.name.startsWith("ease") && e.value.every((v, i) => v === b[i]))?.name ?? `cubic-bezier(${b.map((n) => Number(n.toFixed(2))).join(", ")})`;

export interface Flex {
  direction: string;
  justify: string;
  align: string;
  wrap: boolean;
  gap: number;
  items: number;
}
export const flexCss = (f: Flex) => `display: flex;\n${f.direction === "row" ? "" : `flex-direction: ${f.direction};\n`}${f.wrap ? "flex-wrap: wrap;\n" : ""}justify-content: ${f.justify};\nalign-items: ${f.align};\ngap: ${f.gap}px;`;

export interface Grid {
  columns: number;
  /** 0 = as many columns of `min` px as fit. */
  min: number;
  auto: boolean;
  rowHeight: number;
  gap: number;
  columnGap: number;
  items: number;
}
export const gridCss = (g: Grid) =>
  `display: grid;\ngrid-template-columns: ${g.auto ? `repeat(auto-fill, minmax(${g.min}px, 1fr))` : `repeat(${g.columns}, minmax(0, 1fr))`};\n${g.rowHeight ? `grid-auto-rows: ${g.rowHeight}px;\n` : ""}gap: ${g.gap === g.columnGap ? `${g.gap}px` : `${g.gap}px ${g.columnGap}px`};`;
