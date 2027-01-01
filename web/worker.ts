/// <reference path="./worker-env.d.ts" />
import { connect } from "cloudflare:sockets";
import { overHttps } from "./https";
import { cleanDomain, isFile, parseRefer } from "./whois";

/**
 * devkit.vuhpquang.com: the static build plus one endpoint, `GET /api/whois?domain=`, because browsers can't open a
 * WHOIS connection. Nothing is stored or logged.
 */
interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  WHOIS_LIMIT: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 10_000;

async function query(server: string, domain: string): Promise<string> {
  const socket = connect({ hostname: server, port: 43 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async () => {
    const writer = socket.writable.getWriter();
    await writer.write(new TextEncoder().encode(`${domain}\r\n`));
    const reader = socket.readable.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      text += decoder.decode(value, { stream: true });
      if (size > MAX_BYTES) break;
    }
    return text.trim();
  };
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    socket.close().catch(() => {});
  }
}

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

async function whois(req: Request, env: Env): Promise<Response> {
  if (req.method !== "GET") return text("Use GET.", 405);
  // Only DevKit's own page may use this.
  if (req.headers.get("Sec-Fetch-Site") !== "same-origin") return text("Open DevKit to look up a domain.", 403);
  const domain = cleanDomain(new URL(req.url).searchParams.get("domain") ?? "");
  if (!domain) return text("Enter a domain name, e.g. example.com.", 400);
  const { success } = await env.WHOIS_LIMIT.limit({ key: req.headers.get("CF-Connecting-IP") ?? "unknown" });
  if (!success) return text("Too many lookups. Try again in a minute.", 429);
  let server = "whois.iana.org";
  try {
    const iana = await query(server, domain);
    const refer = parseRefer(iana);
    if (!refer) return text(iana);
    server = refer;
    const registry = await query(refer, domain);
    return text(`=== IANA WHOIS (whois.iana.org) ===\n\n${iana}\n\n=== Registrar WHOIS (${refer}) ===\n\n${registry}`);
  } catch {
    return text(`${server} didn't answer. Try again later.`, 502);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const secure = overHttps(url);
    if (secure) return secure;
    const { pathname } = url;
    if (pathname === "/api/whois") return whois(req, env);
    if (pathname.startsWith("/api/")) return text("Not found.", 404);
    const res = await env.ASSETS.fetch(req);
    if (res.status !== 404) return res;
    // A missing file must stay a 404: right after a deploy, a page sent in place of a script would be cached for a year.
    if (isFile(pathname)) return text("Not found.", 404);
    return env.ASSETS.fetch(new Request(new URL("/", req.url), req));
  },
};
