/** Signing and checking JSON Web Tokens with WebCrypto: the secret or key never leaves this device. */

export const ALGORITHMS = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512"] as const;
export type Alg = (typeof ALGORITHMS)[number];
export const isAlg = (v: unknown): v is Alg => ALGORITHMS.includes(v as Alg);
export const usesSecret = (a: Alg) => a.startsWith("HS");

const enc = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;

export function toBase64Url(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromBase64(text: string): Bytes {
  const bin = atob(text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, ""));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const hash = (a: Alg) => `SHA-${a.slice(2)}`;
const CURVE: Record<string, string> = { ES256: "P-256", ES384: "P-384", ES512: "P-521" };

function params(a: Alg): { key: RsaHashedImportParams | EcKeyImportParams | HmacImportParams; sign: AlgorithmIdentifier | RsaPssParams | EcdsaParams } {
  if (a.startsWith("HS")) return { key: { name: "HMAC", hash: hash(a) }, sign: "HMAC" };
  if (a.startsWith("RS")) return { key: { name: "RSASSA-PKCS1-v1_5", hash: hash(a) }, sign: "RSASSA-PKCS1-v1_5" };
  if (a.startsWith("PS")) return { key: { name: "RSA-PSS", hash: hash(a) }, sign: { name: "RSA-PSS", saltLength: Number(a.slice(2)) / 8 } };
  return { key: { name: "ECDSA", namedCurve: CURVE[a] }, sign: { name: "ECDSA", hash: hash(a) } };
}

/** The text between a PEM's BEGIN and END lines, and what it says it is. */
export function parsePem(pem: string): { label: string; der: Bytes } | null {
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]+?)-----END \1-----/.exec(pem);
  if (!m) return null;
  try {
    return { label: m[1], der: fromBase64(m[2]) };
  } catch {
    return null;
  }
}

async function importKey(a: Alg, text: string, secretIsBase64: boolean, use: "sign" | "verify"): Promise<CryptoKey> {
  const { key } = params(a);
  if (usesSecret(a)) {
    // The classic forgery: a token signed with the text of the server's *public* key as an HMAC secret.
    if (text.includes("-----BEGIN ") || isKeyJwk(text)) throw new Error(`This is a key, not a secret, but the token uses ${a}. Someone who only has a public key can make such a token, so don't trust it.`);
    let raw: Bytes;
    try {
      raw = secretIsBase64 ? fromBase64(text) : enc.encode(text);
    } catch {
      throw new Error("The secret isn't valid Base64.");
    }
    if (!raw.length) throw new Error("Enter the secret.");
    return crypto.subtle.importKey("raw", raw, key, false, [use]);
  }
  const wanted = use === "sign" ? "private" : "public";
  const trimmed = text.trim();
  if (!trimmed) throw new Error(`Paste the ${wanted} key (PEM or JWK).`);
  try {
    if (trimmed.startsWith("{")) {
      const jwk = JSON.parse(trimmed) as JsonWebKey;
      // A private JWK holds the public key too, so it can also check a signature.
      const own: JsonWebKey = use === "verify" ? { kty: jwk.kty, n: jwk.n, e: jwk.e, crv: jwk.crv, x: jwk.x, y: jwk.y } : { ...jwk, key_ops: undefined, use: undefined, alg: undefined };
      return await crypto.subtle.importKey("jwk", own, key, false, [use]);
    }
    const pem = parsePem(trimmed);
    if (!pem) throw new Error("PEM");
    if (/^(RSA|EC) PRIVATE KEY$/.test(pem.label)) throw new Error("PKCS1");
    if (pem.label.includes("PRIVATE") !== (use === "sign")) throw new Error("KIND");
    return await crypto.subtle.importKey(use === "sign" ? "pkcs8" : "spki", pem.der, key, false, [use]);
  } catch (e) {
    const m = (e as Error).message;
    if (m === "PKCS1") throw new Error("This key is in the old PKCS#1 / SEC1 format. Convert it: openssl pkcs8 -topk8 -nocrypt -in key.pem");
    if (m === "KIND") throw new Error(`This needs the ${wanted} key.`);
    throw new Error(`This isn't a ${wanted} key for ${a} (PEM or JWK).`);
  }
}

function isKeyJwk(text: string): boolean {
  try {
    const kty = (JSON.parse(text) as { kty?: unknown } | null)?.kty;
    return kty === "RSA" || kty === "EC" || kty === "OKP";
  } catch {
    return false;
  }
}

function parseObject(text: string, what: string): Record<string, unknown> {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    throw new Error(`${what}: ${(e as Error).message}`);
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${what} must be a JSON object.`);
  return v as Record<string, unknown>;
}

export async function signJwt(alg: Alg, payload: string, key: string, secretIsBase64: boolean, header = "{}"): Promise<string> {
  parseObject(payload, "Payload");
  const head = { alg, typ: "JWT", ...parseObject(header.trim() || "{}", "Header") };
  head.alg = alg;
  // The payload is signed as written apart from white space, so long numbers keep every digit.
  const body = JSON.stringify(JSON.parse(payload)) === compact(payload) ? JSON.stringify(JSON.parse(payload)) : compact(payload);
  const input = `${toBase64Url(enc.encode(JSON.stringify(head)))}.${toBase64Url(enc.encode(body))}`;
  const k = await importKey(alg, key, secretIsBase64, "sign");
  return `${input}.${toBase64Url(new Uint8Array(await crypto.subtle.sign(params(alg).sign, k, enc.encode(input))))}`;
}

/** Removes white space outside strings. */
const compact = (json: string) => json.replace(/("(?:[^"\\]|\\.)*")|\s+/g, "$1");

export interface Checked {
  valid: boolean;
  alg: Alg;
}

export async function verifyJwt(token: string, key: string, secretIsBase64: boolean): Promise<Checked> {
  const parts = token.trim().replace(/^Bearer\s+/i, "").split(".");
  if (parts.length !== 3) throw new Error("A signed token has three parts separated by dots.");
  let alg: unknown;
  try {
    alg = (JSON.parse(new TextDecoder().decode(fromBase64(parts[0]))) as { alg?: unknown }).alg;
  } catch {
    throw new Error("The header of this token can't be read.");
  }
  if (alg === "none") throw new Error("This token says alg none: it isn't signed, so anyone could have written it.");
  if (!isAlg(alg)) throw new Error(`DevKit can't check ${String(alg)} signatures.`);
  const k = await importKey(alg, key, secretIsBase64, "verify");
  let signature: Bytes;
  try {
    signature = fromBase64(parts[2]);
  } catch {
    return { valid: false, alg };
  }
  return { valid: await crypto.subtle.verify(params(alg).sign, k, signature, enc.encode(`${parts[0]}.${parts[1]}`)), alg };
}

const pem = (label: string, der: ArrayBuffer) => {
  let s = "";
  for (const x of new Uint8Array(der)) s += String.fromCharCode(x);
  return `-----BEGIN ${label}-----\n${btoa(s).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;
};

/** A new secret, or a new key pair, for trying things out. */
export async function newKey(alg: Alg): Promise<{ sign: string; verify: string }> {
  if (usesSecret(alg)) {
    const s = toBase64Url(crypto.getRandomValues(new Uint8Array(Number(alg.slice(2)) / 8)));
    return { sign: s, verify: s };
  }
  const { key } = params(alg);
  const gen = "namedCurve" in key ? key : { ...key, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
  const pair = (await crypto.subtle.generateKey(gen as RsaHashedKeyGenParams, true, ["sign", "verify"])) as CryptoKeyPair;
  return { sign: pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", pair.privateKey)), verify: pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", pair.publicKey)) };
}
