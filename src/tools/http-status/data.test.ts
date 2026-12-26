import { expect, it } from "vitest";
import { STATUSES, findStatus } from "./data";

it("finds codes by number, class and words", () => {
  expect(findStatus("40").map((s) => s.code)).toEqual([400, 401, 402, 403, 404, 405, 406, 407, 408, 409]);
  expect(findStatus("5xx").every((s) => s.code >= 500)).toBe(true);
  expect(findStatus("rate limited")[0].code).toBe(429);
  expect(findStatus("cloudflare")).toHaveLength(7);
  expect(new Set(STATUSES.map((s) => s.code)).size).toBe(STATUSES.length);
});
