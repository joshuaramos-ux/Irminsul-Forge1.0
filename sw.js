/* Offline-First Service Worker for Irminsul Forge */
const CACHE_VERSION = "irminsul-forge-v2";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./character.html",
  "./builder.html",
  "./404.html",
  "./characters-data.js",
  "./manifest.json",
  "./style.css",
  "./share.js",
  "./img/icon.svg",
  "./img/icon-192.png",
  "./img/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Navigation requests (e.g. ./, ./index.html, ./character.html?id=arlecchino, ./builder.html)
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok && res.status === 200 && url.origin === location.origin) {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached || caches.match("./index.html") || caches.match("./404.html"));

        return cached || networkFetch;
      })
    );
    return;
  }

  // Static & dynamic assets (portraits, icons, scripts, styles, external images)
  // Stale-while-revalidate with cache fallback
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
