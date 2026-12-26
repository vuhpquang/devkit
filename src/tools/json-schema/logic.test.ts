import { describe, expect, it } from "vitest";
import { schemaFrom } from "./logic";

describe("schemaFrom", () => {
  it("merges list items: optional keys, mixed numbers, nulls", () => {
    const s = schemaFrom('[{"id":1,"p":2,"n":null},{"id":2,"p":2.5,"n":"x","extra":true}]');
    expect(s.items).toEqual({
      type: "object",
      properties: { id: { type: "integer" }, p: { type: "number" }, n: { type: ["null", "string"] }, extra: { type: "boolean" } },
      required: ["id", "p", "n"],
    });
  });
  it("finds formats, and drops them when samples disagree", () => {
    expect(schemaFrom('["2026-12-26","2026-01-01"]').items).toEqual({ type: "string", format: "date" });
    expect(schemaFrom('["2026-12-26","soon"]').items).toEqual({ type: "string" });
    expect(schemaFrom('["2026-12-26"]', false).items).toEqual({ type: "string" });
  });
  it("handles empty values", () => {
    expect(schemaFrom("{}")).toMatchObject({ type: "object", properties: {} });
    expect(schemaFrom("[]")).not.toHaveProperty("items");
  });
});
