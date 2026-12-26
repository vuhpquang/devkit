import { expect, it } from "vitest";
import { optimizeText } from "./logic";

const SVG = `<?xml version="1.0"?><!-- x --><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><g id="layer"><path id="p" d="M 1.23456 2.34567 L 10.00001 10"/></g></svg>`;
const o = { precision: 2, keepIds: false, removeSize: false, pretty: false };

it("shrinks and follows the options", () => {
  const out = optimizeText(SVG, o);
  expect(out.length).toBeLessThan(SVG.length / 1.5);
  expect(out).not.toContain("id=");
  expect(optimizeText(SVG, { ...o, keepIds: true })).toContain('id="p"');
  expect(optimizeText(SVG, { ...o, removeSize: true })).toMatch(/^<svg xmlns="[^"]+" viewBox="0 0 24 24">/);
  expect(optimizeText(SVG, { ...o, pretty: true })).toContain("\n");
  expect(() => optimizeText("hello", o)).toThrow("SVG");
  expect(() => optimizeText("<svg><g></svg>", o)).toThrow(/Line 1/);
});
