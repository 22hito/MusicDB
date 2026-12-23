// Сайт живе онлайн, тож воркер кешує лише одну сторінку — «немає зв'язку». Решту запитів він не чіпає:
// застаріла версія сайту гірша за чесне повідомлення.
const CACHE = "nowl-1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icon.svg"])));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
  } else if (new URL(event.request.url).pathname === "/icon.svg") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/icon.svg")));
  }
});
