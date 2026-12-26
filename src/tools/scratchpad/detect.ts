import type { Lang } from "../../lib/ui";

/** Guesses the language of pasted text. Cheap checks on the first 20,000 characters; "text" when nothing is sure. */
export function detectLanguage(raw: string): Lang {
  const s = raw.slice(0, 20_000).trim();
  if (s.length < 3) return "text";
  const has = (re: RegExp) => re.test(s);
  const count = (re: RegExp) => (s.match(re) ?? []).length;

  if (/^[{[]/.test(s)) {
    try {
      if (raw.length <= 2_000_000) {
        JSON.parse(raw);
        return "json";
      }
    } catch {
      if (/^\{\s*"[^"]*"\s*:/.test(s) || /^\[\s*[{"\d]/.test(s)) return "json";
    }
  }
  if (/^#!.*\b(bash|sh|zsh)\b/.test(s)) return "shell";
  if (/^#!.*python/.test(s)) return "python";
  if (/^<\?php/.test(s)) return "php";
  if (/^<\?xml/.test(s) || /^<svg[\s>]/i.test(s)) return "xml";
  if (/^<!doctype html/i.test(s) || (/^</.test(s) && has(/<(html|head|body|div|span|p|a|ul|table|script|button|img|section|form|input|h[1-6])[\s>/]/i))) return "html";
  if (/^<[\w:-]+[\s>]/.test(s) && />$/.test(s)) return "xml";
  if (has(/^(diff --git|--- .+\n\+\+\+ )/m)) return "diff";
  if (/^(FROM|ARG)\s+\S+/.test(s) && has(/^(RUN|CMD|COPY|ENTRYPOINT|WORKDIR)\s/m)) return "dockerfile";
  if (/^\s*(--.*\n\s*)*(select|insert\s+into|update|delete\s+from|create\s+(or\s+replace\s+)?(table|index|view|database|function)|alter\s+table|drop\s+table|with\s+\w+\s+as)\b/i.test(s)) return "sql";
  if (/^syntax\s*=\s*"proto/.test(s) || (has(/^message\s+\w+\s*\{/m) && has(/=\s*\d+\s*;/))) return "protobuf";

  if (has(/^package\s+\w+\s*$/m) && has(/^func\s|^import\s*[("]/m)) return "go";
  if (has(/^\s*(pub\s+)?fn\s+\w+.*[{]?\s*$/m) && has(/\blet\s+(mut\s+)?\w|->|::|&str|println!/)) return "rust";
  if (has(/^\s*#include\s*[<"]/m)) return "cpp";
  if (has(/^\s*(suspend\s+|private\s+|override\s+|internal\s+)*fun\s+(<[^>]+>\s*)?[\w.]+\s*\(/m) || (has(/\bval\s+\w+(\s*:\s*\w+)?\s*=/) && !has(/;\s*$/m))) return "kotlin";
  if (has(/^\s*import\s+(SwiftUI|UIKit|Foundation|AppKit|Combine)\b/m) || (has(/\bfunc\s+\w+\s*[(<]/) && has(/\b(let|var|guard)\s/))) return "swift";
  if (has(/\b(public|private|protected)\s+(static\s+)?(final\s+)?(class|interface|enum|void|[A-Z]\w*(<.*>)?)\s+\w+/) && has(/;\s*$/m)) return "java";
  if (has(/^\s*(def\s+\w+\(.*\).*:|class\s+\w+.*:|from\s+[\w.]+\s+import\s|elif\s.*:)\s*(#.*)?$/m)) return "python";
  if (has(/^\s*(def\s+\w+|require\s+['"]|module\s+[A-Z])/m) && has(/^\s*end\s*$/m)) return "ruby";

  const js = count(/\b(const|let|var|function|return|import|export|await|async|=>|typeof|new)\b|=>/g);
  if (js >= 2 && has(/[;{}()=]/)) {
    const ts = has(/^\s*(export\s+)?(interface|type|enum|declare|namespace)\s+\w+/m) || has(/[\w)\]?]\s*:\s*(string|number|boolean|void|any|unknown|never|Promise<|Array<|Record<|[A-Z]\w*(\[\]|[,)=;\s]))/);
    return ts ? "typescript" : "javascript";
  }
  if (has(/^\s*(export\s+)?(interface|type)\s+\w+/m) && has(/[{=]/)) return "typescript";
  if (has(/^\s*(\$[\w-]+\s*:|@mixin\s|@include\s|@use\s)/m) && has(/[{;]/)) return "scss";
  if (has(/^[^{}\n]*[\w)\]*]\s*\{[^{}]*[\w-]+\s*:\s*[^;{}]+;?[^{}]*\}/m) && !has(/\bfunction\b/)) return "css";
  if (has(/^\[[\w.-]+\]\s*$/m) && has(/^\s*[\w.-]+\s*=\s*("|\d|true|false|\[)/m)) return "toml";
  if (s.split("\n").every((l) => /^\s*(#.*|(export\s+)?[A-Za-z_][\w.]*\s*=.*)?$/.test(l)) && has(/=/)) return "properties";
  if (has(/^(curl|npm|git|cd|ls|sudo|docker|brew|export|echo|mkdir|npx|yarn|kubectl)\s/m) && count(/^(curl|npm|git|cd|ls|sudo|docker|brew|export|echo|mkdir|npx|yarn|kubectl)\s/gm) * 3 >= s.split("\n").length) return "shell";
  if (has(/^#{1,6}\s+\S/m) || has(/^\s*[-*]\s+\[[ x]\]/m) || has(/^```/m) || (has(/\]\(https?:/) && has(/\n/))) return "markdown";
  const lines = s.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));
  if (lines.length >= 2 && lines.filter((l) => /^\s*(-\s+)?[\w."'/-]+\s*:(\s+\S.*)?$|^\s*-\s+\S/.test(l)).length / lines.length > 0.85) return "yaml";
  return "text";
}
