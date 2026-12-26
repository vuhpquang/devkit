import { parse, stringify } from "lossless-json";
import type { Lang } from "./ui/languages";
import type { PrettierParser } from "./heavy/prettier.heavy";

const PRETTIER: Partial<Record<Lang, PrettierParser>> = {
  javascript: "babel",
  typescript: "typescript",
  html: "html",
  css: "css",
  scss: "scss",
  markdown: "markdown",
  yaml: "yaml",
};

export const canFormat = (lang: Lang) => lang in PRETTIER || lang === "json" || lang === "sql" || lang === "xml";

/** The code laid out again; throws with a one-paragraph reason when it can't be read. */
export async function formatCode(code: string, lang: Lang, indent = 2): Promise<string> {
  if (lang === "json") {
    try {
      // Every object on its own lines, long numbers untouched.
      return `${stringify(parse(code), null, indent)}\n`;
    } catch {
      return prettier(code, "json", indent); // comments, trailing commas
    }
  }
  if (lang === "sql") {
    const { format } = await import("sql-formatter");
    return `${format(code, { keywordCase: "upper", tabWidth: indent })}\n`;
  }
  if (lang === "xml") {
    const { formatXml } = await import("../tools/xml-format/logic");
    const r = formatXml(code);
    if (!r.ok) throw new Error(r.error);
    return `${r.value}\n`;
  }
  const parser = PRETTIER[lang];
  if (!parser) throw new Error("DevKit can't format this language.");
  return prettier(code, parser, indent);
}

async function prettier(code: string, parser: PrettierParser, indent: number): Promise<string> {
  const { prettify } = await import("./heavy/prettier.heavy");
  try {
    return await prettify(code, parser, indent);
  } catch (e) {
    // Prettier adds a drawing of the code around the error; the first line says it all.
    throw new Error((e as Error).message.split("\n")[0]);
  }
}
