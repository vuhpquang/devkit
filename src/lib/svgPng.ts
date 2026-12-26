import { parseSvg } from "./svgRaster";

/** The size of an SVG in pixels: Mermaid writes `width="100%"`, so its viewBox counts first. */
export function svgSize(svg: string): { width: number; height: number } {
  const box = /viewBox="([^"]+)"/.exec(svg)?.[1].trim().split(/[\s,]+/).map(Number);
  if (box?.length === 4 && box[2] > 0 && box[3] > 0) return { width: Math.ceil(box[2]), height: Math.ceil(box[3]) };
  return parseSvg(svg);
}

export async function canvasPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("This picture is too large. Try a smaller scale.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Renders an SVG to PNG. `background` null = transparent. */
export async function svgToPng(svg: string, scale: number, background: string | null): Promise<Uint8Array> {
  const { width, height } = svgSize(svg);
  const url = URL.createObjectURL(new Blob([parseSvg(svg).markup(width * scale, height * scale)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("The picture couldn't be drawn."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const g = canvas.getContext("2d");
    if (!g) throw new Error("This picture is too large. Try a smaller scale.");
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, canvas.width, canvas.height);
    }
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await canvasPng(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
