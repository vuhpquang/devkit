import { format } from "prettier/standalone";
import * as babel from "prettier/plugins/babel";
import * as estree from "prettier/plugins/estree";
import * as typescript from "prettier/plugins/typescript";
import * as html from "prettier/plugins/html";
import * as postcss from "prettier/plugins/postcss";
import * as markdown from "prettier/plugins/markdown";
import * as yaml from "prettier/plugins/yaml";

const plugins = [babel, estree, typescript, html, postcss, markdown, yaml] as never[];

export type PrettierParser = "babel" | "typescript" | "json5" | "json" | "html" | "css" | "scss" | "markdown" | "yaml";

export const prettify = (code: string, parser: PrettierParser, tabWidth: number) => format(code, { parser, plugins, tabWidth, printWidth: 100 });
