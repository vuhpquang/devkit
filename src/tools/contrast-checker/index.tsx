import { useMemo } from "react";
import { ArrowLeftRight, Contrast } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, CopyButton, Field, Notice, Panel, Split, TextInput, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { WHITE, contrastRatio, over, parseColor, toHex, type Rgba } from "../color-converter/logic";
import { suggest } from "./logic";

const LEVELS: { label: string; hint: string; needs: number }[] = [
  { label: "Body text, AA", hint: "The usual minimum", needs: 4.5 },
  { label: "Body text, AAA", hint: "Easier for everyone", needs: 7 },
  { label: "Large text, AA", hint: "24 px, or 18.7 px bold", needs: 3 },
  { label: "Large text, AAA", hint: "24 px, or 18.7 px bold", needs: 4.5 },
  { label: "Icons and controls", hint: "Borders, icons, focus rings", needs: 3 },
];

function Input({ label, value, color, onChange }: { label: string; value: string; color: Rgba | null; onChange: (v: string) => void }) {
  return (
    <Field label={label} className="flex-1 min-w-52">
      <span className="flex gap-2">
        <input
          type="color"
          aria-label={`Pick the ${label.toLowerCase()} colour`}
          value={color ? toHex(color, false) : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-11 shrink-0 rounded-md border border-line-strong bg-surface p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        />
        <TextInput mono value={value} onChange={(e) => onChange(e.target.value)} placeholder="#1b1f27, rgb(…), oklch(…)" className="flex-1" />
      </span>
    </Field>
  );
}

function ContrastChecker() {
  const handoff = useHandoffText();
  const [fgText, setFg] = useSaved("text", "#8a8f98", { prefer: handoff?.text });
  const [bgText, setBg] = useSaved("background", "#ffffff");
  const fg = useMemo(() => parseColor(fgText), [fgText]);
  const bg = useMemo(() => parseColor(bgText), [bgText]);
  const r = useMemo(() => {
    if (!fg.ok || !bg.ok) return null;
    // Something translucent is judged on what shows: the background over white, the text over that.
    const back = over(bg.color, WHITE);
    const front = over(fg.color, back);
    const ratio = contrastRatio(front, back);
    const fixes = ratio >= 7 ? [] : [4.5, 7].filter((t) => ratio < t).flatMap((t) => [{ what: "Text", target: t, color: suggest(front, back, t) }, { what: "Background", target: t, color: suggest(back, front, t) }]);
    return { ratio, front: toHex(front, false), back: toHex(back, false), fixes: fixes.filter((f) => f.color) };
  }, [fg, bg]);

  return (
    <ToolPage>
      <div className="flex flex-wrap items-end gap-3 shrink-0">
        <Input label="Text" value={fgText} color={fg.ok ? fg.color : null} onChange={setFg} />
        <Button icon={ArrowLeftRight} label="Swap the colours" onClick={() => (setFg(bgText), setBg(fgText))} />
        <Input label="Background" value={bgText} color={bg.ok ? bg.color : null} onChange={setBg} />
      </div>
      {!fg.ok ? <Notice>Text: {fg.error}</Notice> : !bg.ok ? <Notice>Background: {bg.error}</Notice> : null}
      {r && (
        <Split>
          <Panel title="Preview" bodyClassName="overflow-auto">
            <div className="min-h-full p-6 flex flex-col gap-4 justify-center" style={{ background: r.back, color: r.front }}>
              <p className="text-3xl font-bold">Đặt hàng thành công</p>
              <p className="text-lg">Your order arrives on Thursday between 9:00 and 12:00.</p>
              <p>You can change the address until Wednesday evening. After that, call the courier.</p>
              <p className="text-sm">Order 2048 · 3 items · 420.000 ₫</p>
              <span className="self-start px-4 py-2 rounded-md font-semibold" style={{ background: r.front, color: r.back }}>
                Track the parcel
              </span>
            </div>
          </Panel>
          <div className="min-h-0 overflow-auto flex flex-col gap-3">
            <Panel title="Contrast" icon={Contrast} className="shrink-0">
              <div className="px-4 pt-4 pb-2 font-mono text-3xl font-semibold tabular-nums selectable">{(Math.floor(r.ratio * 100) / 100).toFixed(2)} : 1</div>
              <ul className="divide-y divide-line">
                {LEVELS.map((l) => (
                  <li key={l.label} className="flex items-center gap-3 px-4 min-h-11 py-1.5">
                    <span className="flex-1 min-w-0">
                      <span className="block">{l.label}</span>
                      <span className="block text-sm text-fg-faint">{l.hint}</span>
                    </span>
                    <span className="font-mono text-sm text-fg-muted">{l.needs} : 1</span>
                    <Badge tone={r.ratio >= l.needs ? "success" : "danger"}>{r.ratio >= l.needs ? "Pass" : "Fail"}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
            {!!r.fixes.length && (
              <Panel title="Closest colours that pass" className="shrink-0">
                <ul className="divide-y divide-line">
                  {r.fixes.map((f) => {
                    const hex = toHex(f.color!, false);
                    return (
                      <li key={f.what + f.target} className="flex items-center gap-3 px-4 min-h-11 py-1.5">
                        <span aria-hidden className="w-7 h-7 rounded-md border border-line-strong shrink-0" style={{ background: hex }} />
                        <span className="flex-1 min-w-0">
                          <span className="font-mono selectable">{hex}</span>
                          <span className="block text-sm text-fg-faint">
                            {f.what}, for {f.target} : 1
                          </span>
                        </span>
                        <CopyButton text={hex} />
                        <Button size="sm" onClick={() => (f.what === "Text" ? setFg : setBg)(hex)}>
                          Use
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            )}
          </div>
        </Split>
      )}
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "contrast-checker",
  name: "Contrast Checker",
  category: "Design",
  description: "Check text against its background (WCAG) and get colours that pass",
  icon: Contrast,
  keywords: ["contrast", "wcag", "accessibility", "a11y", "colour", "color", "aa", "aaa", "readable"],
  component: ContrastChecker,
};
