import { describe, expect, it } from "vitest";
import { overHttps } from "./https";

describe("plain http", () => {
  it("goes to the same address over https", () => {
    for (const path of ["/", "/json-format?x=1&y=a%20b", "/sw.js"]) {
      const r = overHttps(new URL(`http://devkit.vuhpquang.com${path}`));
      expect([r?.status, r?.headers.get("Location")]).toEqual([308, `https://devkit.vuhpquang.com${path}`]);
    }
  });

  it("serves https and the local server", () => {
    for (const url of ["https://devkit.vuhpquang.com/", "http://localhost:8787/", "http://127.0.0.1:8787/"]) expect(overHttps(new URL(url)), url).toBeNull();
  });
});
