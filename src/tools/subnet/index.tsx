import { useMemo } from "react";
import { Network } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, EmptyState, KeyValueList, Notice, Panel, Select, Split, TextInput, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { cidr, contains, formatIp, hosts, netmask, parseSubnet, scope, split, wildcard } from "./logic";

const LIMIT = 256;

function SubnetTool() {
  const handoff = useHandoffText();
  const [input, setInput] = useSaved("input", "192.168.1.0/24", { prefer: handoff?.text });
  const [check, setCheck] = useSaved("check", "");
  const [step, setStep] = useSaved("split", 2);
  const r = useMemo(() => {
    try {
      return input.trim() ? { subnet: parseSubnet(input) } : null;
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [input]);
  const s = r?.subnet;
  const inside = useMemo(() => {
    if (!s || !check.trim()) return null;
    try {
      return contains(s, parseSubnet(check)) ? "yes" : "no";
    } catch (e) {
      return (e as Error).message;
    }
  }, [s, check]);
  const h = s && hosts(s);
  const ip = (n: bigint) => formatIp(n, s!.version);
  const target = s ? Math.min(s.bits, s.prefix + step) : 0;
  const parts = s && split(s, target, LIMIT);

  return (
    <ToolPage>
      <ToolBar>
        <TextInput aria-label="Address and prefix" mono icon={Network} value={input} onChange={(e) => setInput(e.target.value)} placeholder="10.0.0.0/16, 10.0.0.1 255.255.0.0 or 2001:db8::/48" className="flex-1 min-w-52" autoFocus />
        <TextInput aria-label="Is this address inside?" mono value={check} onChange={(e) => setCheck(e.target.value)} placeholder="Is this address inside?" className="w-56" />
        {inside && (inside === "yes" ? <Badge tone="success">Inside</Badge> : inside === "no" ? <Badge tone="danger">Outside</Badge> : <span className="text-sm text-danger">{inside}</span>)}
      </ToolBar>
      {r?.error && <Notice>{r.error}</Notice>}
      {s && h && parts ? (
        <Split>
          <Panel title="Subnet" icon={Network} meta={scope(s)} bodyClassName="overflow-auto">
            <KeyValueList
              copy
              mono
              rows={[
                { label: "Network", value: cidr(s) },
                { label: "First host", value: ip(h.first) },
                { label: "Last host", value: ip(h.last) },
                { label: s.version === 4 ? "Usable hosts" : "Addresses", value: h.count.toLocaleString("en-US"), copyText: h.count.toString() },
                ...(s.version === 4
                  ? [
                      ...(s.prefix < 31 ? [{ label: "Broadcast", value: ip(s.last) }] : []),
                      { label: "Netmask", value: netmask(s.prefix) },
                      { label: "Wildcard", value: wildcard(s.prefix) },
                      { label: "As a number", value: s.address.toString() },
                      { label: "Binary", value: s.address.toString(2).padStart(32, "0").replace(/(.{8})(?=.)/g, "$1.") },
                    ]
                  : [{ label: "Last address", value: ip(s.last) }]),
              ]}
            />
          </Panel>
          <Panel
            title="Split into"
            meta={`${parts.total.toLocaleString("en-US")} ${parts.total === 1n ? "subnet" : "subnets"}${parts.total > BigInt(LIMIT) ? `, first ${LIMIT} shown` : ""}`}
            bodyClassName="overflow-auto"
            actions={
              <Select aria-label="Size of the parts" value={target} onChange={(e) => setStep(Number(e.target.value) - s.prefix)} className="w-24">
                {Array.from({ length: s.bits - s.prefix + 1 }, (_, i) => s.prefix + i).map((p) => (
                  <option key={p} value={p}>
                    /{p}
                  </option>
                ))}
              </Select>
            }
          >
            <ul className="divide-y divide-line font-mono text-[12.5px] selectable">
              {parts.list.map((p) => (
                <li key={p.network.toString()} className="flex flex-wrap gap-x-4 px-3 py-1.5">
                  <span className="min-w-40">{cidr(p)}</span>
                  <span className="text-fg-muted">
                    {ip(hosts(p).first)} – {ip(hosts(p).last)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </Split>
      ) : (
        !r && <EmptyState icon={Network} title="Enter an address with its prefix" />
      )}
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "subnet",
  name: "Subnet Calculator",
  category: "Network",
  description: "Ranges, masks and splits of IPv4 and IPv6 subnets",
  icon: Network,
  keywords: ["subnet", "cidr", "ip", "netmask", "ipv4", "ipv6", "network", "wildcard", "vlsm"],
  component: SubnetTool,
};
