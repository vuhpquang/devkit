const DAY = 86_400_000;

/** How long a certificate still lasts. */
export function validity(from: number, to: number, now: number): { tone: "success" | "accent" | "danger"; text: string } {
  const days = Math.floor((to - now) / DAY);
  if (now < from) return { tone: "accent", text: `Starts in ${Math.ceil((from - now) / DAY)} days` };
  if (now > to) return { tone: "danger", text: `Expired ${Math.max(1, Math.floor((now - to) / DAY))} days ago` };
  return { tone: days < 30 ? "accent" : "success", text: days < 1 ? "Expires today" : `${days.toLocaleString("en-US")} days left` };
}

/** The CN of a distinguished name, or all of it. */
export const commonName = (dn: string): string => /(?:^|,\s*)CN=((?:\\.|[^,\\])+)/.exec(dn)?.[1].replace(/\\(.)/g, "$1") ?? dn;

/** A made-up, self-signed certificate for example.test; its key was thrown away. */
export const SAMPLE = `-----BEGIN CERTIFICATE-----
MIIDWzCCAkOgAwIBAgIUGIxI77yWKUStFxCCPxg/sK9TdaIwDQYJKoZIhvcNAQEL
BQAwNjEVMBMGA1UEAwwMZXhhbXBsZS50ZXN0MRAwDgYDVQQKDAdFeGFtcGxlMQsw
CQYDVQQGEwJWTjAeFw0yNjEyMjYwNjQzMjlaFw0zNjEyMjMwNjQzMjlaMDYxFTAT
BgNVBAMMDGV4YW1wbGUudGVzdDEQMA4GA1UECgwHRXhhbXBsZTELMAkGA1UEBhMC
Vk4wggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQCsKPC0x+YcbOyoKpvl
kKT353CYc1NE6dnHC5kveHMPNphif+JzKQ1uTMENl/hJQLu2YEGC4ulhyGbIxdOE
DrjodrU9zmvJWTX2OXasmMIQzu4UxBBe8yQKL3x5HyqVXEe0va8b2Ho5sPdbDoFW
KjMTA8C40nKe4EYbeP1raYchcIFHZ9PGg5x3Vok1ID5D4ty8xTCPIxovqqsj1tTw
4OAmxDWnyX+QV4oFSfJiUe8R65WgbxqK+SXdupKRsHGoVjSU1SzKcypmYntpAaEH
J0gzlx0z0Ej7UKIngiC6J72ck8xwfrRQ9JvEOnaxCMPgvQAJPFIMdcaWiHotCkJl
CX+VAgMBAAGjYTBfMB0GA1UdDgQWBBQI9vU3MfSYqVwFq2O9G1hLWXMU2jAPBgNV
HRMBAf8EBTADAQH/MC0GA1UdEQQmMCSCDGV4YW1wbGUudGVzdIIOKi5leGFtcGxl
LnRlc3SHBH8AAAEwDQYJKoZIhvcNAQELBQADggEBAJjMJmaJQ0FMLx697oF4J9fg
J1Znh//ml8C8Su5zkFGQmBuTkpURuoAphvFWCwFa7q1kgMhSQW6G89IxS7CmvEdQ
pYqnsENGRCMdkfICF8TXfJ/lLjbZUyCsrXFOyR4u/TcjxE3J20MZPgeDiOsXSX+r
zIer01Atw2RmW8UTmSH8k6Lwnxkutuk4wkW8Rb1MQHldAdvhIx6JxjTMg6CZc//E
prmBJP8tV5kBOOG1oHFVvX/MzzUW/TG91gE9aedicitWxyfsFSjxI/eYby8nLhNq
wiOOz0/O4HmwSTSwVdratDejHG6yw7opghvGKJ4rLwkvKsmbe6N0pTbLtIGc0q8=
-----END CERTIFICATE-----
`;
