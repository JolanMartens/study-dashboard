/*
 * studydough's service worker. It does two things:
 *   - notifications: it shows the morning overview and due-soon reminders that scripts/notify/send.mjs pushes,
 *     and opens the app when you tap one;
 *   - the offline page: it keeps a copy of /offline (src/app/offline/route.ts) and shows it when a page can't
 *     be loaded because there is no internet.
 * It keeps nothing else, so the app itself always loads fresh from the network.
 */

// Changing this file, like the number here, makes every device get the new offline page right away instead of within a day.
const OFFLINE_CACHE = "offline-page-2";
const OFFLINE_URL = "/offline";
const DAY = 24 * 60 * 60 * 1000;

async function saveOfflinePage() {
  const response = await fetch(OFFLINE_URL, { cache: "no-cache" });
  if (!response.ok) return;
  // The time goes with it, to know when to get a newer one
  const headers = { "content-type": "text/html; charset=utf-8", "x-saved": String(Date.now()) };
  const cache = await caches.open(OFFLINE_CACHE);
  await cache.put(OFFLINE_URL, new Response(await response.text(), { headers }));
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Notifications have to work even if this fails
  event.waitUntil(saveOfflinePage().catch(() => {}));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Lets the browser ask for a page while this worker is still starting, so it doesn't make loading slower
      await self.registration.navigationPreload?.enable().catch(() => {});
      await self.clients.claim();
      const old = (await caches.keys()).filter((key) => key.startsWith("offline-page") && key !== OFFLINE_CACHE);
      await Promise.all(old.map((key) => caches.delete(key)));
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Only whole pages. Everything else goes to the network as if this worker wasn't here.
  if (event.request.mode !== "navigate") return;
  const page = (async () => (await event.preloadResponse) || fetch(event.request))();
  event.respondWith(page.catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
  event.waitUntil(
    page
      .then(async () => {
        const saved = await caches.match(OFFLINE_URL);
        if (Date.now() - Number(saved?.headers.get("x-saved") ?? 0) > DAY) await saveOfflinePage();
      })
      .catch(() => {}),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "studydough", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "studydough";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      // Same tag: a newer one replaces the older one instead of piling up.
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus();
          // The timer's notification: only bring the app forward, a reload would interrupt you
          if (event.notification.data?.stay) return;
          if ("navigate" in w) await w.navigate(url).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
