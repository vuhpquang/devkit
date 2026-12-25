import { BlockWriter, formatNumber, type Block, type BlockStyle } from "./model";

const SKIP = new Set(["script", "style", "head", "template", "noscript", "svg", "iframe", "object", "title"]);
const BLOCK = new Set(
  "address article aside blockquote body center dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr html legend li main nav ol p pre section summary table tbody td tfoot th thead tr ul caption".split(" "),
);
const OL_FORMAT: Record<string, string> = { a: "lowerLetter", A: "upperLetter", i: "lowerRoman", I: "upperRoman" };

interface Ctx {
  bold: boolean;
  heading: boolean;
  center: boolean;
  indent: number;
}

/** Reads an HTML page into paragraphs. The markup is parsed inert: scripts never run and nothing is loaded. */
export function parseHtml(source: string): Block[] {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const w = new BlockWriter();
  let marker = "";

  const flush = (c: Ctx) => {
    const style: BlockStyle = { heading: c.heading, center: c.center, indent: c.indent };
    if (marker) style.marker = marker;
    if (w.flush(style)) marker = "";
  };

  const walk = (node: Node, c: Ctx) => {
    if (node.nodeType === Node.TEXT_NODE) return w.add(node.nodeValue ?? "", c.bold);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.localName;
    if (SKIP.has(tag) || el.hasAttribute("hidden") || el.style?.display === "none") return;
    if (tag === "br") return flush(c);

    const block = BLOCK.has(tag);
    if (block) flush(c);
    const weight = el.style?.fontWeight ?? "";
    const heading = c.heading || /^h[1-6]$/.test(tag);
    const align = el.style?.textAlign || el.getAttribute("align") || "";
    const inner: Ctx = {
      heading,
      bold: weight === "normal" || weight === "400" ? false : c.bold || tag === "b" || tag === "strong" || tag === "th" || weight === "bold" || Number(weight) >= 600,
      center: align ? align === "center" : c.center || tag === "center" || el.classList.contains("center") || el.classList.contains("text-center"),
      indent: c.indent + (tag === "li" || tag === "blockquote" ? 1 : 0),
    };
    if (tag === "li") {
      const list = el.parentElement;
      if (list?.localName === "ol") {
        let n = parseInt(list.getAttribute("start") ?? "1", 10) || 1;
        for (const li of list.children) {
          if (li.localName !== "li") continue;
          const value = parseInt(li.getAttribute("value") ?? "", 10);
          if (!Number.isNaN(value)) n = value;
          if (li === el) break;
          n++;
        }
        marker = `${formatNumber(n, OL_FORMAT[list.getAttribute("type") ?? ""] ?? "decimal")}.`;
      } else marker = "•";
    }
    for (const child of el.childNodes) walk(child, inner);
    if (block) {
      flush(inner);
      if (tag === "li") marker = "";
    }
  };

  const root: Ctx = { bold: false, heading: false, center: false, indent: 0 };
  walk(doc.body, root);
  flush(root);
  return w.blocks;
}

/** Decodes a page: BOM, then the charset the page declares, else UTF-8. */
export function decodeHtml(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const charset = head.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset && !/^utf-?16/i.test(charset) ? charset : "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
