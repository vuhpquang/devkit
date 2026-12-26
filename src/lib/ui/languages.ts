import { StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { json } from "@codemirror/lang-json";
import { sql } from "@codemirror/lang-sql";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";
import { javascript } from "@codemirror/lang-javascript";

export type Lang =
  | "text" | "json" | "sql" | "xml" | "yaml" | "javascript"
  | "typescript" | "html" | "css" | "scss" | "markdown" | "python" | "java" | "kotlin" | "swift" | "go" | "rust" | "cpp" | "php"
  | "ruby" | "shell" | "dockerfile" | "toml" | "properties" | "protobuf" | "diff";

/** Names for the language menu, in its order. */
export const LANGUAGES: { value: Lang; label: string; ext: string }[] = [
  { value: "text", label: "Plain text", ext: "txt" },
  { value: "javascript", label: "JavaScript", ext: "js" },
  { value: "typescript", label: "TypeScript", ext: "ts" },
  { value: "json", label: "JSON", ext: "json" },
  { value: "html", label: "HTML", ext: "html" },
  { value: "css", label: "CSS", ext: "css" },
  { value: "scss", label: "SCSS", ext: "scss" },
  { value: "markdown", label: "Markdown", ext: "md" },
  { value: "yaml", label: "YAML", ext: "yaml" },
  { value: "xml", label: "XML", ext: "xml" },
  { value: "sql", label: "SQL", ext: "sql" },
  { value: "kotlin", label: "Kotlin", ext: "kt" },
  { value: "swift", label: "Swift", ext: "swift" },
  { value: "java", label: "Java", ext: "java" },
  { value: "python", label: "Python", ext: "py" },
  { value: "go", label: "Go", ext: "go" },
  { value: "rust", label: "Rust", ext: "rs" },
  { value: "cpp", label: "C / C++", ext: "cpp" },
  { value: "php", label: "PHP", ext: "php" },
  { value: "ruby", label: "Ruby", ext: "rb" },
  { value: "shell", label: "Shell", ext: "sh" },
  { value: "dockerfile", label: "Dockerfile", ext: "dockerfile" },
  { value: "toml", label: "TOML", ext: "toml" },
  { value: "properties", label: ".env / INI", ext: "env" },
  { value: "protobuf", label: "Protobuf", ext: "proto" },
  { value: "diff", label: "Diff", ext: "diff" },
];

const stream = (p: StreamParser<unknown>): Extension => StreamLanguage.define(p);

/** Highlighting for a language. The common ones are there at once; the others load on first use. */
export function loadLanguage(lang: Lang): Extension | Promise<Extension> {
  switch (lang) {
    case "json":
      return json();
    case "sql":
      return sql();
    case "xml":
      return xml();
    case "yaml":
      return yaml();
    case "javascript":
      return javascript({ jsx: true });
    case "typescript":
      return javascript({ jsx: true, typescript: true });
    case "html":
      return import("@codemirror/lang-html").then((m) => m.html());
    case "css":
      return import("@codemirror/lang-css").then((m) => m.css());
    case "scss":
      return import("@codemirror/legacy-modes/mode/css").then((m) => stream(m.sCSS));
    case "markdown":
      return import("@codemirror/lang-markdown").then((m) => m.markdown());
    case "python":
      return import("@codemirror/lang-python").then((m) => m.python());
    case "java":
      return import("@codemirror/lang-java").then((m) => m.java());
    case "go":
      return import("@codemirror/lang-go").then((m) => m.go());
    case "rust":
      return import("@codemirror/lang-rust").then((m) => m.rust());
    case "cpp":
      return import("@codemirror/lang-cpp").then((m) => m.cpp());
    case "php":
      return import("@codemirror/lang-php").then((m) => m.php());
    case "kotlin":
      return import("@codemirror/legacy-modes/mode/clike").then((m) => stream(m.kotlin));
    case "swift":
      return import("@codemirror/legacy-modes/mode/swift").then((m) => stream(m.swift));
    case "ruby":
      return import("@codemirror/legacy-modes/mode/ruby").then((m) => stream(m.ruby));
    case "shell":
      return import("@codemirror/legacy-modes/mode/shell").then((m) => stream(m.shell));
    case "dockerfile":
      return import("@codemirror/legacy-modes/mode/dockerfile").then((m) => stream(m.dockerFile));
    case "toml":
      return import("@codemirror/legacy-modes/mode/toml").then((m) => stream(m.toml));
    case "properties":
      return import("@codemirror/legacy-modes/mode/properties").then((m) => stream(m.properties));
    case "protobuf":
      return import("@codemirror/legacy-modes/mode/protobuf").then((m) => stream(m.protobuf));
    case "diff":
      return import("@codemirror/legacy-modes/mode/diff").then((m) => stream(m.diff));
    default:
      return [];
  }
}

/** The language of a file name, or null. */
export function languageOfFile(name: string): Lang | null {
  const base = name.split(/[/\\]/).pop()!.toLowerCase();
  if (/^dockerfile|\.dockerfile$/.test(base)) return "dockerfile";
  if (/^\.env/.test(base)) return "properties";
  const ext = /\.([^.]+)$/.exec(base)?.[1] ?? "";
  const more: Record<string, Lang> = {
    mjs: "javascript", cjs: "javascript", jsx: "javascript", tsx: "typescript", mts: "typescript", cts: "typescript",
    htm: "html", vue: "html", svelte: "html", yml: "yaml", svg: "xml", plist: "xml", markdown: "markdown", kts: "kotlin",
    c: "cpp", h: "cpp", hpp: "cpp", cc: "cpp", bash: "shell", zsh: "shell", ini: "properties", conf: "properties", properties: "properties",
    patch: "diff", jsonc: "json", webmanifest: "json", less: "css", log: "text",
  };
  return more[ext] ?? LANGUAGES.find((l) => l.ext === ext)?.value ?? null;
}
