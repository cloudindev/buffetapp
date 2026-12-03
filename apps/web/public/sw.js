/* BuffetApp service worker — kiosk offline support.
 * - Pages (/kiosk, /s/*, /staff, /kds): network-first, falling back to the last cached copy,
 *   so a kiosk that reloads while the wifi is down still shows the menu.
 * - Static assets (/_next/static) and product images (/api/uploads, S3): cache-first.
 * - Never caches API calls, server actions (POST) or SSE.
 */
const VERSION = "ba-v1";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const IMAGES = `${VERSION}-images`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(ASSETS).then((c) => c.addAll(["/icons/icon-192.png", "/icons/icon-512.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/realtime") || req.headers.get("accept") === "text/event-stream") return;

  const isImage = req.destination === "image" || url.pathname.startsWith("/api/uploads/");
  const isAsset = url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"));

  if (isImage || isAsset) {
    const cacheName = isImage ? IMAGES : ASSETS;
    e.respondWith(
      caches.open(cacheName).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === "opaque") {
            c.put(req, res.clone());
            if (isImage) trim(IMAGES, 400);
          }
          return res;
        } catch {
          return hit || Response.error();
        }
      }),
    );
    return;
  }

  if (req.mode === "navigate" && url.origin === self.location.origin && /^\/(kiosk|s\/|staff|kds|cashier)/.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(PAGES).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(async () => (await caches.match(req)) || new Response("<h1>Sin conexión</h1><p>Reintentando…</p><script>setTimeout(()=>location.reload(),5000)</script>", { headers: { "Content-Type": "text/html; charset=utf-8" } })),
    );
  }
});
