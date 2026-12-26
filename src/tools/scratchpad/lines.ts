/** Line operations on the selected lines, or on the whole text. Pure. */
export interface LineOp {
  id: string;
  label: string;
  run: (lines: string[]) => string[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "variant" });

export const LINE_OPS: LineOp[] = [
  { id: "sort", label: "Sort A → Z", run: (l) => [...l].sort(collator.compare) },
  { id: "sort-desc", label: "Sort Z → A", run: (l) => [...l].sort((a, b) => collator.compare(b, a)) },
  { id: "reverse", label: "Reverse order", run: (l) => [...l].reverse() },
  { id: "unique", label: "Remove duplicates", run: (l) => [...new Set(l)] },
  { id: "no-empty", label: "Remove empty lines", run: (l) => l.filter((x) => x.trim()) },
  { id: "trim-end", label: "Trim trailing spaces", run: (l) => l.map((x) => x.replace(/[ \t\r]+$/, "")) },
  { id: "trim", label: "Trim both sides", run: (l) => l.map((x) => x.trim()) },
  { id: "join", label: "Join into one line", run: (l) => [l.map((x) => x.trim()).filter(Boolean).join(" ")] },
];

/** Applies an operation; a final newline stays where it is instead of being sorted to the top. */
export function applyLineOp(op: LineOp, text: string): string {
  const end = text.endsWith("\n") ? "\n" : "";
  return op.run((end ? text.slice(0, -1) : text).split("\n")).join("\n") + end;
}
