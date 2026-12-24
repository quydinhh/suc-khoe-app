// Shows the reminders the server pushes. It does not cache anything: the app always loads fresh.
// Only the coach page works offline (see coach-sw.js), so without a connection every page leads there.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(async (error) => {
      if (await caches.match("/coach")) return Response.redirect("/coach?offline");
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

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
