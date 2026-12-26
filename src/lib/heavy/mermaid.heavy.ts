import mermaid from "mermaid";

export type MermaidTheme = "default" | "neutral" | "forest" | "dark";

/** Mermaid's own dark pie has slices as dark as the page. Fixed: they are part of the picture that gets saved. */
const DARK_PIE = Object.fromEntries(["#4c8bf5", "#2fa67c", "#d9822b", "#b05fc4", "#d1556a", "#3aa0b8", "#a88f2e", "#7a7fe0", "#5d9c45", "#c26a9a", "#8a929f", "#b5714a"].map((c, i) => [`pie${i + 1}`, c]));

let n = 0;

/** Draws a diagram. Text is SVG text, not HTML, so the result can be saved and turned into a PNG. */
export async function drawMermaid(code: string, theme: MermaidTheme): Promise<string> {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme,
    themeVariables: theme === "dark" ? DARK_PIE : {},
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    class: { htmlLabels: false },
  });
  const { svg } = await mermaid.render(`devkit-mermaid-${++n}`, code);
  return svg;
}
