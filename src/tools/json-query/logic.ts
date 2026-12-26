import { JSONPath } from "jsonpath-plus";

export type Engine = "jq" | "jsonpath";
export type Output = "pretty" | "compact" | "raw";

export const SAMPLE = `{
  "store": "Hội An",
  "books": [
    { "title": "Kotlin in Action", "price": 39.5, "tags": ["kotlin", "jvm"] },
    { "title": "Eloquent JavaScript", "price": 25, "tags": ["js"] },
    { "title": "The Swift Book", "price": 0, "tags": ["swift", "free"] }
  ]
}`;

export const EXAMPLES: Record<Engine, { query: string; label: string }[]> = {
  jq: [
    { query: ".books[].title", label: "One field of every item" },
    { query: ".books | map(select(.price > 20))", label: "Filter a list" },
    { query: ".books | sort_by(.price) | .[0]", label: "Smallest" },
    { query: "[.books[] | {title, cheap: (.price < 30)}]", label: "New objects" },
    { query: "[.books[].tags[]] | unique", label: "Unique values" },
    { query: ".books | map(.price) | add / length", label: "Average" },
    { query: ".books[] | [.title, .price] | @csv", label: "CSV rows (use Raw)" },
    { query: "paths(scalars) | map(tostring) | join(\".\")", label: "Every path" },
  ],
  jsonpath: [
    { query: "$.books[*].title", label: "One field of every item" },
    { query: "$.books[?(@.price > 20)]", label: "Filter a list" },
    { query: "$..tags[*]", label: "Search at any depth" },
    { query: "$.books[-1:]", label: "Last item" },
    { query: "$.books[0,2].title", label: "Chosen items" },
  ],
};

/** jq's message without its preamble. */
export const jqError = (m: string) =>
  m
    .replace(/^Non-zero exit code: \d+\s*/, "")
    .replace(/\(Unix shell quoting issues\?\) /, "")
    .replace(/\njq: \d+ compile errors?\s*$/, "")
    .replace(/^jq: error( \(at [^)]*\))?:\s*/, "")
    .trim();

export async function query(engine: Engine, json: string, q: string, output: Output): Promise<string> {
  if (engine === "jq") {
    JSON.parse(json); // a clearer message than jq's
    const { runJq } = await import("../../lib/heavy/jq.heavy");
    try {
      return await runJq(json, q || ".", output === "compact" ? ["-c"] : output === "raw" ? ["-r"] : []);
    } catch (e) {
      throw new Error(jqError((e as Error).message));
    }
  }
  const found = JSONPath({ path: q || "$", json: JSON.parse(json) as object, eval: "safe", wrap: true }) as unknown[];
  if (output === "raw") return found.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join("\n");
  return JSON.stringify(found, null, output === "pretty" ? 2 : undefined);
}
