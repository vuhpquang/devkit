import { minify as csso } from "csso";
import { minify as terser } from "terser";
// The package's main file asks for Node; this is its browser build.
import { minify as html } from "html-minifier-terser/dist/htmlminifier.esm.bundle";

export interface MinifyOptions {
  dropConsole: boolean;
  keepNames: boolean;
}

export async function minifyJs(code: string, o: MinifyOptions): Promise<string> {
  const r = await terser(code, {
    module: /^\s*(import|export)\b/m.test(code),
    compress: { drop_console: o.dropConsole },
    mangle: !o.keepNames,
    format: { comments: /^!|@license|@preserve/ },
  });
  return r.code ?? "";
}

export const minifyCss = (code: string): string => csso(code).css;

export const minifyHtml = (code: string, o: MinifyOptions): Promise<string> =>
  html(code, {
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeComments: true,
    removeRedundantAttributes: true,
    removeScriptTypeAttributes: true,
    removeStyleLinkTypeAttributes: true,
    useShortDoctype: true,
    minifyCSS: true,
    minifyJS: { compress: { drop_console: o.dropConsole }, mangle: !o.keepNames },
  });
