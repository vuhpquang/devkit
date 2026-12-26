import { dump, load } from "js-yaml";

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t" };

/** Reads a .env file like dotenv: `export`, quotes, values over several lines, comments. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const line = /^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*(?:=|:[ \t])[ \t]*(?:"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'|`([^`]*)`|([^\n]*))[^\n]*$/gm;
  for (const m of text.replace(/\r\n?/g, "\n").matchAll(line)) {
    const [, key, double, single, tick, bare] = m;
    out[key] = double !== undefined ? double.replace(/\\([\s\S])/g, (all, c: string) => ESCAPES[c] ?? (c === '"' || c === "\\" || c === "$" ? c : all)) : (single ?? tick ?? bare.replace(/(^|\s+)#.*$/, "").trim());
  }
  return out;
}

function envValue(v: string): string {
  if (v === "") return "";
  if (/^[\w./:@%+,=?&~-]+$/.test(v)) return v;
  if (!v.includes("'") && !/[\n\r]/.test(v)) return `'${v}'`;
  return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r")}"`;
}

/** Nested values become `PARENT_CHILD`; lists of plain values are joined with commas. */
export function flatten(v: unknown, prefix = ""): [string, string][] {
  if (v === null || v === undefined) return [[prefix, ""]];
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== "object")) return [[prefix, v.join(",")]];
  if (v instanceof Date) return [[prefix, v.toISOString()]];
  if (typeof v !== "object") return [[prefix, String(v)]];
  return Object.entries(v).flatMap(([k, x]) => flatten(x, prefix ? `${prefix}_${k}` : k));
}

export function toEnv(v: unknown, upper: boolean): string {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("This needs names with values, like { \"PORT\": 3000 }.");
  return flatten(v)
    .map(([k, x]) => [k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_").replace(/^(\d)/, "_$1"), x])
    .map(([k, x]) => `${upper ? k.toUpperCase() : k}=${envValue(x)}\n`)
    .join("");
}

export const envToJson = (s: string) => `${JSON.stringify(parseEnv(s), null, 2)}\n`;
export const envToYaml = (s: string) => dump(parseEnv(s), { lineWidth: -1 });
export const jsonToEnv = (s: string, upper: boolean) => toEnv(JSON.parse(s), upper);
export const yamlToEnv = (s: string, upper: boolean) => toEnv(load(s), upper);
