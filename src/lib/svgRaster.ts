/** Rendering SVGs with the browser (web version): it has the fonts, and an SVG in an <img> can't load anything. */

const PX: Record<string, number> = { "": 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, em: 16, rem: 16, ex: 8 };

function length(raw: string | null): number | null {
  const m = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(raw ?? "");
  const k = m && PX[m[2].toLowerCase()];
  const n = m && k ? parseFloat(m[1]) * k : NaN;
  return n > 0 ? n : null;
}

/** Same test as the app's `is_svg`. */
export function isSvg(data: Uint8Array): boolean {
  const t = new TextDecoder().decode(data.subarray(0, 4096)).trimStart();
  return t.startsWith("<") && t.includes("<svg");
}

export interface ParsedSvg {
  width: number;
  height: number;
  /** The document with an explicit pixel size, ready for an <img>. */
  markup(width: number, height: number): string;
}

/** Natural size: width / height, else the viewBox (which also fills in the missing side), else 100 × 100. */
export function parseSvg(text: string): ParsedSvg {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (doc.querySelector("parsererror") || root.localName !== "svg") throw new Error("Not a valid SVG.");
  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [vw, vh] = box.length === 4 && box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : [null, null];
  const w = length(root.getAttribute("width"));
  const h = length(root.getAttribute("height"));
  const width = Math.ceil(w ?? (h && vw && vh ? (h * vw) / vh : (vw ?? 100)));
  const height = Math.ceil(h ?? (w && vw && vh ? (w * vh) / vw : (vh ?? 100)));
  return {
    width,
    height,
    markup(tw, th) {
      const copy = doc.cloneNode(true) as Document;
      const r = copy.documentElement;
      if (!vw) r.setAttribute("viewBox", `0 0 ${w ?? width} ${h ?? height}`);
      r.setAttribute("width", String(tw));
      r.setAttribute("height", String(th));
      return new XMLSerializer().serializeToString(copy);
    },
  };
}

export async function rasterize(svg: ParsedSvg, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg.markup(width, height)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("The browser couldn't render this SVG."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    if (!g) throw new Error("This size is too large for the browser. Try a smaller one.");
    g.drawImage(img, 0, 0, width, height);
    try {
      return new Uint8Array(g.getImageData(0, 0, width, height).data.buffer);
    } catch {
      throw new Error("This size is too large for the browser. Try a smaller one.");
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
