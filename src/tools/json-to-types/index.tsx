import { useMemo } from "react";
import { Braces } from "lucide-react";
import type { ToolDef } from "../types";
import { Select, TextInput, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { TARGETS, toTypes, type Target } from "./logic";

const SAMPLE = `{
  "id": 42,
  "name": "Lan",
  "email": null,
  "tags": ["admin", "beta"],
  "address": { "city": "Đà Nẵng", "zip": "550000" },
  "orders": [
    { "id": 1, "total": 19.5, "note": "gift" },
    { "id": 2, "total": 7 }
  ]
}`;

function JsonToTypes() {
  const [target, setTarget] = useSaved<Target>("target", "typescript", { valid: (v) => TARGETS.some((t) => t.value === v) });
  const [name, setName] = useSaved("name", "Root");
  const modes = useMemo<TransformMode<"types">[]>(() => {
    const t = TARGETS.find((x) => x.value === target)!;
    return [{ value: "types", label: t.label, run: (s) => toTypes(s, target, name), inputLang: "json", outputLang: t.lang, okText: `${t.label} types`, placeholder: '{"id": 1, "name": "Lan"}' }];
  }, [target, name]);
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLE}
      inputTitle="JSON"
      outputTitle="Types"
      options={
        <>
          <Select aria-label="Language" value={target} onChange={(e) => setTarget(e.target.value as Target)} className="w-36">
            {TARGETS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <TextInput aria-label="Type name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Type name" mono className="w-36" />
        </>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "json-to-types",
  name: "JSON → Types",
  category: "Converters",
  description: "TypeScript, Zod, Kotlin, Swift and other types from a JSON sample",
  icon: Braces,
  keywords: ["json", "types", "typescript", "interface", "kotlin", "swift", "zod", "data class", "struct", "java", "go", "rust", "python", "codable", "quicktype"],
  component: JsonToTypes,
};
