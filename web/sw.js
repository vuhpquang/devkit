/*
 * Keeps DevKit working offline. Every light file of this version is stored on install; the big libraries (Mermaid,
 * Excalidraw, ESLint…) are stored the first time a tool loads them. Filled in by vite.web.ts.
 */
const CACHE = "devkit-" + "__VERSION__";
const FILES = ["__FILES__"];
/** Names carry a hash of the content, so one cache serves every version. */
const BIG = "devkit-big";
const LATER = new Set(["__LATER__"]);

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("devkit-") && k !== CACHE && k !== BIG).map((k) => caches.delete(k))))
      .then(() => caches.open(BIG))
      .then((c) => c.keys().then((old) => Promise.all(old.filter((r) => !LATER.has(new URL(r.url).pathname)).map((r) => c.delete(r)))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    // The newest page when online; offline, the stored one (every tool is the same app).
    e.respondWith(fetch(e.request).catch(() => caches.match("/", { cacheName: CACHE })));
    return;
  }
  if (LATER.has(url.pathname)) {
    e.respondWith(
      caches.open(BIG).then(async (c) => {
        const hit = await c.match(e.request, { ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) await c.put(e.request, res.clone()).catch(() => {});
        return res;
      }),
    );
    return;
  }
  e.respondWith(caches.match(e.request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(e.request)));
});
