/* Same-origin cache only. No third-party requests. */
const CACHE = "bv-noah-sample-v7.1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([
      "./",
      "./index.html",
      "./css/styles.css?v=7.1.1",
      "./js/app.js?v=7.1.1",
      "./js/data.js?v=7.1.1",
      "./js/world-data.js?v=7.1.1",
      "./manifest.webmanifest",
      "./favicon.png",
      "./apple-touch-icon.png"
    ])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // network-first so updates show up; cache is the offline fallback
  event.respondWith(
    fetch(req, { cache: "no-cache" }).then((res) => {   // always revalidate: no stale builds
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
  );
});
