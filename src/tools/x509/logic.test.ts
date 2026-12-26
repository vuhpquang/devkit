import { describe, expect, it } from "vitest";
import { readCertificates } from "../../lib/heavy/x509.heavy";
import { SAMPLE, commonName, validity } from "./logic";

describe("certificates", () => {
  it("reads what openssl reads", async () => {
    const [c] = await readCertificates(SAMPLE);
    expect(c).toMatchObject({
      kind: "certificate",
      serial: "18:8C:48:EF:BC:96:29:44:AD:17:10:82:3F:18:3F:B0:AF:53:75:A2",
      sha256: "C4:2E:6F:61:77:4C:11:D2:F5:8A:43:EF:26:BE:32:4D:D5:45:2F:2E:2D:8F:F9:92:50:B3:C7:16:AB:BE:88:E4",
      names: ["example.test", "*.example.test", "127.0.0.1"],
      key: "RSA 2048 bit",
      signature: "RSA with SHA-256",
      ca: true,
      selfSigned: true,
      from: Date.UTC(2026, 11, 26, 6, 43, 29),
    });
    expect(commonName(c.subject)).toBe("example.test");
    expect(await readCertificates(SAMPLE + SAMPLE)).toHaveLength(2);
    expect(await readCertificates(SAMPLE.replace(/-----.*?-----/g, ""))).toHaveLength(1);
  });
  it("explains what isn't one", async () => {
    await expect(readCertificates("-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----")).rejects.toThrow("a key");
    await expect(readCertificates("hello!")).rejects.toThrow("BEGIN CERTIFICATE");
    await expect(readCertificates("AAAA")).rejects.toThrow("damaged");
  });
  it("tells how long it lasts", () => {
    const d = 86_400_000;
    expect(validity(0, 100 * d, 50 * d)).toEqual({ tone: "success", text: "50 days left" });
    expect(validity(0, 100 * d, 90 * d).tone).toBe("accent");
    expect(validity(0, 100 * d, 103 * d).text).toBe("Expired 3 days ago");
  });
});
