import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFixes, createCodeEngine } from "./engine";

const dir = "node_modules/typescript/lib";
const libs = Object.fromEntries(readdirSync(dir).filter((f) => /^lib\..*\.d\.ts$/.test(f)).map((f) => [`/lib/${f}`, readFileSync(`${dir}/${f}`, "utf8")]));
const e = createCodeEngine(libs);
const OPTS = { target: "ES2022", module: "ESNext", jsx: "react-jsx", strict: true, noUnchecked: false };

describe("code engine", () => {
  it("compiles, writes declarations and reports type errors", () => {
    const r = e.compile("export const a: number = 'x';\nexport async function f(s: string) { return s.length }\n", OPTS, false);
    expect(r.js).toContain("export async function f(s)");
    expect(r.dts).toContain("export declare function f(s: string): Promise<number>");
    expect(r.problems.map((p) => [p.rule, p.line])).toEqual([["TS2322", 1]]);
  });

  it("knows the DOM and older targets", () => {
    const r = e.compile("export const t = document.title ?? 'x'", { ...OPTS, target: "ES2017" }, false);
    expect(r.problems).toEqual([]);
    expect(r.js).not.toContain("??");
  });

  it("lints with a preset, own rules and type information", () => {
    const code = "async function f() { return 1 }\nf();\nlet x: any = 1;\nif (x == 2) f;\n";
    const ids = (typed: boolean) => e.lint(code, "recommended", { eqeqeq: "warn" }, typed, false).problems.map((p) => p.rule);
    expect(ids(true)).toContain("@typescript-eslint/no-floating-promises");
    expect(ids(false)).not.toContain("@typescript-eslint/no-floating-promises");
    expect(ids(false)).toEqual(expect.arrayContaining(["eqeqeq", "@typescript-eslint/no-explicit-any"]));
    expect(e.lint("var a = 1", "recommended", {}, false, false).problems.map((p) => p.rule)).toContain("no-var");
    expect(e.lint(code, "none", { eqeqeq: "warn" }, false, false).problems).toMatchObject([{ rule: "eqeqeq", line: 4, severity: "warning" }]);
  });

  it("fixes until nothing is left to fix", () => {
    const r = e.lint("var a = 1\nexport const b = a", "none", { "no-var": "error", "prefer-const": "error" }, false, false);
    expect(r.fixed).toBe("const a = 1\nexport const b = a");
  });

  it("explains a wrong rule and a syntax error", () => {
    expect(e.lint("let a", "none", { "no-such-rule": "error" }, false, false).configError).toMatch(/no-such-rule/);
    expect(e.lint("let = ", "none", {}, false, false).problems[0]).toMatchObject({ rule: "syntax", severity: "error" });
  });

  it("lists rules and prints the tree", () => {
    const rules = e.rules();
    expect(rules.find((r) => r.id === "eqeqeq")?.description).toBeTruthy();
    expect(rules.find((r) => r.id === "@typescript-eslint/no-floating-promises")?.typed).toBe(true);
    expect(e.ast("const a = 1n", false)).toContain('"type": "VariableDeclaration"');
  });

  it("skips overlapping fixes", () => {
    expect(applyFixes("abc", [{ fix: { range: [0, 2], text: "X" } }, { fix: { range: [1, 3], text: "Y" } }])).toBe("Xc");
  });
});
