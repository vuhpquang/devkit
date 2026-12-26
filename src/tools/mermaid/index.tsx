import { useRef, useState } from "react";
import { ImageDown, Maximize, Workflow, ZoomIn, ZoomOut } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, CopyButton, EditorPane, EmptyState, Notice, Panel, Select, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { useDark } from "../../lib/useDark";
import { saveBytes } from "../../lib/files";
import { svgSize, svgToPng } from "../../lib/svgPng";
import type { MermaidTheme } from "../../lib/heavy/mermaid.heavy";
import { TEMPLATES } from "./templates";

const THEMES = [
  { value: "auto", label: "Match DevKit" },
  { value: "default", label: "Light" },
  { value: "neutral", label: "Neutral" },
  { value: "forest", label: "Forest" },
  { value: "dark", label: "Dark" },
] as const;
type Theme = (typeof THEMES)[number]["value"];

/** The paper behind each theme. Fixed colours: they are part of the exported picture, not of DevKit's interface. */
const paper = (t: MermaidTheme) => (t === "dark" ? "#1c212c" : "#ffffff");

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

function Mermaid() {
  const handoff = useHandoffText();
  const [code, setCode] = useSaved("code", TEMPLATES[0].code, { prefer: handoff?.text });
  const [theme, setTheme] = useSaved<Theme>("theme", "auto", { valid: (v) => THEMES.some((t) => t.value === v) });
  // null = fit the pane.
  const [zoom, setZoom] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const dark = useDark();
  const real: MermaidTheme = theme === "auto" ? (dark ? "dark" : "default") : theme;

  const drawn = useAsync(
    () => (code.trim() ? import("../../lib/heavy/mermaid.heavy").then(async (m) => ({ svg: await m.drawMermaid(code, real), theme: real })) : null),
    [code, real],
    250,
  );
  const svg = drawn.value?.svg ?? "";
  const size = svg ? svgSize(svg) : null;
  const background = paper(drawn.value?.theme ?? real);

  const fitted = () => {
    const el = box.current;
    if (!el || !size) return 1;
    return Math.min((el.clientWidth - 32) / size.width, (el.clientHeight - 32) / size.height, 2);
  };
  const step = (dir: 1 | -1) => {
    const now = zoom ?? fitted();
    setZoom((dir > 0 ? ZOOMS.find((z) => z > now + 0.01) : ZOOMS.filter((z) => z < now - 0.01).pop()) ?? now);
  };

  const save = async (kind: "svg" | "png") => {
    try {
      if (kind === "svg") await saveBytes("diagram.svg", svg, "image/svg+xml");
      else await saveBytes("diagram.png", await svgToPng(svg, 2, background), "image/png");
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message ?? e}`);
    }
  };

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <CopyButton text={svg} withLabel label="Copy SVG" />
            <Button size="sm" icon={ImageDown} disabled={!svg} onClick={() => void save("svg")}>
              SVG…
            </Button>
            <Button size="sm" icon={ImageDown} disabled={!svg} onClick={() => void save("png")}>
              PNG…
            </Button>
          </>
        }
      >
        <Select
          aria-label="Example"
          value=""
          onChange={(e) => {
            const t = TEMPLATES.find((x) => x.id === e.target.value);
            if (t) setCode(t.code);
          }}
          className="w-36"
        >
          <option value="">Examples…</option>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as Theme)} className="w-36">
          {THEMES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div className="flex-1 min-h-0 grid gap-3 grid-cols-1 min-[720px]:grid-cols-[1fr_1.6fr] auto-rows-[minmax(0,1fr)]">
        <EditorPane
          title="Diagram text"
          value={code}
          onChange={setCode}
          autoFocus
          status={drawn.error ? { kind: "error", text: drawn.error.split("\n").slice(0, 2).join(" ") } : { kind: svg ? "ok" : "idle", text: drawn.busy ? "Drawing…" : svg ? "Drawn" : "Type a diagram" }}
        />
        <Panel
          title="Preview"
          icon={Workflow}
          meta={size ? `${size.width}×${size.height}` : undefined}
          actions={
            <>
              <Button size="sm" variant="ghost" icon={ZoomOut} label="Zoom out" disabled={!svg} onClick={() => step(-1)} />
              <Button size="sm" variant="ghost" icon={ZoomIn} label="Zoom in" disabled={!svg} onClick={() => step(1)} />
              <Button size="sm" variant="ghost" icon={Maximize} label="Fit" aria-pressed={zoom === null} disabled={!svg} onClick={() => setZoom(null)} />
            </>
          }
        >
          {size ? (
            <div ref={box} className="h-full overflow-auto grid p-4" style={{ background }}>
              <div
                role="img"
                aria-label="Diagram"
                className={zoom === null ? "m-auto w-full h-full min-h-0 [&>svg]:w-full [&>svg]:h-full [&>svg]:!max-w-full" : "m-auto [&>svg]:w-full [&>svg]:h-full [&>svg]:!max-w-none"}
                style={zoom === null ? undefined : { width: size.width * zoom, height: size.height * zoom }}
                // Mermaid's own output, cleaned by DOMPurify (securityLevel "strict").
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          ) : (
            <EmptyState icon={Workflow} title={drawn.error ? "This diagram can't be drawn yet" : drawn.busy ? "Loading Mermaid…" : "Your diagram shows here"} />
          )}
        </Panel>
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "mermaid",
  name: "Mermaid",
  category: "Playgrounds",
  description: "Draw flowcharts, sequences and other diagrams from text",
  icon: Workflow,
  keywords: ["mermaid", "diagram", "flowchart", "sequence", "er", "gantt", "class", "state", "chart", "uml", "mindmap"],
  component: Mermaid,
};
