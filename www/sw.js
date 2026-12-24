/* Service worker du Grimoire du Cœur (généré par build_site.py, ne pas modifier à la main).
   - pages : toujours redemandées au serveur ; la copie ne sert que hors connexion ;
   - fichiers avec empreinte (?v=…) : repris de la copie, ils ne changent jamais à adresse égale ;
   - le patcher est copié dès l'installation : il marche ensuite sans réseau. */
const CACHE = "grimoire-e616d482";
const PRECACHE = ["/", "/patcher/", "/en/patcher/", "/images/logo.svg?v=b2542802", "/fonts/zen-old-mincho-900-latin.woff2?v=8215bcd8", "/fonts/zen-kaku-gothic-new-400-latin.woff2?v=303a7463", "/site.min.css?v=46939a47", "/pages.min.js?v=6e05358c", "/patcher/patcher.js?v=44fb9340", "/patcher/formats/rup.js?v=e2aa278b", "/patcher/formats/bdf.js?v=38207d12", "/patcher/xdelta3.worker.js?v=10.7", "/patcher/xdelta3.js", "/patcher/xdelta3.wasm"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match("/"))));
    return;
  }
  if (url.search.includes("v=")) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    })));
    return;
  }
  e.respondWith(fetch(req).catch(() => caches.match(req)));
});
