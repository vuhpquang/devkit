import { describe, expect, it } from "vitest";
import { clean, inspect } from "./logic";

describe("inspect", () => {
  it("finds hidden characters, odd spaces and look-alikes", () => {
    const r = inspect("pаypal\u200b\u00a0ok\u202e\n\u0007x");
    expect(r.filter((c) => c.kind !== "normal").map((c) => [c.code, c.kind, c.line, c.column])).toEqual([
      ["U+0430", "lookalike", 1, 2], ["U+200B", "hidden", 1, 7], ["U+00A0", "space", 1, 8], ["U+202E", "direction", 1, 11], ["U+0007", "control", 2, 1],
    ]);
    expect(clean(r)).toBe("paypal ok\nx");
  });
  it("leaves emoji, Vietnamese and Russian alone", () => {
    for (const s of ["👨‍👩‍👧 ❤️ 👍🏽", "Đà Nẵng", "Привет, как дела", "Ελλάδα"]) expect(inspect(s).filter((c) => c.kind !== "normal"), s).toEqual([]);
  });
  it("describes ordinary characters", () => {
    expect(inspect("ẵ")[0]).toMatchObject({ code: "U+1EB5", name: "Latin letter", utf8: "E1 BA B5" });
    expect(inspect("😀")[0]).toMatchObject({ code: "U+1F600", utf8: "F0 9F 98 80" });
  });
});
