import { expect, it } from "vitest";
import { pieces } from "./draw";

it("splits code into coloured pieces and loses nothing", async () => {
  const code = "// hi\nconst a = \"x\";\n\tf(1)\n\n";
  const lines = await pieces(code, "typescript", 2);
  expect(lines.map((l) => l.map((p) => p.text).join(""))).toEqual(["// hi", 'const a = "x";', "  f(1)"]);
  const roles = Object.fromEntries(lines.flat().map((p) => [p.text.trim(), p.role]));
  expect(roles).toMatchObject({ "// hi": "comment", const: "keyword", '"x"': "string", "1": "number", f: "fn" });
  expect(await pieces("a\nb", "text")).toHaveLength(2);
});
