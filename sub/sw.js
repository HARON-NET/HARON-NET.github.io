const CACHE_NAME = "haron-sub-pwa-v4";
const ASSETS = ["./", "./index.html", "./styles.css", "./app.js", "./manifest.json", "./icon.png", "./sub-icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});

// === HARON_SUB_WEBPUSH_SW_V1 ===
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (_) { d = { body: event.data ? event.data.text() : "" }; }
  const title = d.title || "تنبيه من إدارة الشبكة";
  const body = d.body || "لديك إشعار جديد حول اشتراكك";
  const url = d.url || "./";
  const tag = d.tag || ("haron_sub_" + Date.now());
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "./icon.png",
      badge: "./icon.png",
      tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [220, 100, 220],
      dir: "rtl",
      lang: "ar",
      data: { url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url && "focus" in c) return c.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
