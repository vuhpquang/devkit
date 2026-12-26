import { describe, expect, it } from "vitest";
import { envToJson, envToYaml, jsonToEnv, parseEnv, yamlToEnv } from "./logic";

describe(".env", () => {
  it("reads quotes, comments, export and several lines", () => {
    expect(
      parseEnv(`# app\nexport PORT=3000 # the port\nURL=https://x.dev/#top\nEMPTY=\nNAME="Đà Nẵng \\"x\\"\\n2"\nRAW='a\\nb # c'\nKEY="-----BEGIN\nabc\n-----END"\nJSON=\`{"a":"b"}\`\r\nLAST = z`),
    ).toEqual({ PORT: "3000", URL: "https://x.dev/#top", EMPTY: "", NAME: 'Đà Nẵng "x"\n2', RAW: "a\\nb # c", KEY: "-----BEGIN\nabc\n-----END", JSON: '{"a":"b"}', LAST: "z" });
  });
  it("flattens nested values and quotes when needed", () => {
    expect(jsonToEnv('{"db":{"host":"localhost","password":"a b$c"},"ports":[1,2],"note":"it\'s\\nhere","none":null,"api-key":true}', true)).toBe(
      `DB_HOST=localhost\nDB_PASSWORD='a b$c'\nPORTS=1,2\nNOTE="it's\\nhere"\nNONE=\nAPI_KEY=true\n`,
    );
    expect(yamlToEnv("a:\n  b: 1\n", false)).toBe("a_b=1\n");
    expect(() => jsonToEnv("[1]", true)).toThrow("names with values");
  });
  it("round-trips values", () => {
    const v = { A: "x y", B: `it's "q" \\ $z`, C: "l1\nl2\\n", D: "#hash" };
    expect(parseEnv(jsonToEnv(JSON.stringify(v), true))).toEqual(v);
    expect(JSON.parse(envToJson("PORT=1"))).toEqual({ PORT: "1" });
    expect(envToYaml("PORT=1\nA=b")).toBe("PORT: '1'\nA: b\n");
  });
});
