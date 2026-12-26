import { describe, expect, it } from "vitest";
import { isSvg, parseSvg } from "./svgRaster";

const size = (attrs: string) => {
  const { width, height } = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}/>`);
  return [width, height];
};

describe("SVG size", () => {
  it("reads width / height, units and the viewBox", () => {
    expect(size('width="24" height="12"')).toEqual([24, 12]);
    expect(size('width="1in" height="72pt"')).toEqual([96, 96]);
    expect(size('viewBox="0 0 32 16"')).toEqual([32, 16]);
    expect(size('width="64" viewBox="0 0 32 16"')).toEqual([64, 32]);
    expect(size('width="100%" height="100%" viewBox="0,0,20,10"')).toEqual([20, 10]);
    expect(size("")).toEqual([100, 100]);
  });
  it("sets the target size and keeps the drawing area", () => {
    const m = parseSvg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"/>').markup(48, 24);
    expect(m).toContain('viewBox="0 0 24 12"');
    expect(m).toContain('width="48"');
  });
  it("tells SVGs apart and rejects broken ones", () => {
    expect(isSvg(new TextEncoder().encode('\ufeff<?xml version="1.0"?><svg/>'))).toBe(true);
    expect(isSvg(new Uint8Array([137, 80, 78, 71]))).toBe(false);
    expect(() => parseSvg("<html></html>")).toThrow("Not a valid SVG");
  });
});
