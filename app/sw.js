// Shows notifications, and keeps a copy of the app so it opens without a connection.
const CACHE = "relay-1.0.1";
const FILES = ["./", "tokens.css", "app.css", "art.js", "data.js", "core.js", "app.js", "manifest.webmanifest", "img/icon-192.png"];
const main = self.registration.scope.endsWith("/app/"); // the others only do notifications

self.addEventListener("install", (e) => { self.skipWaiting(); if (main) e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  if (main) for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (!main || e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("relay.json")) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok) (await caches.open(CACHE)).put(e.request, r.clone());
      return r;
    } catch (x) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw x;
    }
  })());
});
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || "Relay", {
    body: m.body || "", icon: "/app/img/icon-192.png",
    tag: m.important ? undefined : "updates", // ordinary updates replace each other
    data: { room: self.registration.scope.split("/").slice(-2)[0] },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) {
      if (new URL(c.url).pathname.startsWith("/app/")) { c.postMessage({ open: e.notification.data.room }); return c.focus(); }
    }
    return self.clients.openWindow("/app/#open=" + e.notification.data.room);
  })());
});
