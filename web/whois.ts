/** Pure parts of the WHOIS endpoint. */

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** A lowercase ASCII domain (or TLD), IDNs as punycode; null for anything else, so nothing extra reaches the socket. */
export function cleanDomain(input: string): string | null {
  const t = input.trim().replace(/\.$/, "");
  if (!t || /[\s/:@?#\\%\[\]]/.test(t)) return null;
  try {
    const host = new URL(`http://${t}`).hostname;
    return HOST.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** The registry's WHOIS server IANA points to; a real host name, never an IP or a local name. */
export function parseRefer(response: string): string | null {
  const host = /^refer:[ \t]*(\S+)/im.exec(response)?.[1].toLowerCase();
  return host && host.includes(".") && HOST.test(host) ? host : null;
}
