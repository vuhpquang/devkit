import { compileString } from "sass";

export function compileScss(source: string, syntax: "scss" | "indented", style: "expanded" | "compressed"): string {
  try {
    return compileString(source, { syntax, style }).css;
  } catch (e) {
    const x = e as { sassMessage?: string; span?: { start: { line: number; column: number } }; message: string };
    if (!x.sassMessage) throw e;
    if (/find stylesheet to import|No load path/i.test(x.sassMessage)) throw new Error("This imports another file, and DevKit only sees the text here. Paste that file's content in its place.");
    throw new Error(x.span ? `Line ${x.span.start.line + 1}, column ${x.span.start.column + 1}: ${x.sassMessage}` : x.sassMessage);
  }
}
