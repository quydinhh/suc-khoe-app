// Service worker of the coach tab: keeps it usable without a connection (gyms have poor
// signal) and shows the trainer's notifications from the coach server.
// Pictures and the font are kept for good: replacing one that exists needs a new number here.
const CACHE = "coach-v1";
const KEPT = ["/coach/", "/exercises/", "/figures/", "/fonts/"];
const PAGE = "/coach";
/** A slow connection should not keep the trainer waiting when a saved copy is there. */
const PATIENCE_MS = 3000;

/** Saves a new page only after the script and styles it names, so the saved copy always fits together. */
async function save(response) {
  // A redirect here means signed out: the login page must not replace the coach page.
  if (!response.ok || response.redirected) return;
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const assets = html.match(/\/coach\/app\.(?:css|js)\?v=\w+/g) ?? [];
  if (assets.length !== 2) return;
  for (const asset of assets) {
    if (await cache.match(asset)) continue;
    const file = await fetch(asset);
    if (!file.ok || file.redirected) return;
    await cache.put(asset, file);
  }
  await cache.put(PAGE, response);
  for (const request of await cache.keys()) {
    const { pathname, search } = new URL(request.url);
    if (pathname.startsWith("/coach/") && !assets.includes(pathname + search)) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch(PAGE)
      .then(save)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function page(event) {
  const network = fetch(event.request);
  event.waitUntil(network.then((response) => save(response.clone())).catch(() => {}));
  const saved = await caches.match(PAGE);
  if (!saved) return network;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, saved));
  return Promise.race([network, late]).catch(() => saved);
}

async function savedFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && !response.redirected) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    // Leaving for another tab goes past this worker.
    if (url.pathname === PAGE) event.respondWith(page(event));
    return;
  }
  if (KEPT.some((folder) => url.pathname.startsWith(folder))) event.respondWith(savedFirst(request));
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    message = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Coach", {
      body: message.body || "",
      tag: message.tag || undefined,
      icon: "/icon-192.png",
      // The coach server addresses its own app ("./#prog"); only the part after # matters here.
      data: { tab: String(message.url ?? "").split("#")[1] ?? "" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = event.notification.data?.tab ?? "";
  const target = new URL(tab ? `${PAGE}#${tab}` : PAGE, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!open) return self.clients.openWindow(target);
      await open.focus();
      if (new URL(open.url).pathname === PAGE) return open.postMessage({ tab });
      // A window this worker does not control cannot be navigated.
      return open.navigate(target).catch(() => self.clients.openWindow(target));
    })(),
  );
});
