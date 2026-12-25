import { diffArrays } from "diff";
import type { Block } from "./model";

export type SegKind = "same" | "diff" | "field" | "blank";
/** A stretch of a paragraph as shown: plain, different, a matched placeholder, or the gap where one is missing. */
export interface Seg {
  kind: SegKind;
  text: string;
  bold: boolean;
  /** For a placeholder: what the other side has there. */
  other?: string;
}

export interface Side {
  marker: string;
  markerDiffers: boolean;
  segs: Seg[];
}

export type ChangeKind = "edited" | "placeholder" | "left" | "right";

export interface Row {
  left: Side | null;
  right: Side | null;
  heading: boolean;
  center: boolean;
  indent: number;
  change: ChangeKind | null;
}

export interface Change {
  /** Index into `rows`. */
  row: number;
  kind: ChangeKind;
  /** The heading it sits under, and its own number. */
  where: string;
  before: string;
  after: string;
}

export interface Comparison {
  rows: Row[];
  changes: Change[];
  /** Placeholders matched with one on the other side. */
  fields: number;
}

interface Token {
  /** What is compared; FIELD for every placeholder. */
  key: string;
  start: number;
  end: number;
}

const FIELD = "\u0000field";
const BRACKETED = String.raw`\[\s*(?:[xX]+|[.…_●•\s]*)\s*\]`;
const TOKEN = new RegExp(
  String.raw`(\$\{[^}]*\}|\{\{[^}]*\}\}|${BRACKETED}|[.…_]*(?:…|\.\.|__)[.…_]*)(\.?)|[\p{L}\p{N}\p{M}_]+|[^\s]`,
  "gu",
);

const QUOTES: Record<string, string> = { "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "−": "-", "‑": "-" };

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index;
    // A full stop glued to a placeholder isn't compared: it can't be told from the dots of "……….".
    if (m[1]) out.push({ key: FIELD, start, end: start + m[1].length });
    else out.push({ key: QUOTES[m[0]] ?? m[0], start, end: start + m[0].length });
  }
  return out;
}

const keyOf = (tokens: Token[]) => tokens.map((t) => t.key).join(" ");

/** Shared words whatever their case, 0–1 (Dice). Placeholders and punctuation count little, so two "Name: ……" lines aren't twins. */
function similarity(a: Map<string, number>, b: Map<string, number>): number {
  let shared = 0;
  let total = 0;
  const weight = (k: string) => (k === FIELD || !/[\p{L}\p{N}]/u.test(k) ? 0.2 : 1);
  for (const [k, n] of a) {
    total += n * weight(k);
    shared += Math.min(n, b.get(k) ?? 0) * weight(k);
  }
  for (const [k, n] of b) total += n * weight(k);
  return total ? (2 * shared) / total : 0;
}

const bag = (tokens: Token[]) => {
  const m = new Map<string, number>();
  for (const t of tokens) {
    const k = t.key.toLowerCase();
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
};

const PAIR_FROM = 0.45;
const GAP_CELLS = 1_000_000;

/** Pairs the paragraphs of a stretch without exact matches: the best total similarity, order kept. */
function alignGap(a: Token[][], b: Token[][]): [number | null, number | null][] {
  const n = a.length;
  const m = b.length;
  const out: [number | null, number | null][] = [];
  if (!n || !m || n * m > GAP_CELLS) {
    for (let i = 0; i < n; i++) out.push([i, null]);
    for (let j = 0; j < m; j++) out.push([null, j]);
    return out;
  }
  const A = a.map(bag);
  const B = b.map(bag);
  const w = m + 1;
  const best = new Float64Array((n + 1) * w);
  const sim = new Float64Array(n * m);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const s = similarity(A[i], B[j]);
      sim[i * m + j] = s;
      best[i * w + j] = Math.max(best[(i + 1) * w + j], best[i * w + j + 1], s >= PAIR_FROM ? s + best[(i + 1) * w + j + 1] : 0);
    }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const s = sim[i * m + j];
    if (s >= PAIR_FROM && best[i * w + j] === s + best[(i + 1) * w + j + 1]) out.push([i++, j++]);
    else if (best[i * w + j] === best[(i + 1) * w + j]) out.push([i++, null]);
    else out.push([null, j++]);
  }
  while (i < n) out.push([i++, null]);
  while (j < m) out.push([null, j++]);
  return out;
}

/** Which paragraph faces which: exact matches anchor the documents, the rest is paired by similarity. */
export function align(a: Token[][], b: Token[][]): [number | null, number | null][] {
  const out: [number | null, number | null][] = [];
  let i = 0;
  let j = 0;
  let gapA = 0;
  let gapB = 0;
  const closeGap = () => {
    const from = [i - gapA, j - gapB];
    for (const [x, y] of alignGap(a.slice(from[0], i), b.slice(from[1], j))) out.push([x === null ? null : from[0] + x, y === null ? null : from[1] + y]);
    gapA = gapB = 0;
  };
  for (const part of diffArrays(a.map(keyOf), b.map(keyOf))) {
    const n = part.value.length;
    if (part.removed) {
      i += n;
      gapA += n;
    } else if (part.added) {
      j += n;
      gapB += n;
    } else {
      closeGap();
      for (let k = 0; k < n; k++) out.push([i++, j++]);
    }
  }
  closeGap();
  return out;
}

interface Mark {
  start: number;
  end: number;
  kind: Exclude<SegKind, "same">;
  other?: string;
}

/** Splits a paragraph at its marks and its bold ranges. */
function segments(block: Block, marks: Mark[]): Seg[] {
  const { text } = block;
  const cuts = new Set([0, text.length]);
  for (const m of marks) cuts.add(m.start).add(m.end);
  for (const [s, e] of block.bold) cuts.add(s).add(e);
  const at = [...cuts].sort((x, y) => x - y);
  const out: Seg[] = [];
  const blanks = marks.filter((m) => m.kind === "blank");
  const addBlank = (p: number) => blanks.filter((m) => m.start === p).forEach((m) => out.push({ kind: "blank", text: "", bold: false, other: m.other }));
  for (let k = 0; k < at.length - 1; k++) {
    const [s, e] = [at[k], at[k + 1]];
    addBlank(s);
    const m = marks.find((x) => x.kind !== "blank" && x.start <= s && x.end >= e);
    out.push({ kind: m?.kind ?? "same", text: text.slice(s, e), bold: block.bold.some(([x, y]) => x <= s && y >= e), ...(m?.other ? { other: m.other } : {}) });
  }
  addBlank(text.length);
  return out;
}

const span = (text: string, t: Token[]) => (t.length ? text.slice(t[0].start, t[t.length - 1].end) : "");

interface Hunk {
  a: Token[];
  b: Token[];
}

/** Word-by-word differences inside a pair of paragraphs. */
function diffPair(left: Block, right: Block, ta: Token[], tb: Token[]) {
  const marks = { a: [] as Mark[], b: [] as Mark[] };
  const hunks: (Hunk & { missing: boolean })[] = [];
  let fields = 0;
  let i = 0;
  let j = 0;
  let open: Hunk = { a: [], b: [] };

  const matched = (a: Token[], b: Token[]) => {
    fields++;
    marks.a.push({ start: a[0].start, end: a[a.length - 1].end, kind: "field", other: span(right.text, b) });
    marks.b.push({ start: b[0].start, end: b[b.length - 1].end, kind: "field", other: span(left.text, a) });
  };
  const close = () => {
    const { a, b } = open;
    open = { a: [], b: [] };
    if (!a.length && !b.length) return;
    const isField = (t: Token) => t.key === FIELD;
    // "ngày x" standing for a value: a lone x facing a placeholder.
    const stands = (t: Token[]) => t.length > 0 && (t.every(isField) || (t.length === 1 && /^x+$/i.test(t[0].key)));
    if (stands(a) && stands(b) && (a.some(isField) || b.some(isField))) return matched(a, b);

    const only = a.length ? a : b;
    const missing = (!a.length || !b.length) && only.every(isField);
    // "${first} ${last}" facing one dotted line: the line stands for both.
    const [ma, mb] = [marks.a[marks.a.length - 1], marks.b[marks.b.length - 1]];
    const [mine, theirs] = a.length ? [ma, mb] : [mb, ma];
    const own = a.length ? left.text : right.text;
    if (missing && mine?.kind === "field" && theirs.kind === "field" && /^[.…_]+$/.test(mine.other ?? "") && !own.slice(mine.end, only[0].start).trim()) {
      mine.end = only[only.length - 1].end;
      theirs.other = own.slice(mine.start, mine.end);
      return;
    }
    const put = (own: Token[], ownMarks: Mark[], otherText: string, at: number) => {
      if (own.length) ownMarks.push({ start: own[0].start, end: own[own.length - 1].end, kind: "diff" });
      else if (missing) ownMarks.push({ start: at, end: at, kind: "blank", other: otherText });
    };
    put(a, marks.a, span(right.text, b), ta[i]?.start ?? left.text.length);
    put(b, marks.b, span(left.text, a), tb[j]?.start ?? right.text.length);
    hunks.push({ a, b, missing });
  };

  for (const part of diffArrays(ta.map((t) => t.key), tb.map((t) => t.key))) {
    const n = part.value.length;
    if (part.removed) {
      open.a.push(...ta.slice(i, i + n));
      i += n;
    } else if (part.added) {
      open.b.push(...tb.slice(j, j + n));
      j += n;
    } else {
      close();
      for (let k = 0; k < n; k++, i++, j++) if (ta[i].key === FIELD) matched([ta[i]], [tb[j]]);
    }
  }
  close();
  return { marks, hunks, fields };
}

const normalMarker = (m: string) => m.replace(/[().\s]/g, "").toLowerCase();
const isBullet = (m: string) => !/[\p{L}\p{N}]/u.test(m);

/** Only two typed numbers are compared: automatic ones and bullets are a matter of style. */
function markersDiffer(a: Block, b: Block): boolean {
  if (a.auto || b.auto || !a.marker || !b.marker || isBullet(a.marker) || isBullet(b.marker)) return false;
  return normalMarker(a.marker) !== normalMarker(b.marker);
}

export function compare(left: Block[], right: Block[]): Comparison {
  const ta = left.map((b) => tokenize(b.text));
  const tb = right.map((b) => tokenize(b.text));
  const rows: Row[] = [];
  const changes: Change[] = [];
  let fields = 0;
  let section = "";

  for (const [i, j] of align(ta, tb)) {
    const a = i === null ? null : left[i];
    const b = j === null ? null : right[j];
    const shown = (b ?? a)!;
    const row: Row = {
      left: null,
      right: null,
      heading: !!(a?.heading || b?.heading),
      center: !!(a?.center || b?.center),
      indent: Math.max(a?.indent ?? 0, b?.indent ?? 0),
      change: null,
    };
    let before = "";
    let after = "";
    if (a && b) {
      const d = diffPair(a, b, ta[i!], tb[j!]);
      const marker = markersDiffer(a, b);
      fields += d.fields;
      row.left = { marker: a.marker, markerDiffers: marker, segs: segments(a, d.marks.a) };
      row.right = { marker: b.marker, markerDiffers: marker, segs: segments(b, d.marks.b) };
      if (d.hunks.length || marker) {
        row.change = !marker && d.hunks.every((h) => h.missing) ? "placeholder" : "edited";
        const parts = (side: "a" | "b", text: string, m: string) => [marker ? m : "", ...d.hunks.map((h) => span(text, h[side]))].filter(Boolean).join(" … ");
        before = parts("a", a.text, a.marker);
        after = parts("b", b.text, b.marker);
      }
    } else if (a) {
      row.left = { marker: a.marker, markerDiffers: false, segs: segments(a, [{ start: 0, end: a.text.length, kind: "diff" }]) };
      row.change = "left";
      before = a.text;
    } else if (b) {
      row.right = { marker: b.marker, markerDiffers: false, segs: segments(b, [{ start: 0, end: b.text.length, kind: "diff" }]) };
      row.change = "right";
      after = b.text;
    }
    // Contracts often set their headings as plain bold capitals.
    const isHeading = row.heading || (!shown.marker && shown.text.length < 120 && shown.text === shown.text.toUpperCase() && /\p{L}{2}/u.test(shown.text) && shown.bold.length > 0);
    if (isHeading) {
      row.heading = true;
      section = [shown.marker, shown.text].filter(Boolean).join(" ");
    }
    if (row.change) {
      const number = isHeading || isBullet(shown.marker) ? "" : shown.marker;
      changes.push({ row: rows.length, kind: row.change, where: [section, number].filter(Boolean).join(" · "), before, after });
    }
    rows.push(row);
  }
  return { rows, changes, fields };
}
