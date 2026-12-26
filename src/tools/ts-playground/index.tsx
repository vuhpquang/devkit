import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { CircleAlert, FileText, SquareCode } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, Field, Notice, Panel, Segmented, Select, Toggle, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { callCode } from "../../lib/code/client";
import { goTo, showProblems } from "../../lib/code/diagnostics";
import { ProblemList, problemCount } from "../../lib/code/ProblemList";

const SAMPLE = `type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };

export function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "square":
      return shape.side ** 2;
  }
}

const sizes = [1, 2, 3].map((side) => area({ kind: "square", side }));
export const biggest: string = Math.max(...sizes);
`;

const TARGETS = ["ESNext", "ES2022", "ES2020", "ES2017", "ES5"];
const MODULES = ["ESNext", "CommonJS"];
const JSX = ["react-jsx", "react", "preserve"];
type Out = "js" | "dts";

function TsPlayground() {
  const handoff = useHandoffText();
  const [code, setCode] = useSaved("code", SAMPLE, { prefer: handoff?.text });
  const [target, setTarget] = useSaved("target", "ES2022", { valid: (v) => TARGETS.includes(v as string) });
  const [module, setModule] = useSaved("module", "ESNext", { valid: (v) => MODULES.includes(v as string) });
  const [jsx, setJsx] = useSaved("jsx", "react-jsx", { valid: (v) => JSX.includes(v as string) });
  const [tsx, setTsx] = useSaved("tsx", false);
  const [strict, setStrict] = useSaved("strict", true);
  const [noUnchecked, setNoUnchecked] = useSaved("noUncheckedIndexedAccess", false);
  const [out, setOut] = useSaved<Out>("output", "js", { valid: (v) => v === "js" || v === "dts" });
  const editor = useRef<EditorView | null>(null);
  const [ready, setReady] = useState(false);

  const r = useAsync(() => callCode("compile", code, { target, module, jsx, strict, noUnchecked }, tsx), [code, target, module, jsx, strict, noUnchecked, tsx], 350);
  const problems = r.value?.problems ?? [];
  useEffect(() => showProblems(editor.current, r.value?.problems ?? []), [r.value, ready]);

  const pick = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <Field label={label} className="!flex-row items-center !gap-2">
      <Select value={value} onChange={(e) => set(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    </Field>
  );

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button size="sm" variant="ghost" icon={FileText} onClick={() => setCode(SAMPLE)}>
            Sample
          </Button>
        }
      >
        {pick("Target", target, setTarget, TARGETS)}
        {pick("Module", module, setModule, MODULES)}
        <Toggle on={tsx} onToggle={() => setTsx((v) => !v)} title="Read the code as a .tsx file">
          TSX
        </Toggle>
        {tsx && pick("JSX", jsx, setJsx, JSX)}
        <Toggle on={strict} onToggle={() => setStrict((v) => !v)}>
          strict
        </Toggle>
        <Toggle on={noUnchecked} onToggle={() => setNoUnchecked((v) => !v)} title="noUncheckedIndexedAccess: items[0] may be undefined">
          Checked indexes
        </Toggle>
      </ToolBar>
      {r.error && <Notice>{r.error}</Notice>}
      <div className="flex-1 min-h-0 grid gap-3 grid-cols-1 min-[720px]:grid-cols-2 max-[719px]:auto-rows-[minmax(260px,1fr)] max-[719px]:overflow-auto">
        <div className="min-h-0 grid gap-3 grid-rows-[minmax(0,2fr)_minmax(0,1fr)] max-[719px]:contents">
          <EditorPane
            title="TypeScript"
            value={code}
            onChange={setCode}
            lang="typescript"
            autoFocus
            onReady={(v) => {
              editor.current = v;
              setReady(true);
            }}
          />
          <Panel title="Errors" icon={CircleAlert} meta={r.busy && !r.value ? "Loading TypeScript…" : problemCount(problems)}>
            {r.value && <ProblemList problems={problems} clean="No errors" onPick={(p) => goTo(editor.current, p)} />}
          </Panel>
        </div>
        <EditorPane
          title={out === "js" ? "JavaScript" : "Declarations"}
          value={(out === "js" ? r.value?.js : r.value?.dts) ?? ""}
          readOnly
          lang={out === "js" ? "javascript" : "typescript"}
          actions={
            <Segmented<Out>
              label="Output"
              size="sm"
              value={out}
              onChange={setOut}
              options={[
                { value: "js", label: ".js" },
                { value: "dts", label: ".d.ts" },
              ]}
            />
          }
        />
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "ts-playground",
  name: "TypeScript Playground",
  category: "Playgrounds",
  description: "Check types, see the JavaScript and the declarations",
  icon: SquareCode,
  keywords: ["typescript", "ts", "compile", "transpile", "types", "d.ts", "declaration", "javascript", "tsx", "playground"],
  component: TsPlayground,
};
