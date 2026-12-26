import { formatBytes } from "./image";

const size = (s: string) => new TextEncoder().encode(s).length;

/** "2.4 KB → 1.1 KB (54% smaller)" for two texts. */
export function savedNote(before: string, after: string): string {
  const a = size(before);
  const b = size(after);
  const pct = a ? Math.round((1 - b / a) * 100) : 0;
  return `${formatBytes(a)} → ${formatBytes(b)}${pct > 0 ? ` (${pct}% smaller)` : pct < 0 ? ` (${-pct}% larger)` : ""}`;
}
