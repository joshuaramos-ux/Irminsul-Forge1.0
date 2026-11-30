/* Offline shell for the static build guides */
const CACHE = "gtb-v19";
const SHELL = [
  "index.html",
  "teams.html",
  "solo.html",
  "weapons.html",
  "style.css",
  "share.js",
  "manifest.webmanifest",
  "img/icon.svg",
  "img/icon-192.png",
  "img/icon-512.png"
];

self.addEventListener("install", e =>
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  )
);

self.addEventListener("activate", e =>
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;

  if (/\.(webp|png|jpg|jpeg|svg|css|js|webmanifest|json)$/i.test(u.pathname)) {
    e.respondWith(
      caches.match(r).then(hit => hit || fetch(r).then(res => {
        if (res && res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(r, copy));
        }
        return res;
      }))
    );
  } else {
    e.respondWith(
      fetch(r).then(res => {
        if (res && res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(r, copy));
        }
        return res;
      }).catch(() =>
        caches.match(r).then(hit =>
          hit || caches.match(r, { ignoreSearch: true }).then(noQuery =>
            noQuery || caches.match("index.html")
          )
        )
      )
    );
  }
});
