import { useDeferredValue, useMemo, useState } from "react";
import { FolderOpen, Save, Sparkle } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, Notice, Panel, Select, Split, Toggle, ToolBar, ToolPage, cx, type Status } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useNarrow } from "../../lib/useNarrow";
import { useHandoffText } from "../../lib/toolActive";
import { savedNote } from "../../lib/savedNote";
import { decodeText, openFile, saveBytes, useFileDrop, type OpenedFile } from "../../lib/files";
import { CHECKER } from "../image-converter/files";
import { optimizeText } from "./logic";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Exported from a drawing app -->
<svg width="96px" height="96px" viewBox="0 0 96 96" version="1.1" xmlns="http://www.w3.org/2000/svg">
  <title>Sun</title>
  <defs></defs>
  <g id="Page-1" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
    <circle id="Oval" fill="#F5A524" cx="48.000000" cy="48.000000" r="20.000000"></circle>
    <path d="M48.000000,8.000000 L48.000000,18.000000 M48.000000,78.000000 L48.000000,88.000000 M8.000000,48.000000 L18.000000,48.000000 M78.000000,48.000000 L88.000000,48.000000" id="Rays" stroke="#F5A524" stroke-width="6.000000" stroke-linecap="round"></path>
  </g>
</svg>
`;

function Preview({ svg, label }: { svg: string; label: string }) {
  return (
    <Panel title={label} className="h-44 shrink-0">
      <div className="h-full p-3 grid place-items-center overflow-hidden" style={CHECKER}>
        {svg && <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={label} className="max-w-full max-h-36 min-w-16 min-h-16 object-contain" />}
      </div>
    </Panel>
  );
}

function SvgOptimize() {
  const narrow = useNarrow();
  const handoff = useHandoffText();
  const [input, setInput] = useSaved("input", "", { prefer: handoff?.text });
  const [name, setName] = useSaved("name", "image.svg");
  const [precision, setPrecision] = useSaved("precision", 3);
  const [keepIds, setKeepIds] = useSaved("keepIds", false);
  const [removeSize, setRemoveSize] = useSaved("removeSize", false);
  const [pretty, setPretty] = useSaved("pretty", false);
  const [error, setError] = useState<string | null>(null);
  const text = useDeferredValue(input);
  const r = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return { ok: true as const, svg: optimizeText(text, { precision, keepIds, removeSize, pretty }) };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  }, [text, precision, keepIds, removeSize, pretty]);
  const out = r?.ok ? r.svg : "";
  const load = (f: OpenedFile) => {
    try {
      setInput(decodeText(f.bytes));
      setName(f.name);
      setError(null);
    } catch {
      setError(`${f.name} isn't an SVG file.`);
    }
  };
  const { dragging, dropProps } = useFileDrop(load, setError);
  const status: Status = !r ? { kind: "idle", text: "Paste an SVG, or drop a file" } : r.ok ? { kind: "ok", text: savedNote(text, out) } : { kind: "error", text: r.error };

  return (
    <ToolPage scroll={narrow}>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" onClick={() => setInput(SAMPLE)}>
              Sample
            </Button>
            <Button size="sm" icon={Save} disabled={!out} onClick={() => saveBytes(name, out, "image/svg+xml").catch((e) => setError(`Couldn't save: ${e.message ?? e}`))}>
              Save…
            </Button>
          </>
        }
      >
        <Button icon={FolderOpen} onClick={() => void openFile("SVG", ["svg"]).then((f) => f && load(f), (e) => setError((e as Error).message))}>
          Open…
        </Button>
        <Select aria-label="Decimals" value={precision} onChange={(e) => setPrecision(Number(e.target.value))} className="w-32">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "decimal" : "decimals"}
            </option>
          ))}
        </Select>
        <Toggle on={keepIds} onToggle={() => setKeepIds((v) => !v)} title="Keep ids that CSS or scripts use">
          Keep ids
        </Toggle>
        <Toggle on={removeSize} onToggle={() => setRemoveSize((v) => !v)} title="Remove width and height, keep the viewBox">
          Remove size
        </Toggle>
        <Toggle on={pretty} onToggle={() => setPretty((v) => !v)} title="One element per line">
          Pretty
        </Toggle>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex rounded-lg", dragging && "ring-2 ring-accent")}>
        <Split stack>
          <div className="min-h-0 flex flex-col gap-3">
            <EditorPane title="SVG" value={input} onChange={setInput} lang="xml" wrap placeholder="<svg …>" autoFocus className="flex-1 max-[719px]:flex-none max-[719px]:h-48" />
            <Preview svg={text} label="Before" />
          </div>
          <div className="min-h-0 flex flex-col gap-3">
            <EditorPane title="Optimised" value={out} readOnly lang="xml" wrap status={status} className="flex-1 max-[719px]:flex-none max-[719px]:h-48" />
            <Preview svg={out} label="After" />
          </div>
        </Split>
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "svg-optimize",
  name: "SVG Optimizer",
  category: "Design",
  description: "Make SVG files smaller and compare before and after",
  icon: Sparkle,
  keywords: ["svg", "optimize", "svgo", "minify", "compress", "icon", "vector"],
  component: SvgOptimize,
};
