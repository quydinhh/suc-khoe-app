// Shows the reminders the server pushes, and a page of its own while there is no connection.
// Nothing else is saved here: the app always loads fresh, and coach-sw.js looks after the coach page.
const OFFLINE_PAGE = "/offline.html";
/** Needs a new number whenever offline.html changes, or phones keep the old copy. */
const CACHE = "offline-v2";

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(async (error) => {
      const saved = await caches.match(OFFLINE_PAGE);
      if (saved) return saved;
      throw error;
    }),
  );
});

self.addEventListener("push", (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, { body, icon: "/icon-192.png", data: { url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!open) return self.clients.openWindow(target.href);
      await open.focus();
      // A window this worker does not control cannot be navigated.
      return open.navigate(target.href).catch(() => self.clients.openWindow(target.href));
    })(),
  );
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.add(new Request(OFFLINE_PAGE, { cache: "reload" }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("offline-") && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
