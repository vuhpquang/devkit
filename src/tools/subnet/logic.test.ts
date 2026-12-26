import { describe, expect, it } from "vitest";
import { cidr, contains, formatIp, hosts, netmask, parseSubnet, scope, split, wildcard } from "./logic";

const range = (s: string) => {
  const n = parseSubnet(s);
  const h = hosts(n);
  return [cidr(n), formatIp(h.first, n.version), formatIp(h.last, n.version), h.count];
};

describe("subnets", () => {
  it("works out IPv4 ranges", () => {
    expect(range("192.168.1.77/26")).toEqual(["192.168.1.64/26", "192.168.1.65", "192.168.1.126", 62n]);
    expect(range("10.0.0.1/31")).toEqual(["10.0.0.0/31", "10.0.0.0", "10.0.0.1", 2n]);
    expect(range("8.8.8.8")).toEqual(["8.8.8.8/32", "8.8.8.8", "8.8.8.8", 1n]);
    expect(range("1.2.3.4/0")[3]).toBe(2n ** 32n - 2n);
    expect([netmask(20), wildcard(20), netmask(0)]).toEqual(["255.255.240.0", "0.0.15.255", "0.0.0.0"]);
  });
  it("reads netmasks and wildcards", () => {
    expect(parseSubnet("10.1.2.3 255.255.255.0").prefix).toBe(24);
    expect(parseSubnet("10.1.2.3/0.0.0.255").prefix).toBe(24);
    expect(parseSubnet("10.1.2.3 0.0.0.0").prefix).toBe(0);
    expect(() => parseSubnet("10.1.2.3 255.0.255.0")).toThrow("netmask");
  });
  it("works out IPv6", () => {
    expect(range("2001:db8:0:0:1::1/64")).toEqual(["2001:db8::/64", "2001:db8::", "2001:db8::ffff:ffff:ffff:ffff", 2n ** 64n]);
    expect(formatIp(parseSubnet("::ffff:1.2.3.4").address, 6)).toBe("::ffff:102:304");
    expect(formatIp(parseSubnet("1:0:0:2:0:0:0:3").address, 6)).toBe("1:0:0:2::3");
    for (const bad of ["1::2::3", "1:2", "g::", "300.1.1.1", "10.0.0.1/33", ""]) expect(() => parseSubnet(bad), bad).toThrow();
  });
  it("names ranges, splits and checks", () => {
    expect(["172.20.1.1", "172.32.0.1", "fe80::1", "::1"].map((s) => scope(parseSubnet(s)))).toEqual(["Private", "Public", "Link-local", "Loopback"]);
    const s = split(parseSubnet("10.0.0.0/22"), 24);
    expect([s.total, s.list.map(cidr)]).toEqual([4n, ["10.0.0.0/24", "10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]]);
    expect(split(parseSubnet("::/0"), 64).list).toHaveLength(256);
    expect(contains(parseSubnet("10.0.0.0/8"), parseSubnet("10.9.0.0/16"))).toBe(true);
    expect(contains(parseSubnet("10.0.0.0/8"), parseSubnet("11.0.0.1"))).toBe(false);
  });
});
