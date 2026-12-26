import { expect, it } from "vitest";
import { pxTo, remTo } from "./logic";

it("converts CSS and plain numbers", () => {
  expect(pxTo("a{margin:-8px 0 12.5px .5px;border:1px solid;color:#10px}", 16, "rem", 1).value).toBe("a{margin:-0.5rem 0 0.7813rem .5px;border:1px solid;color:#10px}");
  expect(pxTo("24\n0px\nvar(--a-10px)", 16, "em")).toEqual({ value: "1.5em\n0px\nvar(--a-10px)", count: 1 });
  expect(remTo("p{font:1.25rem/2em x}\n2", 10)).toEqual({ value: "p{font:12.5px/20px x}\n20px", count: 3 });
});
