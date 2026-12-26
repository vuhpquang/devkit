import { useMemo } from "react";
import { Shrink } from "lucide-react";
import type { ToolDef } from "../types";
import { Toggle, TransformTool, type TransformMode, type TransformResult } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { savedNote } from "../../lib/savedNote";
import type { MinifyOptions } from "../../lib/heavy/minify.heavy";

type Mode = "js" | "css" | "html" | "json";
const engine = () => import("../../lib/heavy/minify.heavy");

const SAMPLES: Record<Mode, string> = {
  js: `// Adds up a cart
export function cartTotal(items, discount = 0) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  console.log("subtotal", subtotal);
  return subtotal * (1 - discount);
}
`,
  css: `/* Card */
.card {
  color: #ffffff;
  margin: 0px 0px 0px 0px;
  padding: 16px 16px;
}
.card { background-color: #1b1f27; }
`,
  html: `<!DOCTYPE html>
<html>
  <head>
    <style>
      body { margin: 0px; }
    </style>
  </head>
  <body>
    <!-- greeting -->
    <p class="hello">
      Xin chào
    </p>
  </body>
</html>
`,
  json: `{\n  "name": "DevKit",\n  "tags": ["offline", "fast"]\n}\n`,
};

function Minify() {
  const [dropConsole, setDrop] = useSaved("dropConsole", false);
  const [keepNames, setKeep] = useSaved("keepNames", false);
  const modes = useMemo<TransformMode<Mode>[]>(() => {
    const o: MinifyOptions = { dropConsole, keepNames };
    const done = (before: string, value: string): TransformResult => ({ ok: true, value, note: savedNote(before, value) });
    return [
      { value: "js", label: "JS", run: async (s) => done(s, await (await engine()).minifyJs(s, o)), inputLang: "javascript", outputLang: "javascript", placeholder: "Paste JavaScript" },
      { value: "css", label: "CSS", run: async (s) => done(s, (await engine()).minifyCss(s)), inputLang: "css", outputLang: "css", placeholder: "Paste CSS" },
      { value: "html", label: "HTML", run: async (s) => done(s, await (await engine()).minifyHtml(s, o)), inputLang: "html", outputLang: "html", placeholder: "Paste HTML" },
      { value: "json", label: "JSON", run: async (s) => (JSON.parse(s), done(s, compactJson(s))), inputLang: "json", outputLang: "json", placeholder: "Paste JSON" },
    ];
  }, [dropConsole, keepNames]);
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLES}
      outputTitle="Minified"
      wrapByDefault
      options={
        <>
          <Toggle on={dropConsole} onToggle={() => setDrop((v) => !v)} title="Remove console.log and the like from JavaScript">
            Drop console
          </Toggle>
          <Toggle on={keepNames} onToggle={() => setKeep((v) => !v)} title="Don't shorten variable names">
            Keep names
          </Toggle>
        </>
      }
    />
  );
}

/** White space outside strings goes; numbers keep every digit. */
const compactJson = (json: string) => json.replace(/("(?:[^"\\]|\\.)*")|\s+/g, "$1");

export const tool: ToolDef = {
  id: "minify",
  name: "Minifier",
  category: "Formatters",
  description: "Shrink JavaScript, CSS, HTML and JSON",
  icon: Shrink,
  keywords: ["minify", "uglify", "terser", "compress", "javascript", "css", "html", "json", "shrink"],
  component: Minify,
};
