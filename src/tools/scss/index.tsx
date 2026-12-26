import { useMemo } from "react";
import { Paintbrush } from "lucide-react";
import type { ToolDef } from "../types";
import { Toggle, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { savedNote } from "../../lib/savedNote";

type Mode = "scss" | "indented";
const SAMPLES: Record<Mode, string> = {
  scss: `@use "sass:color";
$accent: #f5a524;

.button {
  padding: 8px 12px;
  background: $accent;

  &:hover { background: color.adjust($accent, $lightness: -8%); }
  @each $size, $height in (small: 28px, large: 44px) {
    &--#{$size} { height: $height; }
  }
}
`,
  indented: `$accent: #f5a524

.button
  padding: 8px 12px
  background: $accent
  &:hover
    opacity: 0.9
`,
};

function Scss() {
  const [compressed, setCompressed] = useSaved("compressed", false);
  const modes = useMemo<TransformMode<Mode>[]>(() => {
    const run = (syntax: Mode) => async (s: string) => {
      const css = (await import("../../lib/heavy/sass.heavy")).compileScss(s, syntax, compressed ? "compressed" : "expanded");
      return { ok: true as const, value: css && `${css}\n`, note: compressed ? savedNote(s, css) : undefined };
    };
    const common = { inputLang: "scss" as const, outputLang: "css" as const, okText: "Compiled" };
    return [
      { ...common, value: "scss", label: "SCSS", run: run("scss"), placeholder: "$accent: #f5a524;" },
      { ...common, value: "indented", label: "Sass", run: run("indented"), placeholder: "Sass with indentation instead of braces" },
    ];
  }, [compressed]);
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLES}
      inputTitle="Sass"
      outputTitle="CSS"
      options={
        <Toggle on={compressed} onToggle={() => setCompressed((v) => !v)} title="CSS on one line">
          Compressed
        </Toggle>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "scss",
  name: "SCSS → CSS",
  category: "Converters",
  description: "Compile SCSS or Sass to CSS as you type",
  icon: Paintbrush,
  keywords: ["scss", "sass", "css", "compile", "stylesheet"],
  component: Scss,
};
