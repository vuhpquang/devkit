import { useMemo } from "react";
import { Ruler } from "lucide-react";
import type { ToolDef } from "../types";
import { TextInput, Toggle, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { pxTo, remTo } from "./logic";

type Mode = "rem" | "em" | "px";
const CSS = `.card {\n  padding: 16px 24px;\n  font-size: 18px;\n  border: 1px solid;\n  border-radius: 12px;\n}\n`;

function PxRem() {
  const [baseText, setBase] = useSaved("base", "16");
  const [keep, setKeep] = useSaved("keepHairlines", true);
  const base = Number(baseText) > 0 ? Number(baseText) : 16;
  const modes = useMemo<TransformMode<Mode>[]>(() => {
    const done = (r: { value: string; count: number }) => ({ ok: true as const, value: r.value, note: `${r.count} ${r.count === 1 ? "length" : "lengths"} converted, 1rem = ${base}px` });
    const common = { inputLang: "css" as const, outputLang: "css" as const };
    return [
      { ...common, value: "rem", label: "px → rem", run: (s) => done(pxTo(s, base, "rem", keep ? 1 : 0)), placeholder: "24, or CSS with px in it", inverse: "px" },
      { ...common, value: "em", label: "px → em", run: (s) => done(pxTo(s, base, "em", keep ? 1 : 0)), placeholder: "24, or CSS with px in it", inverse: "px" },
      { ...common, value: "px", label: "rem → px", run: (s) => done(remTo(s, base)), placeholder: "1.5, or CSS with rem or em in it", inverse: "rem" },
    ];
  }, [base, keep]);
  return (
    <TransformTool
      modes={modes}
      sample={{ rem: CSS, em: CSS, px: ".card { padding: 1rem 1.5rem; }\n" }}
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            Base
            <TextInput mono inputMode="decimal" value={baseText} onChange={(e) => setBase(e.target.value)} className="w-16" />
            px
          </label>
          <Toggle on={keep} onToggle={() => setKeep((v) => !v)} title="Leave lengths of 1px and less as they are">
            Keep 1px
          </Toggle>
        </>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "px-rem",
  name: "px ↔ rem",
  category: "Design",
  description: "Convert single lengths or whole stylesheets between px, rem and em",
  icon: Ruler,
  keywords: ["px", "rem", "em", "css", "font size", "unit", "pixel"],
  component: PxRem,
};
