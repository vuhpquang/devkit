import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { loadLanguage, type Lang } from "../../lib/ui/languages";

/** Draws code as a picture. Its colours are the picture's own, the same whatever DevKit's appearance is. */

type Role = "key" | "string" | "number" | "keyword" | "comment" | "tag" | "punct" | "fn";
export interface Theme {
  label: string;
  bg: string;
  text: string;
  faint: string;
  roles: Record<Role, string>;
}

export const THEMES = {
  dark: { label: "Dark", bg: "#1b1f27", text: "#d8dce5", faint: "#646c7a", roles: { key: "#8fc7ff", string: "#a5d68c", number: "#f2b266", keyword: "#d8a0f0", comment: "#7b8494", tag: "#f08c8c", punct: "#a4acb9", fn: "#f5c96a" } },
  light: { label: "Light", bg: "#ffffff", text: "#2a2e37", faint: "#a2a8b3", roles: { key: "#1c62ad", string: "#2f7a3d", number: "#a85a08", keyword: "#8a2fae", comment: "#7d8592", tag: "#b83232", punct: "#5d6573", fn: "#8a6100" } },
  paper: { label: "Paper", bg: "#fbf5e6", text: "#3d3a32", faint: "#b5ab93", roles: { key: "#28627e", string: "#5c7a1f", number: "#a8501c", keyword: "#9a3b55", comment: "#978d76", tag: "#a83a2a", punct: "#77705f", fn: "#7a5a12" } },
} as const satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;

const roles = tagHighlighter([
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], class: "fn" },
  { tag: [t.propertyName, t.attributeName, t.definition(t.propertyName)], class: "key" },
  { tag: [t.string, t.special(t.string), t.attributeValue, t.regexp], class: "string" },
  { tag: [t.number, t.bool, t.null, t.atom, t.color, t.unit], class: "number" },
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword, t.typeName, t.className], class: "keyword" },
  { tag: [t.comment, t.lineComment, t.blockComment], class: "comment" },
  { tag: [t.tagName, t.angleBracket, t.heading], class: "tag" },
  { tag: [t.punctuation, t.separator, t.bracket, t.squareBracket, t.brace, t.operator], class: "punct" },
]);

export type Piece = { text: string; role: Role | null };

/** The code as lines of coloured pieces, tabs as spaces. */
export async function pieces(code: string, lang: Lang, tab = 4): Promise<Piece[][]> {
  const text = code.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
  const state = EditorState.create({ doc: text, extensions: [await loadLanguage(lang)] });
  const tree = ensureSyntaxTree(state, text.length, 3000);
  const marks: { from: number; to: number; role: Role }[] = [];
  if (tree) highlightTree(tree, roles, (from, to, cls) => marks.push({ from, to, role: cls.split(" ")[0] as Role }));
  const lines: Piece[][] = [[]];
  const add = (s: string, role: Role | null) =>
    s.split("\n").forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part.replace(/\t/g, " ".repeat(tab)), role });
    });
  let at = 0;
  for (const m of marks) {
    if (m.from > at) add(text.slice(at, m.from), null);
    add(text.slice(m.from, m.to), m.role);
    at = m.to;
  }
  add(text.slice(at), null);
  return lines;
}

export interface Look {
  theme: ThemeId;
  /** null = transparent. */
  background: string | null;
  padding: number;
  fontSize: number;
  numbers: boolean;
  title: string;
  buttons: boolean;
}

/** More than this on a side and browsers give back an empty canvas. */
const MAX_SIDE = 16_000;

export function draw(canvas: HTMLCanvasElement, lines: Piece[][], look: Look, scale: number): { width: number; height: number } {
  const theme: Theme = THEMES[look.theme];
  const g = canvas.getContext("2d")!;
  const font = `${look.fontSize}px ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace`;
  g.font = font;
  const lineHeight = Math.round(look.fontSize * 1.6);
  const digits = String(lines.length).length;
  const gutter = look.numbers ? Math.ceil(g.measureText("0".repeat(digits)).width) + look.fontSize * 1.4 : 0;
  const longest = Math.max(0, ...lines.map((l) => g.measureText(l.map((p) => p.text).join("")).width));
  const inner = Math.round(look.fontSize * 1.5);
  const bar = look.buttons || look.title ? Math.round(look.fontSize * 2.9) : 0;
  const cardW = Math.max(280, Math.ceil(longest + gutter + inner * 2));
  const cardH = bar + (bar ? Math.round(inner * 0.4) : inner) + lines.length * lineHeight + inner;
  const width = cardW + look.padding * 2;
  const height = cardH + look.padding * 2;
  const k = Math.min(scale, MAX_SIDE / width, MAX_SIDE / height);
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  g.scale(k, k);
  if (look.background) {
    g.fillStyle = look.background;
    g.fillRect(0, 0, width, height);
  }
  const x = look.padding;
  const y = look.padding;
  g.save();
  if (look.padding >= 16) {
    g.shadowColor = "rgba(0,0,0,0.28)";
    g.shadowBlur = Math.min(40, look.padding * 0.7) * k;
    g.shadowOffsetY = Math.min(14, look.padding * 0.2) * k;
  }
  g.fillStyle = theme.bg;
  g.beginPath();
  g.roundRect(x, y, cardW, cardH, look.padding ? 12 : 0);
  g.fill();
  g.restore();
  if (look.buttons) {
    // The three window buttons, in the theme's quiet colour.
    for (let i = 0; i < 3; i++) {
      g.fillStyle = theme.faint;
      g.beginPath();
      g.arc(x + inner + 5 + i * 19, y + bar / 2 + 2, 5.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (look.title) {
    g.font = `${Math.max(11, look.fontSize - 1)}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
    g.fillStyle = theme.roles.comment;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(look.title, x + cardW / 2, y + bar / 2 + 2, cardW - 170);
  }
  g.textBaseline = "middle";
  const top = y + bar + (bar ? Math.round(inner * 0.4) : inner);
  lines.forEach((line, i) => {
    const cy = top + i * lineHeight + lineHeight / 2;
    g.font = font;
    if (look.numbers) {
      g.fillStyle = theme.faint;
      g.textAlign = "right";
      g.fillText(String(i + 1), x + inner + gutter - look.fontSize * 1.4, cy);
    }
    g.textAlign = "left";
    let cx = x + inner + gutter;
    for (const p of line) {
      g.font = p.role === "comment" ? `italic ${font}` : font;
      g.fillStyle = p.role ? theme.roles[p.role] : theme.text;
      g.fillText(p.text, cx, cy);
      cx += g.measureText(p.text).width;
    }
  });
  return { width, height };
}
