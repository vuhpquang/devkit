import { useDeferredValue, useMemo } from "react";
import { Eraser, ScanSearch } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, EditorPane, EmptyState, Panel, Split, Toggle, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { clean, inspect, type Kind } from "./logic";

const MAX = 2000;
const LABEL: Record<Kind, string> = { hidden: "Hidden", direction: "Direction", space: "Odd space", lookalike: "Look-alike", control: "Control", normal: "" };
const SAMPLE = "Copied\u00a0from a web page\u200b, this pаssword has a Cyrillic letter.\n";

function UnicodeInspector() {
  const handoff = useHandoffText();
  const [input, setInput] = useSaved("input", "", { prefer: handoff?.text });
  const [all, setAll] = useSaved("all", false);
  const text = useDeferredValue(input);
  const chars = useMemo(() => inspect(text), [text]);
  const odd = useMemo(() => chars.filter((c) => c.kind !== "normal"), [chars]);
  const shown = all ? chars : odd;

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button size="sm" variant="ghost" onClick={() => setInput(SAMPLE)}>
            Sample
          </Button>
        }
      >
        <Button variant="primary" icon={Eraser} disabled={!odd.length} onClick={() => setInput(clean(inspect(input)))}>
          Clean up{odd.length ? ` (${odd.length.toLocaleString()})` : ""}
        </Button>
        <Toggle on={all} onToggle={() => setAll((v) => !v)}>
          Every character
        </Toggle>
      </ToolBar>
      <Split>
        <EditorPane title="Text" value={input} onChange={setInput} wrap placeholder="Paste text that behaves strangely" autoFocus />
        <Panel title="Characters" icon={ScanSearch} meta={text ? `${chars.length.toLocaleString()} characters · ${odd.length.toLocaleString()} unusual` : undefined} bodyClassName="overflow-auto">
          {shown.length ? (
            <ul className="divide-y divide-line">
              {shown.slice(0, MAX).map((c) => (
                <li key={c.at} className="flex items-center gap-3 px-3 min-h-9 py-1">
                  <span className="grid place-items-center w-8 h-7 shrink-0 rounded-sm bg-surface-3 font-mono" aria-hidden>
                    {c.kind === "normal" || c.kind === "lookalike" ? c.char.trim() : ""}
                  </span>
                  <span className="w-20 shrink-0 font-mono text-[12.5px] selectable">{c.code}</span>
                  <span className="min-w-0 flex-1">
                    {c.name}
                    <span className="ml-2 text-sm text-fg-faint font-mono max-[719px]:hidden">{c.utf8}</span>
                  </span>
                  {c.kind !== "normal" && <Badge tone={c.kind === "space" ? "neutral" : "danger"}>{LABEL[c.kind]}</Badge>}
                  <span className="text-sm text-fg-faint tabular-nums shrink-0">
                    {c.line}:{c.column}
                  </span>
                </li>
              ))}
              {shown.length > MAX && <li className="px-3 py-2 text-sm text-fg-faint">First {MAX.toLocaleString()} of {shown.length.toLocaleString()}</li>}
            </ul>
          ) : (
            <EmptyState icon={ScanSearch} title={text ? "Nothing hidden in this text" : "Hidden characters show here"}>
              {!text && "Zero-width and odd spaces, text direction marks, letters that only look Latin."}
            </EmptyState>
          )}
        </Panel>
      </Split>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "unicode-inspector",
  name: "Unicode Inspector",
  category: "Text",
  description: "Find hidden characters, odd spaces and look-alike letters",
  icon: ScanSearch,
  keywords: ["unicode", "invisible", "hidden", "zero width", "nbsp", "code point", "utf-8", "homoglyph", "bom", "character"],
  component: UnicodeInspector,
};
