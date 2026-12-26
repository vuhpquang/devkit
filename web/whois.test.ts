import { describe, expect, it } from "vitest";
import { cleanDomain, isFile, parseRefer } from "./whois";

describe("WHOIS endpoint", () => {
  it("accepts domains, TLDs and IDNs", () => {
    expect(cleanDomain(" Example.COM. ")).toBe("example.com");
    expect(cleanDomain("vn")).toBe("vn");
    expect(cleanDomain("a-b.co.uk")).toBe("a-b.co.uk");
    expect(cleanDomain("bücher.de")).toBe("xn--bcher-kva.de");
  });

  it("rejects anything that could change the query", () => {
    for (const bad of ["", "a b.com", "example.com\r\nquit", "http://x.com", "x.com/a", "u@x.com", "-x.com", "127.0.0.1", "[::1]", "x.com:43", `${"a".repeat(64)}.com`])
      expect(cleanDomain(bad), bad).toBeNull();
  });

  it("follows IANA's referral only to a real host name", () => {
    expect(parseRefer("% IANA\n\nrefer:        whois.verisign-grs.com\n\ndomain: COM")).toBe("whois.verisign-grs.com");
    expect(parseRefer("domain: X\nstatus: ACTIVE")).toBeNull();
    expect(parseRefer("refer: 10.0.0.1")).toBeNull();
    expect(parseRefer("refer: localhost")).toBeNull();
  });
});

it("tells files from pages", () => {
  expect(["/assets/a", "/assets/index-1.js", "/sw.js"].every(isFile)).toBe(true);
  expect(["/", "/json-format", "/json-editor"].some(isFile)).toBe(false);
});
