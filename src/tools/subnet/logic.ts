/** Subnet maths for IPv4 and IPv6, on BigInt. */

export interface Subnet {
  version: 4 | 6;
  bits: 32 | 128;
  prefix: number;
  address: bigint;
  network: bigint;
  last: bigint;
}

function parse4(s: string): bigint {
  const p = s.split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new Error(`${s} isn't an IPv4 address.`);
  return p.reduce((n, x) => (n << 8n) | BigInt(x), 0n);
}

function parse6(s: string): bigint {
  const bad = new Error(`${s} isn't an IPv6 address.`);
  let t = s.toLowerCase();
  const v4 = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) {
    const n = parse4(v4[2]);
    t = `${v4[1]}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const halves = t.split("::");
  if (halves.length > 2) throw bad;
  const groups = (h: string) => (h ? h.split(":") : []);
  const a = groups(halves[0]);
  const b = halves.length === 2 ? groups(halves[1]) : [];
  const missing = 8 - a.length - b.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) throw bad;
  const all = [...a, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...b];
  if (all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) throw bad;
  return all.reduce((n, g) => (n << 16n) | BigInt(`0x${g}`), 0n);
}

export const parseIp = (s: string): { version: 4 | 6; value: bigint } => (s.includes(":") ? { version: 6, value: parse6(s) } : { version: 4, value: parse4(s) });

const all1 = (n: number) => (1n << BigInt(n)) - 1n;

/** "10.0.0.5/24", "10.0.0.5 255.255.255.0", "2001:db8::/32"; an address alone is one host. */
export function parseSubnet(input: string): Subnet {
  const [ip, mask] = input.trim().split(/\s*\/\s*|\s+/);
  const { version, value } = parseIp(ip);
  const bits = version === 4 ? 32 : 128;
  let prefix: number = bits;
  if (mask !== undefined) {
    if (/^\d{1,3}$/.test(mask)) prefix = Number(mask);
    else {
      let m = parse4(mask);
      // A wildcard mask (0.0.0.255) is the netmask turned around; 0.0.0.0 and all ones stay netmasks.
      if (m !== 0n && m >> 31n === 0n) m = all1(32) ^ m;
      const inverted = all1(32) ^ m;
      if ((inverted & (inverted + 1n)) !== 0n) throw new Error(`${mask} isn't a netmask.`);
      prefix = 32 - (inverted === 0n ? 0 : inverted.toString(2).length);
    }
    if (prefix > bits) throw new Error(`The prefix goes up to /${bits}.`);
  }
  const host = all1(bits - prefix);
  const network = value & ~host & all1(bits);
  return { version, bits, prefix, address: value, network, last: network | host };
}

export function formatIp(n: bigint, version: 4 | 6): string {
  if (version === 4) return [24n, 16n, 8n, 0n].map((s) => (n >> s) & 255n).join(".");
  const g = Array.from({ length: 8 }, (_, i) => ((n >> BigInt(112 - i * 16)) & 0xffffn).toString(16));
  // The longest run of two or more zero groups becomes "::".
  let best = { at: -1, len: 1 };
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && g[j] === "0") j++;
    if (j - i > best.len) best = { at: i, len: j - i };
    if (j > i) i = j;
  }
  return best.at < 0 ? g.join(":") : `${g.slice(0, best.at).join(":")}::${g.slice(best.at + best.len).join(":")}`;
}

export const cidr = (s: Subnet) => `${formatIp(s.network, s.version)}/${s.prefix}`;
export const netmask = (prefix: number) => formatIp(all1(32) ^ all1(32 - prefix), 4);
export const wildcard = (prefix: number) => formatIp(all1(32 - prefix), 4);

/** Addresses a machine can have: without network and broadcast, except in /31 and /32 (RFC 3021). */
export function hosts(s: Subnet): { first: bigint; last: bigint; count: bigint } {
  const plain = s.version === 6 || s.prefix >= 31;
  const first = plain ? s.network : s.network + 1n;
  const last = plain ? s.last : s.last - 1n;
  return { first, last, count: last - first + 1n };
}

const RANGES: [string, string][] = [
  ["10.0.0.0/8", "Private"], ["172.16.0.0/12", "Private"], ["192.168.0.0/16", "Private"], ["127.0.0.0/8", "Loopback"], ["169.254.0.0/16", "Link-local"], ["100.64.0.0/10", "Carrier-grade NAT"],
  ["192.0.2.0/24", "Documentation"], ["198.51.100.0/24", "Documentation"], ["203.0.113.0/24", "Documentation"], ["198.18.0.0/15", "Benchmarking"], ["224.0.0.0/4", "Multicast"], ["240.0.0.0/4", "Reserved"], ["0.0.0.0/8", "This network"],
  ["::1/128", "Loopback"], ["fe80::/10", "Link-local"], ["fc00::/7", "Private (unique local)"], ["ff00::/8", "Multicast"], ["2001:db8::/32", "Documentation"], ["64:ff9b::/96", "NAT64"], ["::ffff:0:0/96", "IPv4-mapped"],
];
export const contains = (outer: Subnet, inner: Subnet) => outer.version === inner.version && outer.network <= inner.network && inner.last <= outer.last;
export const scope = (s: Subnet): string => RANGES.find(([r]) => contains(parseSubnet(r), s))?.[1] ?? "Public";

/** The first `limit` subnets of size `/prefix` inside `s`. */
export function split(s: Subnet, prefix: number, limit = 256): { total: bigint; list: Subnet[] } {
  if (prefix < s.prefix || prefix > s.bits) return { total: 0n, list: [] };
  const total = 1n << BigInt(prefix - s.prefix);
  const size = 1n << BigInt(s.bits - prefix);
  const n = total < BigInt(limit) ? Number(total) : limit;
  return { total, list: Array.from({ length: n }, (_, i) => ({ ...s, prefix, address: s.network + size * BigInt(i), network: s.network + size * BigInt(i), last: s.network + size * BigInt(i + 1) - 1n })) };
}
