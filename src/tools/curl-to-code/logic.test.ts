import { describe, expect, it } from "vitest";
import { TARGETS, generate } from "./generate";
import { parseCurl, shellWords } from "./parse";

const ok = (s: string) => {
  const r = parseCurl(s);
  if (!r.ok) throw new Error(r.error);
  return r.request;
};

describe("shellWords", () => {
  it("reads quotes, escapes and continued lines", () => {
    expect(shellWords(`curl 'a b' "c \\"d\\" $" e\\ f \\\n  g'h'"i" ''`)).toEqual(["curl", "a b", 'c "d" $', "e f", "ghi", ""]);
    expect(shellWords(`curl $'it\\'s \\u0041\\n'`)).toEqual(["curl", "it's A\n"]);
    expect(shellWords("curl x | jq .")).toEqual(["curl", "x"]);
    expect(() => shellWords("curl 'x")).toThrow(/quote/);
  });
});

describe("parseCurl", () => {
  it("reads a request copied from a browser", () => {
    const r = ok(`curl 'https://x.dev/a?b=1' -X PUT -H 'Accept: */*' -H 'content-type: application/json' --data-raw '{"a":1}' --compressed`);
    expect(r).toMatchObject({ method: "PUT", url: "https://x.dev/a?b=1", body: '{"a":1}', insecure: false });
    expect(r.headers).toEqual([["Accept", "*/*"], ["content-type", "application/json"]]);
  });
  it("knows curl's defaults", () => {
    expect(ok("curl x.dev").url).toBe("http://x.dev");
    expect(ok("curl x.dev").method).toBe("GET");
    expect(ok("curl -I x.dev").method).toBe("HEAD");
    expect(ok("curl x.dev -d a=1 -d b=2")).toMatchObject({ method: "POST", body: "a=1&b=2", headers: [["Content-Type", "application/x-www-form-urlencoded"]] });
    expect(ok("curl -G x.dev/?q=1 --data-urlencode 'n=a b'")).toMatchObject({ method: "GET", url: "http://x.dev/?q=1&n=a%20b" });
    expect(ok(`curl x.dev --json '{}'`).headers).toEqual([["Content-Type", "application/json"], ["Accept", "application/json"]]);
  });
  it("reads joined flags, users and forms", () => {
    expect(ok("curl -sSLk -XPOST -ume:p:w x.dev -o out")).toMatchObject({ method: "POST", insecure: true, auth: { user: "me", password: "p:w" }, ignored: ["-o"] });
    expect(ok(`curl x.dev -F name=Lan -F 'photo=@/tmp/a.png;type=image/png'`).form).toEqual([{ name: "name", value: "Lan", file: false }, { name: "photo", value: "/tmp/a.png", file: true }]);
  });
  it("explains what is missing", () => {
    expect(parseCurl("wget x")).toEqual({ ok: false, error: "This doesn't start with curl." });
    expect(parseCurl("curl -s")).toEqual({ ok: false, error: "There is no URL in this command." });
  });
});

describe("generate", () => {
  const r = ok(`curl https://x.dev/a -u me:pw -H 'Content-Type: application/json' -d '{"price":"$5","ok":true,"none":null}'`);
  it("writes every language", () => {
    for (const t of TARGETS) expect(generate(r, t.value), t.value).toContain("https://x.dev/a");
  });
  it("escapes for each language", () => {
    expect(generate(r, "kotlin")).toContain('\\"price\\":\\"\\$5\\"');
    expect(generate(r, "python")).toContain('"ok": True');
    expect(generate(r, "python")).toContain('"none": None');
    expect(generate(r, "fetch")).toContain("JSON.stringify({");
  });
  it("keeps numbers JavaScript can't hold as text", () => {
    const big = ok(`curl x.dev -H 'Content-Type: application/json' -d '{"id":12345678901234567890}'`);
    expect(generate(big, "fetch")).toContain('"{\\"id\\":12345678901234567890}"');
  });
  it("sends forms without a fixed content type", () => {
    const f = ok(`curl x.dev -H 'Content-Type: multipart/form-data' -F a=1 -F f=@b.txt`);
    for (const t of TARGETS) expect(generate(f, t.value), t.value).not.toMatch(/"Content-Type", ?"multipart\/form-data"|"Content-Type": "multipart/);
  });
  it("never lets a file name leave its comment", () => {
    const f = ok("curl x.dev -F 'f=@a.txt\nalert(1)\u2028alert(2)'");
    const line = generate(f, "fetch").split(/[\n\u2028\u2029]/).filter((l) => l.includes("alert"));
    expect(line).toHaveLength(1);
    expect(line[0].trim()).toMatch(/^form\.append\(/);
  });
});
