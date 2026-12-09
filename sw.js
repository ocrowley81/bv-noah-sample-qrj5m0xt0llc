/* Same-origin cache only. No third-party requests. Build v9:
   - everything the game shows is saved on the first visit (walk sheets right after the rest),
   - saved files are served first (the build number in the cache name keeps them fresh),
   - the page itself and version.json still check the network first, so a new build shows up. */
const CACHE = "bv-preview-v10.4.1";
const CORE = [
 "./",
 "./index.html",
 "./css/styles.css",
 "./js/app.js",
 "./js/data.js",
 "./js/world-data.js",
 "./js/narration.js",
 "./js/rigs10.js",
 "./manifest.webmanifest",
 "./favicon.png",
 "./favicon-32.png",
 "./apple-touch-icon.png",
 "./assets/art/explorer_abigail.jpg",
 "./assets/art/explorer_asher.jpg",
 "./assets/art/explorer_caleb.jpg",
 "./assets/art/explorer_clara.jpg",
 "./assets/art/explorer_eden.jpg",
 "./assets/art/explorer_ezra.jpg",
 "./assets/art/explorer_juni.jpg",
 "./assets/art/explorer_mia.jpg",
 "./assets/art/explorer_micah.jpg",
 "./assets/art/frame3_map_noah_lit.jpg",
 "./assets/art/noah.jpg",
 "./assets/art/sidekick_bear.jpg",
 "./assets/art/sidekick_clover.jpg",
 "./assets/art/sidekick_jasper.jpg",
 "./assets/art/sidekick_lion.jpg",
 "./assets/art/sidekick_olive.jpg",
 "./assets/art/sidekick_penny.jpg",
 "./assets/art/sidekick_pip.jpg",
 "./assets/art/title_clean.jpg",
 "./assets/art/ui_bg_explorer.jpg",
 "./assets/art/ui_bg_sidekick.jpg",
 "./assets/final/camel.webp",
 "./assets/final/chapter-card.webp",
 "./assets/final/dove.webp",
 "./assets/final/goat.webp",
 "./assets/final/hart.webp",
 "./assets/final/lion.webp",
 "./assets/final/noah-stand.webp",
 "./assets/final/ox.webp",
 "./assets/final/raven.webp",
 "./assets/final/sheep.webp",
 "./assets/final/stamp.webp",
 "./assets/fonts/CrimsonPro-Italic-VariableFont_wght.ttf",
 "./assets/fonts/CrimsonPro-VariableFont_wght.ttf",
 "./assets/fonts/Outfit-VariableFont_wght.ttf",
 "./assets/world/bridge.webp",
 "./assets/world/bush1.webp",
 "./assets/world/bush2.webp",
 "./assets/world/olive.webp",
 "./assets/world/palm.webp",
 "./assets/world/print-bird.webp",
 "./assets/world/print-hoof.webp",
 "./assets/world/print-paw.webp",
 "./assets/world/rock1.webp",
 "./assets/world/rock2.webp",
 "./assets/world/world-mini.webp",
 "./assets/world/world.webp"
];
const WALK = [
 "./assets/walk/v10/abigail-back.webp",
 "./assets/walk/v10/abigail-front.webp",
 "./assets/walk/v10/abigail-qback.webp",
 "./assets/walk/v10/abigail-qfront.webp",
 "./assets/walk/v10/abigail-side.webp",
 "./assets/walk/v10/ari-back.webp",
 "./assets/walk/v10/ari-front.webp",
 "./assets/walk/v10/ari-side.webp",
 "./assets/walk/v10/asher-back.webp",
 "./assets/walk/v10/asher-front.webp",
 "./assets/walk/v10/asher-qback.webp",
 "./assets/walk/v10/asher-qfront.webp",
 "./assets/walk/v10/asher-side.webp",
 "./assets/walk/v10/bo-back.webp",
 "./assets/walk/v10/bo-front.webp",
 "./assets/walk/v10/bo-side.webp",
 "./assets/walk/v10/caleb-back.webp",
 "./assets/walk/v10/caleb-front.webp",
 "./assets/walk/v10/caleb-qback.webp",
 "./assets/walk/v10/caleb-qfront.webp",
 "./assets/walk/v10/caleb-side.webp",
 "./assets/walk/v10/camel-back.webp",
 "./assets/walk/v10/camel-front.webp",
 "./assets/walk/v10/camel-side.webp",
 "./assets/walk/v10/clara-back.webp",
 "./assets/walk/v10/clara-front.webp",
 "./assets/walk/v10/clara-qback.webp",
 "./assets/walk/v10/clara-qfront.webp",
 "./assets/walk/v10/clara-side.webp",
 "./assets/walk/v10/clover-back.webp",
 "./assets/walk/v10/clover-front.webp",
 "./assets/walk/v10/clover-side.webp",
 "./assets/walk/v10/dove-back.webp",
 "./assets/walk/v10/dove-front.webp",
 "./assets/walk/v10/dove-side.webp",
 "./assets/walk/v10/eden-back.webp",
 "./assets/walk/v10/eden-front.webp",
 "./assets/walk/v10/eden-qback.webp",
 "./assets/walk/v10/eden-qfront.webp",
 "./assets/walk/v10/eden-side.webp",
 "./assets/walk/v10/ezra-back.webp",
 "./assets/walk/v10/ezra-front.webp",
 "./assets/walk/v10/ezra-qback.webp",
 "./assets/walk/v10/ezra-qfront.webp",
 "./assets/walk/v10/ezra-side.webp",
 "./assets/walk/v10/goat-back.webp",
 "./assets/walk/v10/goat-front.webp",
 "./assets/walk/v10/goat-side.webp",
 "./assets/walk/v10/hart-back.webp",
 "./assets/walk/v10/hart-front.webp",
 "./assets/walk/v10/hart-side.webp",
 "./assets/walk/v10/jasper-back.webp",
 "./assets/walk/v10/jasper-front.webp",
 "./assets/walk/v10/jasper-side.webp",
 "./assets/walk/v10/juni-back.webp",
 "./assets/walk/v10/juni-front.webp",
 "./assets/walk/v10/juni-qback.webp",
 "./assets/walk/v10/juni-qfront.webp",
 "./assets/walk/v10/juni-side.webp",
 "./assets/walk/v10/lion-back.webp",
 "./assets/walk/v10/lion-front.webp",
 "./assets/walk/v10/lion-side.webp",
 "./assets/walk/v10/mia-back.webp",
 "./assets/walk/v10/mia-front.webp",
 "./assets/walk/v10/mia-qback.webp",
 "./assets/walk/v10/mia-qfront.webp",
 "./assets/walk/v10/mia-side.webp",
 "./assets/walk/v10/micah-back.webp",
 "./assets/walk/v10/micah-front.webp",
 "./assets/walk/v10/micah-qback.webp",
 "./assets/walk/v10/micah-qfront.webp",
 "./assets/walk/v10/micah-side.webp",
 "./assets/walk/v10/noah-back.webp",
 "./assets/walk/v10/noah-front.webp",
 "./assets/walk/v10/noah-qback.webp",
 "./assets/walk/v10/noah-qfront.webp",
 "./assets/walk/v10/noah-side.webp",
 "./assets/walk/v10/shem-back.webp",
 "./assets/walk/v10/shem-front.webp",
 "./assets/walk/v10/shem-qback.webp",
 "./assets/walk/v10/shem-qfront.webp",
 "./assets/walk/v10/shem-side.webp",
 "./assets/walk/v10/ham-back.webp",
 "./assets/walk/v10/ham-front.webp",
 "./assets/walk/v10/ham-qback.webp",
 "./assets/walk/v10/ham-qfront.webp",
 "./assets/walk/v10/ham-side.webp",
 "./assets/walk/v10/japheth-back.webp",
 "./assets/walk/v10/japheth-front.webp",
 "./assets/walk/v10/japheth-qback.webp",
 "./assets/walk/v10/japheth-qfront.webp",
 "./assets/walk/v10/japheth-side.webp",
 "./assets/walk/v10/wife-back.webp",
 "./assets/walk/v10/wife-front.webp",
 "./assets/walk/v10/wife-qback.webp",
 "./assets/walk/v10/wife-qfront.webp",
 "./assets/walk/v10/wife-side.webp",
 "./assets/walk/v10/shemw-back.webp",
 "./assets/walk/v10/shemw-front.webp",
 "./assets/walk/v10/shemw-qback.webp",
 "./assets/walk/v10/shemw-qfront.webp",
 "./assets/walk/v10/shemw-side.webp",
 "./assets/walk/v10/hamw-back.webp",
 "./assets/walk/v10/hamw-front.webp",
 "./assets/walk/v10/hamw-qback.webp",
 "./assets/walk/v10/hamw-qfront.webp",
 "./assets/walk/v10/hamw-side.webp",
 "./assets/walk/v10/japhethw-back.webp",
 "./assets/walk/v10/japhethw-front.webp",
 "./assets/walk/v10/japhethw-qback.webp",
 "./assets/walk/v10/japhethw-qfront.webp",
 "./assets/walk/v10/japhethw-side.webp",
 "./assets/walk/v10/olive-back.webp",
 "./assets/walk/v10/olive-front.webp",
 "./assets/walk/v10/olive-side.webp",
 "./assets/walk/v10/ox-back.webp",
 "./assets/walk/v10/ox-front.webp",
 "./assets/walk/v10/ox-side.webp",
 "./assets/walk/v10/penny-back.webp",
 "./assets/walk/v10/penny-front.webp",
 "./assets/walk/v10/penny-side.webp",
 "./assets/walk/v10/pip-back.webp",
 "./assets/walk/v10/pip-front.webp",
 "./assets/walk/v10/pip-side.webp",
 "./assets/walk/v10/raven-back.webp",
 "./assets/walk/v10/raven-front.webp",
 "./assets/walk/v10/raven-side.webp",
 "./assets/walk/v10/sheep-back.webp",
 "./assets/walk/v10/sheep-front.webp",
 "./assets/walk/v10/sheep-side.webp"
];
/* narrator lines (assets/voice/*.mp3): saved when present; a line not generated yet is simply skipped */
const VOICE = [
 "./assets/voice/story-intro.mp3",
 "./assets/voice/verse-gen622.mp3",
 "./assets/voice/hunt-start-tap.mp3",
 "./assets/voice/hunt-start-click.mp3",
 "./assets/voice/welcome-back.mp3",
 "./assets/voice/hint-meadow-by-the-ark.mp3",
 "./assets/voice/hint-olive-grove.mp3",
 "./assets/voice/hint-stream.mp3",
 "./assets/voice/hint-rocky-hills.mp3",
 "./assets/voice/hint-palm-oasis.mp3",
 "./assets/voice/find-ox.mp3",
 "./assets/voice/find-sheep.mp3",
 "./assets/voice/find-goat.mp3",
 "./assets/voice/find-hart.mp3",
 "./assets/voice/find-dove.mp3",
 "./assets/voice/find-camel.mp3",
 "./assets/voice/find-lion.mp3",
 "./assets/voice/find-raven.mp3",
 "./assets/voice/mate-joins.mp3",
 "./assets/voice/parade-tip.mp3",
 "./assets/voice/all-found.mp3",
 "./assets/voice/hint-home.mp3",
 "./assets/voice/at-ark.mp3",
 "./assets/voice/pair-in.mp3",
 "./assets/voice/noah-in.mp3",
 "./assets/voice/verse-gen716.mp3",
 "./assets/voice/all-safe.mp3",
 "./assets/voice/stamp.mp3"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE.map((u) => new Request(u, { cache: "reload" })));
    await Promise.allSettled(WALK.map((u) => cache.add(new Request(u, { cache: "reload" }))));
    await Promise.allSettled(VOICE.map((u) => cache.add(new Request(u, { cache: "reload" }))));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // v10.1 preview: only ever clean up this preview's own old caches. Caches are shared by the whole site, so the live game's cache (bv-noah-sample-*) must never be touched from here.
    await Promise.all(keys.filter((k) => k.startsWith("bv-preview-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const fresh = req.mode === "navigate" || url.pathname.endsWith("/version.json") || url.pathname.endsWith("/sw.js");
  if (fresh) {
    event.respondWith(
      fetch(req, { cache: "no-store" }).then((res) => {
        if (res.ok && req.mode === "navigate") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./index.html", copy)); }
        return res;
      }).catch(() => caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match("./index.html"))))
    );
    return;
  }
  // cache first: files are saved per build, so the ?v= query is not needed to tell them apart
  event.respondWith(
    caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    })))
  );
});
