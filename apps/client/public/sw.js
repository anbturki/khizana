// Keeps the installed app from showing the browser's error page when there is no connection.
// Only page navigations are handled; the api, sign-in and every other request go straight to the network.
// The static host answers /offline.html with a redirect to /offline, and a redirected response cannot
// be served for a page load, so the worker asks for /offline itself.
const CACHE = "khizana-offline-v2";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});

// A push must always show a notification, or Safari revokes the permission, so a payload that is
// missing or unreadable still shows a plain one.
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (_error) {
    message = {};
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Khizana", {
      body: message.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: message.notificationId,
      data: { url: message.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => "focus" in client);
      if (open === undefined) return self.clients.openWindow(target.href);
      return open.focus().then((focused) => focused.navigate(target.href));
    }),
  );
});
