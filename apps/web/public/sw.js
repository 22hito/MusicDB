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
// Новий реліз виконавця, за яким людина стежить.
self.addEventListener("push", (event) => {
  let m = {};
  try {
    m = event.data.json();
  } catch {
    // порожнє або чуже повідомлення
  }
  event.waitUntil(
    self.registration.showNotification(m.title || "N'Owl", {
      body: m.body || "",
      icon: m.image || "/icon.png",
      badge: "/icon-maskable.png",
      tag: m.tag || m.url || "nowl",
      data: { url: m.url || "/notifications" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Лише сторінки свого сайту.
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  const target = url.origin === self.location.origin ? url.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
      const tab = tabs.find((c) => c.url === target);
      return tab ? tab.focus() : self.clients.openWindow(target);
    }),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
  } else if (new URL(event.request.url).pathname === "/icon.svg") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/icon.svg")));
  }
});
