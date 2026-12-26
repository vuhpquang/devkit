import { useMemo } from "react";
import { FileJson2, RefreshCw } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, Toggle, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { schemaFrom } from "./logic";

type Mode = "schema" | "data";
const SAMPLES: Record<Mode, string> = {
  schema: `[
  { "id": 1, "email": "lan@example.com", "createdAt": "2026-12-01T09:30:00Z", "score": 4.5 },
  { "id": 2, "email": "minh@example.com", "createdAt": "2026-12-04T16:05:00Z", "score": 3, "nickname": null }
]
`,
  data: `{
  "type": "array",
  "minItems": 2,
  "items": {
    "type": "object",
    "properties": {
      "id": { "type": "integer", "minimum": 1, "maximum": 9999 },
      "email": { "type": "string", "format": "email" },
      "plan": { "enum": ["free", "pro", "team"] },
      "active": { "type": "boolean" }
    },
    "required": ["id", "email", "plan"]
  }
}
`,
};

function JsonSchemaTool() {
  const [formats, setFormats] = useSaved("formats", true);
  const [optionals, setOptionals] = useSaved("optionals", true);
  const [seed, setSeed] = useSaved("seed", 1);
  const modes = useMemo<TransformMode<Mode>[]>(
    () => [
      { value: "schema", label: "JSON → Schema", run: async (s) => ({ ok: true, value: JSON.stringify(schemaFrom(s, formats), null, 2) }), inputLang: "json", outputLang: "json", okText: "Draft 2020-12", placeholder: "Paste a JSON sample", inverse: "data" },
      { value: "data", label: "Schema → Sample", run: async (s) => ({ ok: true, value: await (await import("../../lib/heavy/faker.heavy")).sampleData(JSON.parse(s), seed, optionals) }), inputLang: "json", outputLang: "json", okText: "Made-up data", placeholder: "Paste a JSON Schema", inverse: "schema" },
    ],
    [formats, optionals, seed],
  );
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLES}
      options={
        <>
          <Toggle on={formats} onToggle={() => setFormats((v) => !v)} title="Recognise dates, emails, UUIDs and links when making a schema">
            Formats
          </Toggle>
          <Toggle on={optionals} onToggle={() => setOptionals((v) => !v)} title="Fill in optional properties too when making sample data">
            Optional fields
          </Toggle>
          <Button icon={RefreshCw} label="New sample data" onClick={() => setSeed((n) => n + 1)} />
        </>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "json-schema",
  name: "JSON Schema",
  category: "Generators",
  description: "Make a schema from JSON, or sample data from a schema",
  icon: FileJson2,
  keywords: ["json", "schema", "mock", "fake", "sample", "data", "faker"],
  component: JsonSchemaTool,
};
