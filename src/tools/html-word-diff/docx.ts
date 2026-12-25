import { strFromU8, unzipSync } from "fflate";
import { BlockWriter, formatNumber, type Block } from "./model";

const NOT_DOCX = "This isn't a Word .docx file. Save it as .docx (Google Docs: File → Download → Microsoft Word) and open it again.";
const WANTED = new Set(["word/document.xml", "word/numbering.xml", "word/styles.xml"]);

interface Level {
  start: number;
  format: string;
  text: string;
}
interface NumRef {
  id?: string;
  level?: number;
}
interface Style {
  basedOn?: string;
  num: NumRef;
  heading?: boolean;
  bold?: boolean;
  center?: boolean;
}

const parseXml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
/** Direct children named `w:<name>`, whatever prefix the file uses. */
const kids = (el: Element | null | undefined, name: string) => (el ? [...el.children].filter((c) => c.localName === name) : []);
const kid = (el: Element | null | undefined, name: string) => kids(el, name)[0] as Element | undefined;
const attr = (el: Element | null | undefined, name: string) => {
  if (!el) return undefined;
  for (const a of el.attributes) if (a.localName === name) return a.value;
  return undefined;
};
const val = (el: Element | null | undefined) => attr(el, "val");
/** On/off property: absent = undefined, `<w:b/>` = true, `<w:b w:val="0"/>` = false. */
const flag = (parent: Element | undefined, name: string) => {
  const el = kid(parent, name);
  return el ? !/^(0|false|off|none)$/.test(val(el) ?? "1") : undefined;
};
const numOf = (pPr: Element | undefined): NumRef => {
  const n = kid(pPr, "numPr");
  const level = val(kid(n, "ilvl"));
  return { id: val(kid(n, "numId")), level: level === undefined ? undefined : Number(level) };
};

function readStyles(xml: string | undefined): (id: string | undefined) => Style {
  const map = new Map<string, Style>();
  let normal: string | undefined;
  for (const s of xml ? kids(parseXml(xml).documentElement, "style") : []) {
    const id = attr(s, "styleId");
    if (!id) continue;
    const pPr = kid(s, "pPr");
    if (attr(s, "type") === "paragraph" && attr(s, "default") === "1") normal = id;
    const outline = val(kid(pPr, "outlineLvl"));
    const jc = val(kid(pPr, "jc"));
    map.set(id, {
      basedOn: val(kid(s, "basedOn")),
      num: numOf(pPr),
      heading: /^(heading \d|title)$/i.test(val(kid(s, "name")) ?? "") || (outline !== undefined && Number(outline) < 9) || undefined,
      bold: flag(kid(s, "rPr"), "b"),
      center: jc === undefined ? undefined : jc === "center",
    });
  }
  return (id) => {
    const out: Style = { num: {} };
    let next = id ?? normal;
    for (let guard = 0; next && guard < 20; guard++) {
      const s = map.get(next);
      if (!s) break;
      out.num = { id: out.num.id ?? s.num.id, level: out.num.level ?? s.num.level };
      out.heading ??= s.heading;
      out.bold ??= s.bold;
      out.center ??= s.center;
      next = s.basedOn;
    }
    return out;
  };
}

/** Word's list numbers live outside the text; this counts them the way Word does. */
function readNumbering(xml: string | undefined): (ref: NumRef) => string {
  const root = xml ? parseXml(xml).documentElement : null;
  const readLevel = (l: Element): Level => ({
    start: Number(val(kid(l, "start")) ?? 1),
    format: val(kid(l, "numFmt")) ?? "decimal",
    text: val(kid(l, "lvlText")) ?? "",
  });
  const abstracts = new Map(
    kids(root, "abstractNum").map((a) => [attr(a, "abstractNumId"), new Map(kids(a, "lvl").map((l) => [Number(attr(l, "ilvl")), readLevel(l)]))]),
  );
  const nums = new Map(
    kids(root, "num").map((n) => {
      const abstract = val(kid(n, "abstractNumId"));
      const levels = new Map(abstracts.get(abstract));
      const restart = new Map<number, number>();
      for (const o of kids(n, "lvlOverride")) {
        const i = Number(attr(o, "ilvl"));
        const lvl = kid(o, "lvl");
        if (lvl) levels.set(i, readLevel(lvl));
        const s = val(kid(o, "startOverride"));
        if (s !== undefined) restart.set(i, Number(s));
      }
      return [attr(n, "numId"), { abstract, levels, restart }];
    }),
  );
  // Lists sharing an abstract definition continue each other's count, unless one restarts it.
  const counters = new Map<string | undefined, (number | undefined)[]>();
  const seen = new Set<string>();

  return ({ id, level = 0 }) => {
    const num = id && id !== "0" ? nums.get(id) : undefined;
    const def = num?.levels.get(level);
    if (!num || !def) return "";
    const count = counters.get(num.abstract) ?? [];
    counters.set(num.abstract, count);
    if (!seen.has(id!)) {
      seen.add(id!);
      for (const [i, s] of num.restart) count[i] = s - 1;
    }
    count[level] = (count[level] ?? def.start - 1) + 1;
    count.length = level + 1;
    if (def.format === "none") return "";
    // Bullets come from symbol fonts (private-use characters): show a plain one.
    if (def.format === "bullet") return /^[-–—+*]$/.test(def.text) ? def.text : "•";
    return def.text
      .replace(/%(\d)/g, (_, d: string) => {
        const l = num.levels.get(Number(d) - 1);
        return formatNumber(count[Number(d) - 1] ?? l?.start ?? 1, l?.format ?? "decimal");
      })
      .trim();
  };
}

/** Reads the body of a .docx into paragraphs. Tracked changes are read as accepted. */
export function parseDocx(bytes: Uint8Array): { blocks: Block[]; tracked: boolean } {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => WANTED.has(f.name) });
  } catch {
    throw new Error(NOT_DOCX);
  }
  const main = files["word/document.xml"];
  if (!main) throw new Error(NOT_DOCX);
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : undefined);
  const styleOf = readStyles(text("word/styles.xml"));
  const markerFor = readNumbering(text("word/numbering.xml"));
  const body = kid(parseXml(strFromU8(main)).documentElement, "body");
  if (!body) throw new Error(NOT_DOCX);

  const w = new BlockWriter();
  let tracked = false;

  const paragraph = (p: Element) => {
    const pPr = kid(p, "pPr");
    const style = styleOf(val(kid(pPr, "pStyle")));
    const own = numOf(pPr);
    const num: NumRef = { id: own.id ?? style.num.id, level: own.level ?? style.num.level };
    const jc = val(kid(pPr, "jc"));
    const outline = val(kid(pPr, "outlineLvl"));
    const ind = kid(pPr, "ind");
    const listed = !!num.id && num.id !== "0";
    const left = Number(attr(ind, "left") ?? attr(ind, "start") ?? 0);
    const base = {
      heading: style.heading || (outline !== undefined && Number(outline) < 9),
      center: jc ? jc === "center" : !!style.center,
      indent: listed ? (num.level ?? 0) + 1 : Math.round(left / 720),
    };
    let marker = "";
    let numbered = false;
    const flush = () => {
      if (w.flush(marker ? { ...base, marker } : base)) marker = "";
    };
    const boxes: Element[] = [];

    const run = (r: Element) => {
      const rPr = kid(r, "rPr");
      if (flag(rPr, "vanish")) return;
      const bold = flag(rPr, "b") ?? style.bold ?? false;
      for (const c of r.children) {
        if (c.localName === "t") w.add(c.textContent ?? "", bold);
        else if (c.localName === "tab") w.add(" ", bold);
        else if (c.localName === "noBreakHyphen") w.add("-", bold);
        else if (c.localName === "br" || c.localName === "cr") flush();
        else inline(c);
      }
    };
    const inline = (el: Element) => {
      switch (el.localName) {
        case "r":
          return run(el);
        case "del":
        case "moveFrom":
          tracked = true;
          return;
        case "ins":
        case "moveTo":
          tracked = true;
          break;
        case "txbxContent":
          boxes.push(el);
          return;
        case "pPr":
        case "rPr":
        case "Fallback": // the same text box again, for old readers
        case "instrText":
        case "delText":
          return;
      }
      for (const c of el.children) inline(c);
    };
    // The number belongs to the paragraph even when a line break splits it; an empty paragraph has none to show.
    const hasText = [...p.getElementsByTagName("*")].some((e) => e.localName === "t" && e.textContent?.trim());
    if (hasText && !numbered) {
      marker = markerFor(num);
      numbered = true;
    }
    for (const c of p.children) inline(c);
    flush();
    for (const b of boxes) container(b);
  };

  const container = (el: Element) => {
    for (const c of el.children) {
      if (c.localName === "p") paragraph(c);
      else if (c.localName === "del" || c.localName === "moveFrom") tracked = true;
      else if (c.localName !== "sectPr" && c.localName !== "tblPr" && c.localName !== "sdtPr") container(c);
    }
  };
  container(body);
  return { blocks: w.blocks, tracked };
}
