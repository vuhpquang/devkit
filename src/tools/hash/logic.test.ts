import { describe, it, expect } from "vitest";
import { hashAll, hashBytes, hmacAll, matching } from "./logic";

describe("hashAll", () => {
  it("hashes the empty string with known digests", () => {
    const r = hashAll("");
    expect(r.md5).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(r.sha1).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
    expect(r.sha256).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
});

describe("HMAC, files and checksums", () => {
  it("matches RFC 4231 / 2202", () => {
    const r = hmacAll("what do ya want for nothing?", "Jefe");
    expect(r.sha256).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    expect(r.md5).toBe("750c783e6ab0b503eaa86e310a5db738");
  });
  it("hashes bytes like text, also over several pieces", async () => {
    const text = "Đà Nẵng ".repeat(150_000);
    expect(await hashBytes(new TextEncoder().encode(text))).toEqual(hashAll(text));
    expect(await hashBytes(new Uint8Array())).toEqual(hashAll(""));
  });
  it("finds the digest a checksum equals", () => {
    const d = hashAll("abc");
    expect(matching(d, `sha256:${d.sha256.toUpperCase()}`)).toBe("sha256");
    expect(matching(d, `${d.md5}  file.zip`)).toBe("md5");
    expect(matching(d, "0".repeat(64))).toBe(false);
    expect(matching(d, " ")).toBeNull();
  });
});
