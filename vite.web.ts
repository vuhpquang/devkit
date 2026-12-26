import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

/** Build steps only the web version needs (`vite build --mode web` → dist-web/, served by web/worker.ts). */

const SITE = "https://devkit.vuhpquang.com";
const WASM = "web/img-wasm/target/wasm32-unknown-unknown/release/devkit_img_wasm.wasm";
const TITLE = "DevKit: developer tools that stay in your browser";
const DESCRIPTION =
  "Format, compare, convert and encode JSON, SQL, HTML, Word files, images and more. What you paste stays in your browser.";

export interface ToolMeta {
  id: string;
  name: string;
  description: string;
  /** The tool can't run in a browser: the page explains and links to the Mac app. */
  appOnly: boolean;
}

const TOOL_FILE = /\/src\/tools\/([a-z0-9-]+)\/index\.tsx$/;
const DEF = /export const tool: ToolDef = (\{[\s\S]*?\n\});/;

function definition(file: string, code: string): string {
  const m = DEF.exec(code);
  if (!m) throw new Error(`${file}: no "export const tool: ToolDef = {…};" to read`);
  return m[1];
}

export function toolMeta(root: string): ToolMeta[] {
  const registry = readFileSync(join(root, "src/tools/registry.ts"), "utf8");
  const ids = [...registry.matchAll(/import \{ tool as \w+ \} from "\.\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  return ids.map((dir) => {
    const def = definition(dir, readFileSync(join(root, "src/tools", dir, "index.tsx"), "utf8"));
    const field = (name: string) => {
      const m = new RegExp(`\\n  ${name}:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(def);
      if (!m) throw new Error(`${dir}: ${name} must be a plain string`);
      return JSON.parse(m[1]) as string;
    };
    return { id: field("id"), name: field("name"), description: field("description"), appOnly: /\n  appOnly: true/.test(def) };
  });
}

/**
 * Loads each tool's code when it is opened. `tools/<id>/index.tsx` becomes its definition with a lazy component, and the
 * real file is reached as `index.tsx?impl`. The source stays the same for the app, which loads everything from disk.
 */
export function lazyTools(): Plugin {
  return {
    name: "devkit-lazy-tools",
    enforce: "pre",
    transform(code, id) {
      const m = TOOL_FILE.exec(id);
      if (!m) return null;
      let def = definition(id, code);
      const icon = /\n  icon: (\w+),/.exec(def)?.[1];
      const component = /\n  component: (\w+),/.exec(def)?.[1];
      if (!icon || !component) throw new Error(`${id}: icon and component must be plain identifiers`);
      const appOnly = /\n  appOnly: true/.test(def);
      def = def.replace(
        `component: ${component},`,
        // App-only tools show AppOnly instead: their code never ships.
        appOnly ? "component: () => null," : `component: lazy(() => import("./index.tsx?impl").then((m) => ({ default: m.tool.component }))),`,
      );
      return { code: `import { lazy } from "react";\nimport { ${icon} } from "lucide-react";\nvoid lazy;\nexport const tool = ${def};\n`, map: null };
    },
  };
}

/** The image engine, built by `npm run build:wasm`. Returns its public URL too, for `__IMG_WASM__`. */
export function imageWasm(root: string): { url: string; plugin: Plugin } {
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(root, WASM));
  } catch {
    throw new Error("The image engine isn't built: run `npm run build:wasm` first.");
  }
  const fileName = `assets/img-${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.wasm`;
  return {
    url: `/${fileName}`,
    plugin: {
      name: "devkit-image-wasm",
      configureServer(server) {
        server.middlewares.use(`/${fileName}`, (_req, res) => {
          res.setHeader("Content-Type", "application/wasm");
          res.end(bytes);
        });
      },
      generateBundle() {
        this.emitFile({ type: "asset", fileName, source: bytes });
      },
    },
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function page(html: string, path: string, title: string, description: string): string {
  const url = `${SITE}${path}`;
  const head = [
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<link rel="manifest" href="/manifest.webmanifest" />`,
    `<link rel="apple-touch-icon" href="/app-icon.png" />`,
    `<meta name="theme-color" media="(prefers-color-scheme: light)" content="#fbfaf7" />`,
    `<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#161a23" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE}/app-icon.png" />`,
  ].join("\n    ");
  return html.replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>\n    ${head}`);
}

const MANIFEST = {
  name: "DevKit",
  short_name: "DevKit",
  description: DESCRIPTION,
  start_url: "/",
  display: "standalone",
  background_color: "#161a23",
  theme_color: "#161a23",
  icons: [{ src: "/app-icon.png", sizes: "any", type: "image/png" }],
};

/** Hosts the online tools call. Nothing else is reachable from the page, whatever is pasted into it. */
const CONNECT = [
  "https://pulse.vuhpquang.com",
  "https://registry.npmjs.org",
  "https://cloudflare-dns.com",
  "https://open.er-api.com",
  "https://speed.cloudflare.com",
  "https://ipwho.is",
  "https://api.github.com",
];

function headers(html: string): string {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`,
  );
  const csp = [
    "default-src 'self'",
    // unsafe-eval: JSON Format compiles a JSON Schema into a validator (ajv).
    `script-src 'self' 'unsafe-eval' https://pulse.vuhpquang.com ${inline.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    // Any image: Markdown Preview and PNG Tint show ones by URL.
    "img-src 'self' data: blob: https:",
    `connect-src 'self' blob: data: ${CONNECT.join(" ")}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
  return `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
`;
}

function walk(dir: string, base = ""): string[] {
  return readdirSync(join(dir, base), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(dir, `${base}${e.name}/`) : [`${base}${e.name}`],
  );
}

/**
 * Files only a `*.heavy.ts(x)` module needs (Mermaid, Excalidraw, ESLint…): stored for offline use when they are first
 * loaded, instead of making every visitor download 20 MB. Everything reachable without passing through one is light.
 */
export function heavyFiles(): { plugin: Plugin; list: () => Set<string> } {
  const heavy = new Set<string>();
  return {
    list: () => heavy,
    plugin: {
      name: "devkit-heavy-files",
      apply: "build",
      generateBundle(_o, bundle) {
        const light = new Set<string>();
        const visit = (name: string) => {
          const c = bundle[name];
          if (!c || light.has(name)) return;
          light.add(name);
          if (c.type !== "chunk") return;
          const meta = (c as { viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> } }).viteMetadata;
          [...c.imports, ...(meta?.importedCss ?? []), ...(meta?.importedAssets ?? [])].forEach(visit);
          for (const d of c.dynamicImports) {
            const target = bundle[d];
            if (target?.type === "chunk" && target.moduleIds.some((m) => /\.heavy\.tsx?$/.test(m))) continue;
            visit(d);
          }
        };
        for (const c of Object.values(bundle)) if (c.type === "chunk" && c.isEntry) visit(c.fileName);
        const reachable = new Set<string>();
        const all = (name: string) => {
          const c = bundle[name];
          if (!c || reachable.has(name)) return;
          reachable.add(name);
          if (c.type !== "chunk") return;
          const meta = (c as { viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> } }).viteMetadata;
          [...c.imports, ...c.dynamicImports, ...(meta?.importedCss ?? []), ...(meta?.importedAssets ?? [])].forEach(all);
        };
        for (const c of Object.values(bundle)) if (c.type === "chunk" && c.isEntry) all(c.fileName);
        for (const f of reachable) if (!light.has(f)) heavy.add(f);
        // Workers are bundled apart and arrive as plain files; so do assets only Excalidraw's stylesheet names.
        for (const f of Object.keys(bundle)) if (/\.heavy-|\.worker-|\.chunk-|subset-/.test(f)) heavy.add(f);
      },
    },
  };
}

/** After the bundle: one HTML page per tool (own title and link preview), manifest, headers, sitemap, service worker. */
export function sitePages(root: string, out: string, heavy: () => Set<string>): Plugin {
  return {
    name: "devkit-site-pages",
    apply: "build",
    closeBundle() {
      const dir = join(root, out);
      const write = (name: string, text: string) => writeFileSync(join(dir, name), text);
      const html = readFileSync(join(dir, "index.html"), "utf8");
      const tools = toolMeta(root);
      const isHeavy = (f: string) => heavy().has(f) || f.startsWith("excalidraw/") || f.endsWith(".woff2") || f.endsWith(".ttf");
      const all = walk(dir).filter((f) => f !== "index.html");
      const files = all.filter((f) => !isHeavy(f));
      const later = all.filter(isHeavy).map((f) => `/${f}`);
      const home = page(html, "/", TITLE, DESCRIPTION);
      write("index.html", home);
      for (const t of tools) write(`${t.id}.html`, page(html, `/${t.id}`, `${t.name} · DevKit`, t.description));
      write("manifest.webmanifest", JSON.stringify(MANIFEST, null, 2));
      write("_headers", headers(html));
      write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SITE}/sitemap.xml\n`);
      const urls = ["/", ...tools.filter((t) => !t.appOnly).map((t) => `/${t.id}`)];
      write(
        "sitemap.xml",
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
          .map((u) => `  <url><loc>${SITE}${u}</loc></url>`)
          .join("\n")}\n</urlset>\n`,
      );
      const list = ["/", "/manifest.webmanifest", ...files.map((f) => `/${f}`)];
      const version = createHash("sha256").update(home).update([...list, ...later].join()).digest("hex").slice(0, 12);
      const sw = readFileSync(join(root, "web/sw.js"), "utf8");
      write("sw.js", sw.replace('"__VERSION__"', JSON.stringify(version)).replace('["__FILES__"]', JSON.stringify(list)).replace('["__LATER__"]', JSON.stringify(later)));
    },
  };
}
