import { describe, expect, it } from "vitest";
import { decodeFields, printFields, readBytes, unframe } from "./logic";

const print = (s: string) => printFields(decodeFields(readBytes(s)));

describe("protobuf without a schema", () => {
  it("reads the examples of the protobuf docs", () => {
    expect(print("08 96 01")).toBe("1: 150\n");
    expect(print("12 07 74 65 73 74 69 6e 67")).toBe('2: "testing"\n');
    expect(print("1a 03 08 96 01")).toBe("3 {\n  1: 150\n}\n");
  });
  it("reads negative numbers, floats, dates and bytes", () => {
    expect(print("08 ff ff ff ff ff ff ff ff ff 01")).toBe("1: 18446744073709551615  // int64 -1\n");
    expect(print("0d 00 00 c0 3f")).toBe("1: 1.5  // float, or fixed32 1069547520\n");
    expect(print("0x08,0x80,0xe2,0xcf,0xaa,0x06")).toContain("2023-11-14T");
    expect(print("0a 02 ff fe")).toBe("1: <ff fe>  // 2 bytes\n");
  });
  it("accepts Base64 and gRPC frames", () => {
    expect(print("CJYB")).toBe("1: 150\n");
    expect(unframe(readBytes("00 00 00 00 03 08 96 01"))).toMatchObject({ framed: true, bytes: Uint8Array.of(8, 150, 1) });
    expect(unframe(readBytes("08 96 01")).framed).toBe(false);
  });
  it("says what's wrong", () => {
    expect(() => print("08")).toThrow("ends in the middle");
    expect(() => print("12 07 74")).toThrow("ends early");
    expect(() => print("0f")).toThrow("wire type 7");
    expect(() => print("!!")).toThrow("neither hex nor Base64");
  });
});
