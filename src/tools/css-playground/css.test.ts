import { expect, it } from "vitest";
import { bezierCss, flexCss, gradientCss, gridCss, shadowCss } from "./css";

it("writes CSS", () => {
  const stops = [{ color: "#fff", at: 80 }, { color: "#000", at: 0 }];
  expect(gradientCss({ kind: "linear", angle: 90, stops })).toBe("linear-gradient(90deg, #000 0%, #fff 80%)");
  expect(gradientCss({ kind: "conic", angle: 10, stops })).toBe("conic-gradient(from 10deg, #000 0%, #fff 80%)");
  expect(shadowCss([{ x: 0, y: 4, blur: 12, spread: -2, color: "#0a1428", opacity: 20, inset: true }])).toBe("inset 0 4px 12px -2px rgb(10 20 40 / 20%)");
  expect(bezierCss([0.42, 0, 1, 1])).toBe("ease-in");
  expect(bezierCss([0.1, 0.333, 1, 1.2])).toBe("cubic-bezier(0.1, 0.33, 1, 1.2)");
  expect(flexCss({ direction: "row", justify: "center", align: "stretch", wrap: false, gap: 8, items: 3 })).toBe("display: flex;\njustify-content: center;\nalign-items: stretch;\ngap: 8px;");
  expect(gridCss({ columns: 3, min: 120, auto: true, rowHeight: 0, gap: 8, columnGap: 16, items: 6 })).toContain("repeat(auto-fill, minmax(120px, 1fr));\ngap: 8px 16px;");
});
