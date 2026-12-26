import { useEffect, useRef, useState } from "react";
import { Camera, Check, Copy, ImageDown } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, ColorField, EditorPane, EmptyState, LANGUAGES, Notice, Panel, Segmented, Select, Slider, Split, TextInput, Toggle, ToolBar, ToolPage, type Lang } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useNarrow } from "../../lib/useNarrow";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { saveBytes } from "../../lib/files";
import { canvasPng } from "../../lib/svgPng";
import { copyPng } from "../../lib/copyImage";
import { CHECKER } from "../image-converter/files";
import { detectLanguage } from "../scratchpad/detect";
import { THEMES, draw, pieces, type Look, type ThemeId } from "./draw";

const SAMPLE = `// Waits until things have been quiet for a moment
export function debounce<T extends unknown[]>(fn: (...args: T) => void, ms = 200) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: T) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
`;
const MAX_LINES = 400;
const DEFAULT: Omit<Look, "background"> & { background: string; transparent: boolean } = { theme: "dark", background: "#f0b14a", transparent: false, padding: 40, fontSize: 15, numbers: false, title: "", buttons: true };

function CodeScreenshot() {
  const narrow = useNarrow();
  const handoff = useHandoffText();
  const [code, setCode] = useSaved("code", "", { prefer: handoff?.text });
  const [lang, setLang] = useSaved<Lang | "auto">("lang", "auto");
  const [look, setLook] = useSaved("look", DEFAULT);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<typeof look>) => setLook({ ...DEFAULT, ...look, ...p });
  const l = { ...DEFAULT, ...look };
  const real = lang === "auto" ? detectLanguage(code) : lang;
  const tooLong = code.split("\n").length > MAX_LINES;
  const r = useAsync(() => (code.trim() && !tooLong ? pieces(code, real) : null), [code, real, tooLong], 80);
  const lines = r.value;

  useEffect(() => {
    if (lines && canvas.current) draw(canvas.current, lines, { ...l, background: l.transparent ? null : l.background }, 2);
  });

  const save = () =>
    canvasPng(canvas.current!)
      .then((b) => saveBytes(`${l.title.replace(/[/\\:]/g, "-") || "code"}.png`, b, "image/png"))
      .then(() => setError(null), (e) => setError(`Couldn't save: ${(e as Error).message ?? e}`));
  const copy = () =>
    copyPng(canvasPng(canvas.current!)).then(
      () => (setError(null), setCopied(true), setTimeout(() => setCopied(false), 1200)),
      () => setError("The picture couldn't be copied. Save it instead."),
    );
  const problem = error ?? r.error ?? (tooLong ? `This is longer than ${MAX_LINES} lines. Pick the part that matters.` : null);

  return (
    <ToolPage scroll={narrow}>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" onClick={() => (setCode(SAMPLE), set({ title: "debounce.ts" }))}>
              Sample
            </Button>
            <Button size="sm" icon={copied ? Check : Copy} disabled={!lines} onClick={() => void copy()}>
              Copy image
            </Button>
            <Button size="sm" variant="primary" icon={ImageDown} disabled={!lines} onClick={() => void save()}>
              PNG…
            </Button>
          </>
        }
      >
        <Select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang | "auto")} className="w-44">
          <option value="auto">Auto{code.trim() ? `: ${LANGUAGES.find((x) => x.value === real)?.label}` : ""}</option>
          {LANGUAGES.map((x) => (
            <option key={x.value} value={x.value}>
              {x.label}
            </option>
          ))}
        </Select>
        <Segmented<ThemeId> label="Theme" value={l.theme} onChange={(theme) => set({ theme })} options={(Object.keys(THEMES) as ThemeId[]).map((k) => ({ value: k, label: THEMES[k].label }))} />
      </ToolBar>
      {problem && <Notice>{problem}</Notice>}
      <Split stack>
        <div className="min-h-0 flex flex-col gap-3">
          <EditorPane title="Code" value={code} onChange={setCode} lang={real} placeholder="Paste code" autoFocus className="flex-1 max-[719px]:flex-none max-[719px]:h-56" />
          <Panel title="Look" className="shrink-0" bodyClassName="p-4 grid grid-cols-2 gap-4">
            <Slider label="Padding" value={l.padding} onChange={(padding) => set({ padding })} min={0} max={120} step={4} unit="px" />
            <Slider label="Text size" value={l.fontSize} onChange={(fontSize) => set({ fontSize })} min={11} max={24} unit="px" />
            <ColorField label="Background" value={l.background} onChange={(background) => set({ background, transparent: false })} />
            <TextInput aria-label="Title" value={l.title} onChange={(e) => set({ title: e.target.value })} placeholder="Title, e.g. main.ts" className="self-end" />
            <div className="col-span-2 flex flex-wrap gap-2">
              <Toggle size="sm" on={l.transparent} onToggle={() => set({ transparent: !l.transparent })}>
                Transparent
              </Toggle>
              <Toggle size="sm" on={l.numbers} onToggle={() => set({ numbers: !l.numbers })}>
                Line numbers
              </Toggle>
              <Toggle size="sm" on={l.buttons} onToggle={() => set({ buttons: !l.buttons })}>
                Window buttons
              </Toggle>
            </div>
          </Panel>
        </div>
        <Panel className="max-[719px]:min-h-56" title="Picture" icon={Camera} meta={lines ? "2× pixels" : undefined} bodyClassName="overflow-auto">
          {lines ? (
            <div className="min-h-full p-4 grid place-items-center" style={l.transparent ? CHECKER : undefined}>
              <canvas ref={canvas} role="img" aria-label="Picture of the code" className="max-w-full h-auto" />
            </div>
          ) : (
            <EmptyState icon={Camera} title="Your picture shows here" />
          )}
        </Panel>
      </Split>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "code-screenshot",
  name: "Code Screenshot",
  category: "Design",
  description: "Turn code into a picture for slides, docs and posts",
  icon: Camera,
  keywords: ["code", "screenshot", "image", "carbon", "snippet", "picture", "png", "share"],
  component: CodeScreenshot,
};
