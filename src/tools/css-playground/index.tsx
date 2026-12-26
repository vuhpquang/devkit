import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Blend, Grid2x2, Play, Plus, Rows3, Spline, SquareStack, SwatchBook, X } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, ColorField, EditorPane, Field, Panel, Segmented, Select, Slider, Split, Toggle, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useNarrow } from "../../lib/useNarrow";
import { CHECKER } from "../image-converter/files";
import { EASINGS, bezierCss, flexCss, gradientCss, gridCss, shadowCss, type Bezier, type Flex, type Gradient, type Grid, type Shadow } from "./css";

type Part = "gradient" | "shadow" | "easing" | "flex" | "grid";

/** Controls on the left, the result and its CSS on the right. */
function Layout({ controls, preview, css }: { controls: ReactNode; preview: ReactNode; css: string }) {
  return (
    <Split stack>
      <Panel title="Controls" bodyClassName="p-4 flex flex-col gap-4 overflow-auto">
        {controls}
      </Panel>
      <div className="min-h-0 flex flex-col gap-3">
        <Panel title="Preview" className="flex-1 max-[719px]:min-h-64" bodyClassName="overflow-auto">
          {preview}
        </Panel>
        <EditorPane title="CSS" value={css} readOnly lang="css" lineNumbers={false} className="h-52 shrink-0" />
      </div>
    </Split>
  );
}

function GradientPart() {
  const [g, setG] = useSaved<Gradient>("gradient", { kind: "linear", angle: 135, stops: [{ color: "#f5a524", at: 0 }, { color: "#b8452f", at: 100 }] });
  const css = gradientCss(g);
  const stop = (i: number, p: Partial<Gradient["stops"][number]>) => setG({ ...g, stops: g.stops.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  return (
    <Layout
      css={`background: ${css};\n`}
      preview={
        <div className="h-full min-h-40 p-4" style={CHECKER}>
          <div className="h-full min-h-32 rounded-lg" style={{ background: css }} />
        </div>
      }
      controls={
        <>
          <div className="flex">
            <Segmented<Gradient["kind"]>
              label="Kind"
              value={g.kind}
              onChange={(kind) => setG({ ...g, kind })}
              options={[
                { value: "linear", label: "Linear" },
                { value: "radial", label: "Radial" },
                { value: "conic", label: "Conic" },
              ]}
            />
          </div>
          {g.kind !== "radial" && <Slider label="Angle" value={g.angle} onChange={(angle) => setG({ ...g, angle })} min={0} max={360} unit="°" />}
          {g.stops.map((s, i) => (
            <div key={i} className="flex items-end gap-4">
              <ColorField label={`Colour ${i + 1}`} value={s.color} onChange={(color) => stop(i, { color })} />
              <div className="flex-1 min-w-0">
                <Slider label="Position" value={s.at} onChange={(at) => stop(i, { at })} min={0} max={100} unit="%" />
              </div>
              <Button size="sm" variant="ghost" icon={X} label="Remove this colour" disabled={g.stops.length <= 2} onClick={() => setG({ ...g, stops: g.stops.filter((_, j) => j !== i) })} />
            </div>
          ))}
          <Button icon={Plus} className="self-start" disabled={g.stops.length >= 8} onClick={() => setG({ ...g, stops: [...g.stops, { color: "#ffffff", at: 50 }] })}>
            Add colour
          </Button>
        </>
      }
    />
  );
}

const NEW_SHADOW: Shadow = { x: 0, y: 8, blur: 24, spread: -4, color: "#0b1220", opacity: 25, inset: false };

function ShadowPart() {
  const [list, setList] = useSaved<Shadow[]>("shadows", [{ x: 0, y: 1, blur: 3, spread: 0, color: "#0b1220", opacity: 18, inset: false }, NEW_SHADOW]);
  const [radius, setRadius] = useSaved("shadowRadius", 16);
  const css = shadowCss(list);
  const set = (i: number, p: Partial<Shadow>) => setList(list.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <Layout
      css={`border-radius: ${radius}px;\nbox-shadow: ${css || "none"};\n`}
      preview={
        // Shadows are judged on a light surface: on dark ones they hardly show.
        <div className="h-full min-h-48 grid place-items-center p-8 bg-[#f3f4f6]">
          <div className="w-48 h-28 bg-[#ffffff]" style={{ boxShadow: css || "none", borderRadius: radius }} />
        </div>
      }
      controls={
        <>
          <Slider label="Corner radius" value={radius} onChange={setRadius} min={0} max={56} unit="px" />
          {list.map((s, i) => (
            <fieldset key={i} className="flex flex-col gap-3 pt-3 border-t border-line">
              <div className="flex items-center justify-between">
                <legend className="font-medium">Shadow {i + 1}</legend>
                <span className="flex gap-1">
                  <Toggle size="sm" on={s.inset} onToggle={() => set(i, { inset: !s.inset })}>
                    Inset
                  </Toggle>
                  <Button size="sm" variant="ghost" icon={X} label={`Remove shadow ${i + 1}`} onClick={() => setList(list.filter((_, j) => j !== i))} />
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Slider label="X" value={s.x} onChange={(x) => set(i, { x })} min={-60} max={60} unit="px" />
                <Slider label="Y" value={s.y} onChange={(y) => set(i, { y })} min={-60} max={60} unit="px" />
                <Slider label="Blur" value={s.blur} onChange={(blur) => set(i, { blur })} min={0} max={120} unit="px" />
                <Slider label="Spread" value={s.spread} onChange={(spread) => set(i, { spread })} min={-40} max={40} unit="px" />
                <ColorField label="Colour" value={s.color} onChange={(color) => set(i, { color })} />
                <Slider label="Opacity" value={s.opacity} onChange={(opacity) => set(i, { opacity })} min={0} max={100} unit="%" />
              </div>
            </fieldset>
          ))}
          <Button icon={Plus} className="self-start" disabled={list.length >= 6} onClick={() => setList([...list, NEW_SHADOW])}>
            Add shadow
          </Button>
        </>
      }
    />
  );
}

const SIZE = 200;
const PAD = 60;
const px = (x: number) => PAD + x * SIZE;
const py = (y: number) => PAD + (1 - y) * SIZE;

function EasingPart() {
  const [b, setB] = useSaved<Bezier>("bezier", [0.16, 1, 0.3, 1]);
  const [ms, setMs] = useSaved("bezierMs", 600);
  const [run, setRun] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const css = bezierCss(b);
  const drag = (i: 0 | 2) => (e: PointerEvent<SVGCircleElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = svg.current!.getBoundingClientRect();
    const k = (SIZE + PAD * 2) / r.width;
    const clamp = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100;
    const next = [...b] as Bezier;
    next[i] = clamp(((e.clientX - r.left) * k - PAD) / SIZE, 0, 1);
    next[i + 1] = clamp(1 - ((e.clientY - r.top) * k - PAD) / SIZE, -0.25, 1.25);
    setB(next);
  };
  return (
    <Layout
      css={`transition: transform ${ms}ms ${css};\n`}
      preview={
        <div className="h-full min-h-40 flex flex-col justify-center gap-4 p-6 overflow-hidden">
          {/* The key restarts the animation; its own keyframes come from the values above. */}
          <style>{`@keyframes dk-ease-demo { from { left: 0 } to { left: calc(100% - 40px) } }`}</style>
          <div className="relative h-10 mx-6">
            <div key={`${run}-${css}-${ms}`} className="absolute w-10 h-10 rounded-lg bg-accent" style={{ animation: `dk-ease-demo ${ms}ms ${css} both` }} />
          </div>
          <Button icon={Play} className="self-center" onClick={() => setRun((n) => n + 1)}>
            Play again
          </Button>
        </div>
      }
      controls={
        <>
          <Field label="Start from">
            <Select value="" onChange={(e) => e.target.value && setB(EASINGS[Number(e.target.value)].value)}>
              <option value="">{css}</option>
              {EASINGS.map((e, i) => (
                <option key={e.name} value={i}>
                  {e.name}
                </option>
              ))}
            </Select>
          </Field>
          <svg ref={svg} viewBox={`0 0 ${SIZE + PAD * 2} ${SIZE + PAD * 2}`} className="w-full max-w-80 self-center touch-none select-none" role="img" aria-label={`Curve ${css}`}>
            <rect x={PAD} y={PAD} width={SIZE} height={SIZE} fill="none" stroke="var(--border-strong)" />
            <line x1={px(0)} y1={py(0)} x2={px(b[0])} y2={py(b[1])} stroke="var(--text-faint)" strokeWidth={1.5} />
            <line x1={px(1)} y1={py(1)} x2={px(b[2])} y2={py(b[3])} stroke="var(--text-faint)" strokeWidth={1.5} />
            <path d={`M${px(0)} ${py(0)} C${px(b[0])} ${py(b[1])} ${px(b[2])} ${py(b[3])} ${px(1)} ${py(1)}`} fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" />
            {([0, 2] as const).map((i) => (
              <circle key={i} cx={px(b[i])} cy={py(b[i + 1])} r={8} fill="var(--surface)" stroke="var(--accent)" strokeWidth={3} className="cursor-grab" onPointerDown={drag(i)} onPointerMove={drag(i)} />
            ))}
          </svg>
          <div className="grid grid-cols-2 gap-3">
            {(["x1", "y1", "x2", "y2"] as const).map((n, i) => (
              <Slider key={n} label={n} value={b[i]} onChange={(v) => setB(b.map((x, j) => (j === i ? v : x)) as Bezier)} min={i % 2 ? -0.25 : 0} max={i % 2 ? 1.25 : 1} step={0.01} />
            ))}
          </div>
          <Slider label="Duration" value={ms} onChange={setMs} min={100} max={2000} step={50} unit="ms" />
        </>
      }
    />
  );
}

const Boxes = ({ n, grow }: { n: number; grow?: boolean }) =>
  Array.from({ length: n }, (_, i) => (
    <div key={i} className="min-w-10 min-h-10 px-3 grid place-items-center rounded-md bg-accent-soft text-accent-text border border-accent/30 font-semibold" style={grow ? undefined : { paddingBlock: 6 + (i % 3) * 8 }}>
      {i + 1}
    </div>
  ));

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    </Field>
  );
}

function FlexPart() {
  const [f, setF] = useSaved<Flex>("flex", { direction: "row", justify: "space-between", align: "center", wrap: true, gap: 12, items: 5 });
  const set = (p: Partial<Flex>) => setF({ ...f, ...p });
  return (
    <Layout
      css={`.container {\n${flexCss(f).replace(/^/gm, "  ")}\n}\n`}
      preview={
        <div className="min-h-full p-4 flex">
          <div className="flex-1 min-w-0 min-h-44 p-2 rounded-lg border border-dashed border-line-strong" style={{ display: "flex", flexDirection: f.direction as "row", flexWrap: f.wrap ? "wrap" : "nowrap", justifyContent: f.justify, alignItems: f.align, gap: f.gap }}>
            <Boxes n={f.items} />
          </div>
        </div>
      }
      controls={
        <>
          <Choice label="Direction" value={f.direction} options={["row", "column", "row-reverse", "column-reverse"]} onChange={(direction) => set({ direction })} />
          <Choice label="Along the direction (justify-content)" value={f.justify} options={["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"]} onChange={(justify) => set({ justify })} />
          <Choice label="Across it (align-items)" value={f.align} options={["stretch", "flex-start", "center", "flex-end", "baseline"]} onChange={(align) => set({ align })} />
          <Toggle className="self-start" on={f.wrap} onToggle={() => set({ wrap: !f.wrap })}>
            Wrap
          </Toggle>
          <Slider label="Gap" value={f.gap} onChange={(gap) => set({ gap })} min={0} max={48} unit="px" />
          <Slider label="Items" value={f.items} onChange={(items) => set({ items })} min={1} max={16} />
        </>
      }
    />
  );
}

function GridPart() {
  const [g, setG] = useSaved<Grid>("grid", { columns: 3, min: 120, auto: false, rowHeight: 0, gap: 12, columnGap: 12, items: 7 });
  const set = (p: Partial<Grid>) => setG({ ...g, ...p });
  return (
    <Layout
      css={`.container {\n${gridCss(g).replace(/^/gm, "  ")}\n}\n`}
      preview={
        <div className="p-4">
          <div
            className="p-2 rounded-lg border border-dashed border-line-strong"
            style={{ display: "grid", gridTemplateColumns: g.auto ? `repeat(auto-fill, minmax(${g.min}px, 1fr))` : `repeat(${g.columns}, minmax(0, 1fr))`, gridAutoRows: g.rowHeight || undefined, gap: `${g.gap}px ${g.columnGap}px` }}
          >
            <Boxes n={g.items} grow />
          </div>
        </div>
      }
      controls={
        <>
          <div className="flex">
            <Segmented<"fixed" | "auto">
              label="Columns"
              value={g.auto ? "auto" : "fixed"}
              onChange={(v) => set({ auto: v === "auto" })}
              options={[
                { value: "fixed", label: "Fixed number" },
                { value: "auto", label: "As many as fit" },
              ]}
            />
          </div>
          {g.auto ? <Slider label="Narrowest column" value={g.min} onChange={(min) => set({ min })} min={40} max={320} step={10} unit="px" /> : <Slider label="Columns" value={g.columns} onChange={(columns) => set({ columns })} min={1} max={12} />}
          <Slider label="Row height (0 = content)" value={g.rowHeight} onChange={(rowHeight) => set({ rowHeight })} min={0} max={200} step={4} unit="px" />
          <Slider label="Row gap" value={g.gap} onChange={(gap) => set({ gap })} min={0} max={48} unit="px" />
          <Slider label="Column gap" value={g.columnGap} onChange={(columnGap) => set({ columnGap })} min={0} max={48} unit="px" />
          <Slider label="Items" value={g.items} onChange={(items) => set({ items })} min={1} max={24} />
        </>
      }
    />
  );
}

const PARTS = { gradient: GradientPart, shadow: ShadowPart, easing: EasingPart, flex: FlexPart, grid: GridPart };

function CssPlayground() {
  const [part, setPart] = useSaved<Part>("part", "gradient", { valid: (v) => typeof v === "string" && v in PARTS });
  const Current = PARTS[part];
  const narrow = useNarrow();
  return (
    <ToolPage scroll={narrow}>
      <div className="flex shrink-0">
        <Segmented<Part>
          label="Part"
          value={part}
          onChange={setPart}
          options={[
            { value: "gradient", label: "Gradient", icon: Blend },
            { value: "shadow", label: "Shadow", icon: SquareStack },
            { value: "easing", label: "Easing", icon: Spline },
            { value: "flex", label: "Flexbox", icon: Rows3 },
            { value: "grid", label: "Grid", icon: Grid2x2 },
          ]}
        />
      </div>
      <Current />
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "css-playground",
  name: "CSS Playground",
  category: "Design",
  description: "Build gradients, shadows, easing curves, flexbox and grid by eye",
  icon: SwatchBook,
  keywords: ["css", "gradient", "box-shadow", "cubic-bezier", "easing", "flexbox", "flex", "grid", "generator", "transition"],
  component: CssPlayground,
};
