// Minimal PWA service worker: cache-first for the app shell/static assets,
// network-first-with-cache-fallback for itinerary GET requests so the last
// itinerary a user viewed stays readable offline. Deliberately does not
// attempt full offline-first read/write sync — see
// docs/06-roadmap-mvp-future-saas.md "Explicitly Out of Scope for MVP".
const CACHE_NAME = "tourism-planner-v1";
const ITINERARY_PATTERN = /\/v1\/trips\/[^/]+\/itinerary$/;

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Itinerary reads: network-first so edits show up immediately when
  // online, falling back to the last cached copy when offline.
  if (ITINERARY_PATTERN.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached ?? Response.error())),
    );
    return;
  }

  // Same-origin static assets (_next/static, icons, manifest): cache-first.
  if (url.origin === self.location.origin && (url.pathname.startsWith("/_next/static") || url.pathname.startsWith("/icons"))) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        });
      }),
    );
  }
});
