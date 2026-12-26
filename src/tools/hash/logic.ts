import CryptoJS from "crypto-js/core";
import MD5 from "crypto-js/md5";
import SHA1 from "crypto-js/sha1";
import SHA256 from "crypto-js/sha256";
import SHA512 from "crypto-js/sha512";
import HmacMD5 from "crypto-js/hmac-md5";
import HmacSHA1 from "crypto-js/hmac-sha1";
import HmacSHA256 from "crypto-js/hmac-sha256";
import HmacSHA512 from "crypto-js/hmac-sha512";
import "crypto-js/lib-typedarrays";

export interface Digests {
  md5: string;
  sha1: string;
  sha256: string;
  sha512: string;
}

export function hashAll(input: string): Digests {
  return {
    md5: MD5(input).toString(),
    sha1: SHA1(input).toString(),
    sha256: SHA256(input).toString(),
    sha512: SHA512(input).toString(),
  };
}

export function hmacAll(input: string, key: string): Digests {
  return {
    md5: HmacMD5(input, key).toString(),
    sha1: HmacSHA1(input, key).toString(),
    sha256: HmacSHA256(input, key).toString(),
    sha512: HmacSHA512(input, key).toString(),
  };
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const CHUNK = 1 << 20;

/** A file's digests. WebCrypto has no MD5, so that one runs in pieces that let the window breathe. */
export async function hashBytes(bytes: Uint8Array, cancelled: () => boolean = () => false): Promise<Digests | null> {
  const data = bytes as Uint8Array<ArrayBuffer>;
  const [sha1, sha256, sha512] = (await Promise.all(["SHA-1", "SHA-256", "SHA-512"].map((a) => crypto.subtle.digest(a, data)))).map(hex);
  const md5 = CryptoJS.algo.MD5.create();
  for (let i = 0; i < bytes.length; i += CHUNK) {
    md5.update(CryptoJS.lib.WordArray.create(new Uint8Array(bytes.subarray(i, i + CHUNK)) as unknown as number[]));
    await new Promise((r) => setTimeout(r));
    if (cancelled()) return null;
  }
  return { md5: md5.finalize().toString(), sha1, sha256, sha512 };
}

export const NAMES: Record<keyof Digests, string> = { md5: "MD5", sha1: "SHA-1", sha256: "SHA-256", sha512: "SHA-512" };

/** Which digest an expected checksum equals: null when there is nothing to compare, false when none does. */
export function matching(d: Digests, expected: string): keyof Digests | false | null {
  // "sha256:abc…", "abc…  file.zip"
  const e = /[0-9a-f]{32,}/i.exec(expected)?.[0].toLowerCase();
  if (!e) return expected.trim() ? false : null;
  return (Object.keys(d) as (keyof Digests)[]).find((k) => d[k] === e) ?? false;
}
