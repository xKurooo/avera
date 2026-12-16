// Service Worker untuk paket PWA mandiri AVÉRA (public/pwa/)
const CACHE_NAME = "avera-pwa-portal-v8";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./Code.gs",
  "./bg-avera.jpg",
  "./logo-avera.svg",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./qrcode.svg",
  "./qrcode.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html"))),
  );
});
