import { canvasPng } from "../../lib/svgPng";
import type { ImageFile } from "../image-converter/files";
import type { Shot } from "./logic";

export interface Source {
  name: string;
  image: HTMLImageElement;
  vector: boolean;
  width: number;
  height: number;
}

export async function loadSource(f: ImageFile): Promise<Source> {
  const url = URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: f.mime }));
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error(`${f.name} can't be read as an image.`));
    image.src = url;
  });
  // The URL stays: WebKit reads an SVG again each time it is drawn at another size.
  return { name: f.name, image, vector: f.mime === "image/svg+xml", width: image.naturalWidth || 1024, height: image.naturalHeight || 1024 };
}

function shapePath(g: CanvasRenderingContext2D, shape: Shot["shape"], size: number): number {
  if (shape === "circle") {
    g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    return 0;
  }
  if (shape === "mac") {
    // Apple's grid: a rounded square of 824 on 1024.
    const m = (size * 100) / 1024;
    g.roundRect(m, m, size - 2 * m, size - 2 * m, (size * 185) / 1024);
    return m;
  }
  g.rect(0, 0, size, size);
  return 0;
}

export function drawIcon(src: Source, shot: Shot, background: string, fill: boolean, padding: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = shot.size;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.beginPath();
  const margin = shapePath(g, shot.shape, shot.size);
  g.clip();
  if (shot.opaque || (fill && !shot.path.includes("_foreground"))) {
    g.fillStyle = background;
    g.fillRect(0, 0, shot.size, shot.size);
  }
  const box = (shot.size - margin * 2) * (shot.inset ?? 1) * (1 - padding / 50);
  const k = box / Math.max(src.width, src.height);
  const w = src.width * k;
  const h = src.height * k;
  // Halving step by step keeps thin lines that one big jump would lose.
  let from: CanvasImageSource = src.image;
  let sw = src.width;
  let sh = src.height;
  while (!src.vector && sw > w * 2 && sh > h * 2) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(sw / 2);
    c.height = Math.ceil(sh / 2);
    const cg = c.getContext("2d")!;
    cg.imageSmoothingQuality = "high";
    cg.drawImage(from, 0, 0, c.width, c.height);
    from = c;
    sw = c.width;
    sh = c.height;
  }
  g.drawImage(from, (shot.size - w) / 2, (shot.size - h) / 2, w, h);
  return canvas;
}

export const renderPng = (...args: Parameters<typeof drawIcon>) => canvasPng(drawIcon(...args));
