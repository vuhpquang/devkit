import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { ALGORITHMS, fromBase64, newKey, signJwt, verifyJwt } from "./logic";

beforeAll(() => {
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
});

describe("JWT signatures", () => {
  it("matches jwt.io's well-known HS256 example", async () => {
    const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
    expect(await signJwt("HS256", '{"sub":"1234567890","name":"John Doe","iat":1516239022}', "your-256-bit-secret", false)).toBe(token);
    expect(await verifyJwt(token, "your-256-bit-secret", false)).toEqual({ valid: true, alg: "HS256" });
    expect((await verifyJwt(token, "other", false)).valid).toBe(false);
  });
  it.each(ALGORITHMS)("%s signs and checks with a new key", async (alg) => {
    const k = await newKey(alg);
    const token = await signJwt(alg, '{ "id": 12345678901234567890, "city": "Đà Nẵng" }', k.sign, false, '{"kid":"1"}');
    expect(await verifyJwt(token, k.verify, false)).toEqual({ valid: true, alg });
    const [h, p, s] = token.split(".");
    expect(new TextDecoder().decode(fromBase64(p))).toBe('{"id":12345678901234567890,"city":"Đà Nẵng"}');
    expect(JSON.parse(atob(h))).toMatchObject({ alg, kid: "1" });
    expect((await verifyJwt(`${h}.${p}x.${s}`, k.verify, false)).valid).toBe(false);
  });
  it("refuses a public key as an HMAC secret", async () => {
    const { verify } = await newKey("RS256");
    const token = await signJwt("HS256", "{}", "x", false);
    for (const key of [verify, `  ${verify}`, '{"kty":"RSA","n":"AQ","e":"AQAB"}']) {
      await expect(verifyJwt(token, key, false)).rejects.toThrow("don't trust it");
    }
  });
  it("explains wrong keys and unsigned tokens", async () => {
    const k = await newKey("ES256");
    await expect(signJwt("ES256", "{}", k.verify, false)).rejects.toThrow("private key");
    await expect(signJwt("RS256", "{}", k.sign, false)).rejects.toThrow("RS256");
    await expect(signJwt("RS256", "{}", "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----", false)).rejects.toThrow("openssl");
    await expect(verifyJwt(`${btoa('{"alg":"none"}')}.e30.`, "x", false)).rejects.toThrow("isn't signed");
    await expect(signJwt("HS256", "[1]", "x", false)).rejects.toThrow("JSON object");
  });
});
