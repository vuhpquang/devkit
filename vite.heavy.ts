import { copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

/** Build steps for the big open-source libraries (ESLint, TypeScript, Excalidraw, jq), in the app and on the web. */

const NODE = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));

/**
 * ESLint and typescript-eslint are written for Node but lint text without touching it. In a web view their `fs`, `path`…
 * become `src/lib/code/nodeStub.js`, and `eslint` itself (the CLI) becomes its browser build.
 */
export function nodeLibraries(root: string): Plugin {
  const stub = join(root, "src/lib/code/nodeStub.js");
  const eslintDir = dirname(createRequire(join(root, "package.json")).resolve("eslint/package.json"));
  // `require("esquery")` would get the namespace of its ES build, without the functions on it.
  const esquery = createRequire(join(eslintDir, "package.json")).resolve("esquery");
  const streams = createRequire(createRequire(join(root, "package.json")).resolve("readable-stream"));
  return {
    name: "devkit-node-libraries",
    enforce: "pre",
    resolveId(source, importer) {
      if (source === "eslint/use-at-your-own-risk") return join(eslintDir, "lib/rules/index.js");
      const from = importer?.replace(/\\/g, "/").split("?")[0] ?? "";
      if (!from.includes("/node_modules/")) return null;
      // quicktype's streams really use these two; their npm versions are installed with it.
      if ((source === "buffer" || source === "events") && /node_modules\/(readable-stream|string_decoder|safe-buffer)\//.test(from)) return streams.resolve(`${source}/`);
      if (NODE.has(source) || source === "jiti" || source.startsWith("jiti/")) return stub;
      if (source === "esquery") return esquery;
      if (source === "eslint" && /node_modules\/@typescript-eslint\//.test(from)) return join(root, "src/lib/code/eslintStub.js");
      return null;
    },
  };
}

/** The ESLint rules module is `{ builtinRules }` upstream; ours is the bare Map, so the property is added here. */
export function eslintRules(): Plugin {
  return {
    name: "devkit-eslint-rules",
    transform(code, id) {
      if (!/node_modules\/eslint\/lib\/rules\/index\.js$/.test(id.split("?")[0])) return null;
      return { code: `${code}\nmodule.exports.builtinRules = module.exports;\n`, map: null };
    },
  };
}

/** jq's loader looks for jq.wasm next to the page; `src/lib/heavy/jq.heavy.ts` says where it really is. */
export function jqWasm(): Plugin {
  return {
    name: "devkit-jq-wasm",
    transform(code, id) {
      if (!/node_modules\/jq-web\/jq\.js$/.test(id)) return null;
      const out = code.replace("jq = jq().then(", "jq = jq({ locateFile: () => globalThis.__DEVKIT_JQ_WASM__ }).then(");
      if (out === code) throw new Error("jq-web changed: its loader line wasn't found.");
      return { code: out, map: null };
    },
  };
}

/** Handwriting for Chinese is 12 MB; those characters use the system font instead. */
const SKIP_FONTS = new Set(["Xiaolai"]);

/** Excalidraw's fonts, served from `/excalidraw/fonts/`, and no fallback to its CDN: DevKit works offline. */
export function excalidrawAssets(root: string): Plugin {
  const fonts = join(root, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
  const files = readdirSync(fonts, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !SKIP_FONTS.has(d.name))
    .flatMap((d) => readdirSync(join(fonts, d.name)).map((f) => `${d.name}/${f}`));
  let out = "";
  return {
    name: "devkit-excalidraw",
    enforce: "pre",
    configResolved(c) {
      out = join(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/excalidraw/fonts/", (req, res) => {
        const file = decodeURIComponent((req.url ?? "").split("?")[0]).replace(/^\//, "");
        if (!files.includes(file)) {
          res.statusCode = 404;
          return void res.end();
        }
        res.setHeader("Content-Type", "font/woff2");
        res.end(readFileSync(join(fonts, file)));
      });
    },
    transform(code, id) {
      if (!/@excalidraw\/excalidraw\/dist\//.test(id) || !code.includes("`https://esm.sh/")) return null;
      return { code: code.replace(/`https:\/\/esm\.sh\//g, "`${location.origin}/excalidraw/missing/"), map: null };
    },
    writeBundle() {
      for (const f of files) {
        const to = join(out, "excalidraw/fonts", f);
        mkdirSync(dirname(to), { recursive: true });
        copyFileSync(join(fonts, f), to);
      }
    },
  };
}
