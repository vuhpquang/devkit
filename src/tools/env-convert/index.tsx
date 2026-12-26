import { useMemo } from "react";
import { FileCog } from "lucide-react";
import type { ToolDef } from "../types";
import { Toggle, TransformTool, type TransformMode } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { envToJson, envToYaml, jsonToEnv, yamlToEnv } from "./logic";

type Mode = "env-json" | "env-yaml" | "json-env" | "yaml-env";
const ENV = `# Server\nPORT=3000\nDATABASE_URL="postgres://app:secret@localhost:5432/shop"\nexport FEATURE_FLAGS=search,checkout\nWELCOME='Xin chào'\n`;
const SAMPLES: Record<Mode, string> = {
  "env-json": ENV,
  "env-yaml": ENV,
  "json-env": `{\n  "port": 3000,\n  "database": { "host": "localhost", "name": "shop" },\n  "flags": ["search", "checkout"]\n}\n`,
  "yaml-env": `port: 3000\ndatabase:\n  host: localhost\n  name: shop\nflags: [search, checkout]\n`,
};

function EnvConvert() {
  const [upper, setUpper] = useSaved("upper", true);
  const modes = useMemo<TransformMode<Mode>[]>(() => {
    const mode = (value: Mode, label: string, run: (s: string) => string, inputLang: "properties" | "json" | "yaml", outputLang: typeof inputLang, inverse: Mode, placeholder: string): TransformMode<Mode> => ({
      value, label, inputLang, outputLang, inverse, placeholder, okText: "Converted",
      run: (s) => {
        try {
          return { ok: true, value: run(s) };
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
      },
    });
    return [
      mode("env-json", ".env → JSON", envToJson, "properties", "json", "json-env", "PORT=3000"),
      mode("env-yaml", ".env → YAML", envToYaml, "properties", "yaml", "yaml-env", "PORT=3000"),
      mode("json-env", "JSON → .env", (s) => jsonToEnv(s, upper), "json", "properties", "env-json", '{"port": 3000}'),
      mode("yaml-env", "YAML → .env", (s) => yamlToEnv(s, upper), "yaml", "properties", "env-yaml", "port: 3000"),
    ];
  }, [upper]);
  return (
    <TransformTool
      modes={modes}
      sample={SAMPLES}
      options={
        <Toggle on={upper} onToggle={() => setUpper((v) => !v)} title="Write names in capitals when making a .env file">
          CAPITALS
        </Toggle>
      }
    />
  );
}

export const tool: ToolDef = {
  id: "env-convert",
  name: ".env Converter",
  category: "Converters",
  description: "Turn .env files into JSON or YAML, and back",
  icon: FileCog,
  keywords: ["env", "dotenv", "environment", "variables", "json", "yaml", "config"],
  component: EnvConvert,
};
