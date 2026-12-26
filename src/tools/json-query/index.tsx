import { useDeferredValue } from "react";
import { FileText, Filter } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, Segmented, Select, Split, TextInput, ToolBar, ToolPage, type Status } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { EXAMPLES, SAMPLE, query, type Engine, type Output } from "./logic";

function JsonQuery() {
  const handoff = useHandoffText();
  const [engine, setEngine] = useSaved<Engine>("engine", "jq", { valid: (v) => v === "jq" || v === "jsonpath" });
  const [json, setJson] = useSaved("input", "", { prefer: handoff?.text });
  const [jq, setJq] = useSaved("jq", ".");
  const [path, setPath] = useSaved("jsonpath", "$");
  const [output, setOutput] = useSaved<Output>("output", "pretty", { valid: (v) => v === "pretty" || v === "compact" || v === "raw" });
  const text = engine === "jq" ? jq : path;
  const setText = engine === "jq" ? setJq : setPath;
  const deferred = useDeferredValue(json);
  const r = useAsync(() => (deferred.trim() ? query(engine, deferred, text, output) : null), [engine, deferred, text, output], 150);

  const status: Status = r.error
    ? { kind: "error", text: r.error.replace(/\s*\n\s*/g, " ") }
    : r.value !== null
      ? { kind: "ok", text: engine === "jq" ? "jq" : "JSONPath: a list of everything that matches" }
      : { kind: "idle", text: r.busy ? "Loading jq…" : "Paste JSON on the left" };

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button
            size="sm"
            variant="ghost"
            icon={FileText}
            onClick={() => {
              setJson(SAMPLE);
              setText(EXAMPLES[engine][0].query);
            }}
          >
            Sample
          </Button>
        }
      >
        <Segmented<Engine>
          label="Query language"
          value={engine}
          onChange={setEngine}
          options={[
            { value: "jq", label: "jq" },
            { value: "jsonpath", label: "JSONPath" },
          ]}
        />
        <TextInput
          aria-label="Query"
          mono
          icon={Filter}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={engine === "jq" ? ".items[] | select(.price > 10)" : "$.items[?(@.price > 10)]"}
          className="flex-1 min-w-52"
        />
        <Select aria-label="Example query" value="" onChange={(e) => e.target.value && setText(e.target.value)} className="w-32">
          <option value="">Examples…</option>
          {EXAMPLES[engine].map((x) => (
            <option key={x.query} value={x.query}>
              {x.label}: {x.query}
            </option>
          ))}
        </Select>
        <Segmented<Output>
          label="Output"
          size="sm"
          value={output}
          onChange={setOutput}
          options={[
            { value: "pretty", label: "Pretty" },
            { value: "compact", label: "Compact" },
            { value: "raw", label: "Raw", hint: "Text without quotes" },
          ]}
        />
      </ToolBar>
      <Split>
        <EditorPane title="JSON" value={json} onChange={setJson} lang="json" placeholder='{"items": []}' autoFocus />
        <EditorPane title="Result" value={r.value ?? ""} readOnly lang={output === "raw" ? "text" : "json"} status={status} />
      </Split>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "json-query",
  name: "jq / JSONPath",
  category: "Formatters",
  description: "Filter and reshape JSON with jq or JSONPath",
  icon: Filter,
  keywords: ["jq", "jsonpath", "json", "query", "filter", "select", "extract"],
  component: JsonQuery,
};
