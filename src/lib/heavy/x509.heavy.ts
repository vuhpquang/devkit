import "reflect-metadata";
import {
  AuthorityKeyIdentifierExtension, BasicConstraintsExtension, ExtendedKeyUsageExtension, KeyUsageFlags, KeyUsagesExtension, PemConverter, Pkcs10CertificateRequest,
  SubjectAlternativeNameExtension, SubjectKeyIdentifierExtension, X509Certificate, type Extension, type PublicKey,
} from "@peculiar/x509";

export interface CertInfo {
  kind: "certificate" | "request";
  subject: string;
  issuer: string;
  serial: string;
  from: number;
  to: number;
  names: string[];
  key: string;
  signature: string;
  usages: string[];
  ca: boolean | null;
  selfSigned: boolean;
  sha256: string;
  sha1: string;
  ski: string;
  aki: string;
}

const EKU: Record<string, string> = {
  "1.3.6.1.5.5.7.3.1": "Server (TLS)", "1.3.6.1.5.5.7.3.2": "Client (TLS)", "1.3.6.1.5.5.7.3.3": "Code signing", "1.3.6.1.5.5.7.3.4": "Email", "1.3.6.1.5.5.7.3.8": "Time stamping", "1.3.6.1.5.5.7.3.9": "OCSP signing",
};
const USAGES: [KeyUsageFlags, string][] = [
  [KeyUsageFlags.digitalSignature, "Digital signature"], [KeyUsageFlags.nonRepudiation, "Non-repudiation"], [KeyUsageFlags.keyEncipherment, "Key encipherment"], [KeyUsageFlags.dataEncipherment, "Data encipherment"],
  [KeyUsageFlags.keyAgreement, "Key agreement"], [KeyUsageFlags.keyCertSign, "Signs certificates"], [KeyUsageFlags.cRLSign, "Signs revocation lists"],
];
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0").toUpperCase()).join(":");
const colons = (s: string) => (s.length % 2 ? `0${s}` : s).toUpperCase().match(/../g)?.join(":") ?? s;

function keyName(k: PublicKey): string {
  const a = k.algorithm as { name: string; modulusLength?: number; namedCurve?: string };
  return a.modulusLength ? `RSA ${a.modulusLength} bit` : a.namedCurve ? `${a.name === "ECDSA" ? "EC" : a.name} ${a.namedCurve}` : a.name;
}
function signatureName(a: { name: string; hash?: { name: string } | string }): string {
  const h = typeof a.hash === "string" ? a.hash : a.hash?.name;
  return `${a.name.replace("RSASSA-PKCS1-v1_5", "RSA")}${h ? ` with ${h}` : ""}`;
}

async function describe(x: X509Certificate | Pkcs10CertificateRequest): Promise<CertInfo> {
  const cert = x instanceof X509Certificate ? x : null;
  const ext = <T extends Extension>(C: new (...a: never[]) => T): T | undefined => x.extensions.find((e): e is T => e instanceof C);
  const flags = ext(KeyUsagesExtension)?.usages ?? 0;
  return {
    kind: cert ? "certificate" : "request",
    subject: x.subject,
    issuer: cert?.issuer ?? "",
    serial: cert ? colons(cert.serialNumber) : "",
    from: cert?.notBefore.getTime() ?? 0,
    to: cert?.notAfter.getTime() ?? 0,
    names: ext(SubjectAlternativeNameExtension)?.names.items.map((n) => n.value) ?? [],
    key: keyName(x.publicKey),
    signature: signatureName(x.signatureAlgorithm as { name: string }),
    usages: [...USAGES.filter(([f]) => flags & f).map(([, n]) => n), ...(ext(ExtendedKeyUsageExtension)?.usages.map((u) => EKU[String(u)] ?? String(u)) ?? [])],
    ca: ext(BasicConstraintsExtension)?.ca ?? null,
    selfSigned: !!cert && cert.subject === cert.issuer,
    sha256: hex(await crypto.subtle.digest("SHA-256", new Uint8Array(x.rawData))),
    sha1: hex(await crypto.subtle.digest("SHA-1", new Uint8Array(x.rawData))),
    ski: colons(ext(SubjectKeyIdentifierExtension)?.keyId ?? ""),
    aki: colons(ext(AuthorityKeyIdentifierExtension)?.keyId ?? ""),
  };
}

/** Certificates and signing requests in PEM text, bare Base64 or DER bytes. Private keys are skipped. */
export async function readCertificates(input: string | Uint8Array): Promise<CertInfo[]> {
  const raws: { request: boolean; raw: ArrayBuffer }[] = [];
  if (typeof input === "string") {
    if (input.includes("-----BEGIN")) {
      const blocks = PemConverter.decodeWithHeaders(input);
      for (const p of blocks) if (/CERTIFICATE/.test(p.type)) raws.push({ request: /REQUEST/.test(p.type), raw: p.rawData });
      if (!raws.length) throw new Error(blocks.some((b) => /KEY/.test(b.type)) ? "This is a key, not a certificate." : "There is no certificate in this text.");
    } else {
      let bin: string;
      try {
        bin = atob(input.replace(/\s/g, ""));
      } catch {
        throw new Error("Paste a certificate that starts with -----BEGIN CERTIFICATE-----.");
      }
      raws.push({ request: false, raw: Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer });
    }
  } else raws.push({ request: false, raw: new Uint8Array(input).buffer });
  try {
    return await Promise.all(raws.map((r) => describe(r.request ? new Pkcs10CertificateRequest(r.raw) : new X509Certificate(r.raw))));
  } catch {
    throw new Error("This certificate is damaged or incomplete.");
  }
}
