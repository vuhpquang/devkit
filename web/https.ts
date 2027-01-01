/** Plain http goes on to the same address over https; a browser may open a typed address as http. Null = serve it. */
export function overHttps(url: URL): Response | null {
  if (url.protocol !== "http:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return null;
  const to = new URL(url);
  to.protocol = "https:";
  return new Response(null, { status: 308, headers: { Location: to.href } });
}
