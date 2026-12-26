import { useRef, useState } from "react";
import { BadgeCheck, BadgeX, LockKeyhole } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, CopyButton, Field, Notice, Panel, Select, Spinner, Split, TextInput, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";

const HASH = /^\$2[abxy]\$(\d\d)\$[./A-Za-z0-9]{53}$/;
/** bcrypt reads no further than this. */
const MAX_BYTES = 72;
const COSTS = [4, 6, 8, 10, 11, 12, 13, 14];
const bytes = (s: string) => new TextEncoder().encode(s).length;

function Bcrypt() {
  const [cost, setCost] = useSaved("cost", 10, { valid: (v) => COSTS.includes(v as number) });
  // Passwords are never stored.
  const [password, setPassword] = useState("");
  const [hash, setHash] = useState("");
  const [took, setTook] = useState(0);
  const [candidate, setCandidate] = useState("");
  const [against, setAgainst] = useState("");
  const [match, setMatch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<"hash" | "check" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);

  const start = async (what: "hash" | "check", work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message ?? String(e));
    } finally {
      setBusy(null);
    }
  };
  const make = () =>
    start("hash", async () => {
      const id = ++run.current;
      const { default: bcrypt } = await import("bcryptjs");
      const t = performance.now();
      const h = await bcrypt.hash(password, cost);
      if (id !== run.current) return;
      setHash(h);
      setTook(performance.now() - t);
    });
  const check = () =>
    start("check", async () => {
      const { default: bcrypt } = await import("bcryptjs");
      // $2x$ and $2y$ are $2b$ under other names (PHP, Apache).
      setMatch(await bcrypt.compare(candidate, against.trim().replace(/^\$2[xy]\$/, "$2b$")));
    });
  const valid = HASH.exec(against.trim());

  return (
    <ToolPage>
      {error && <Notice>{error}</Notice>}
      <Split className="min-[720px]:!auto-rows-min">
        <Panel title="Make a hash" icon={LockKeyhole}>
          <form
            className="p-4 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (password && !busy) void make();
            }}
          >
            <Field label="Password" hint={bytes(password) > MAX_BYTES ? `bcrypt only uses the first ${MAX_BYTES} bytes of this.` : undefined}>
              <TextInput mono value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            </Field>
            <Field label="Cost" hint="Each step takes twice as long. 10 to 12 is usual.">
              <Select value={cost} onChange={(e) => setCost(Number(e.target.value))}>
                {COSTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" variant="primary" disabled={!password || !!busy} className="self-start">
              {busy === "hash" ? <Spinner /> : null} Hash
            </Button>
            {hash && (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-mono break-all selectable">{hash}</p>
                  <p className="text-sm text-fg-faint mt-1">{took < 1000 ? `${Math.round(took)} ms` : `${(took / 1000).toFixed(1)} s`} on this computer</p>
                </div>
                <CopyButton text={hash} />
              </div>
            )}
          </form>
        </Panel>
        <Panel title="Check a password" icon={BadgeCheck}>
          <form
            className="p-4 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (candidate && valid && !busy) void check();
            }}
          >
            <Field label="Password">
              <TextInput mono value={candidate} onChange={(e) => (setCandidate(e.target.value), setMatch(null))} />
            </Field>
            <Field label="Hash" hint={against.trim() ? (valid ? `Cost ${Number(valid[1])}` : "A bcrypt hash has 60 characters and starts with $2.") : undefined}>
              <TextInput mono value={against} onChange={(e) => (setAgainst(e.target.value), setMatch(null))} placeholder="$2b$10$…" />
            </Field>
            <Button type="submit" variant="primary" disabled={!candidate || !valid || !!busy} className="self-start">
              {busy === "check" ? <Spinner /> : null} Check
            </Button>
            {match !== null && (
              <p role="status" className={match ? "flex items-center gap-2 text-success" : "flex items-center gap-2 text-danger"}>
                {match ? <BadgeCheck size={16} aria-hidden /> : <BadgeX size={16} aria-hidden />}
                {match ? "The password matches" : "The password doesn't match"}
              </p>
            )}
          </form>
        </Panel>
      </Split>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "bcrypt",
  name: "Bcrypt",
  category: "Generators",
  description: "Hash passwords with bcrypt, or check one against a hash",
  icon: LockKeyhole,
  keywords: ["bcrypt", "password", "hash", "verify", "salt", "cost", "rounds"],
  component: Bcrypt,
};
