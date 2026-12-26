import { useMemo } from "react";
import { Terminal } from "lucide-react";
import type { ToolDef } from "../types";
import { Select, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { parseCurl } from "./parse";
import { TARGETS, generate, type Target } from "./generate";

const SAMPLE = `curl 'https://api.example.com/v1/orders?expand=items' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -H 'Content-Type: application/json' \\
  --data-raw '{"customerId": 42, "items": [{"sku": "A-1", "quantity": 2}], "note": "it'\\''s a gift"}' \\
  --compressed`;

function CurlToCode() {
  const [target, setTarget] = useSaved<Target>("target", "fetch", { valid: (v) => TARGETS.some((t) => t.value === v) });
  const modes = useMemo<TransformMode<"code">[]>(() => {
    const t = TARGETS.find((x) => x.value === target)!;
    return [
      {
        value: "code",
        label: t.label,
        run: (s) => {
          const r = parseCurl(s);
          return r.ok ? { ok: true, value: generate(r.request, target) } : r;
        },
        inputLang: "shell",
        outputLang: t.lang,
        okText: t.label,
        placeholder: "curl https://api.example.com -H 'Accept: application/json'",
      },
    ];
  }, [target]);
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLE}
      inputTitle="cURL command"
      outputTitle="Code"
      wrapByDefault
      options={
        <Select aria-label="Language" value={target} onChange={(e) => setTarget(e.target.value as Target)} className="w-48">
          {TARGETS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "curl-to-code",
  name: "cURL → Code",
  category: "Converters",
  description: "Turn a curl command into fetch, axios, Kotlin, Swift, Python or Go",
  icon: Terminal,
  keywords: ["curl", "fetch", "axios", "http", "request", "kotlin", "okhttp", "ktor", "swift", "urlsession", "python", "requests", "go", "api"],
  component: CurlToCode,
};
