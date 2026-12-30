/* Generated with a deployment-specific asset list by generate-service-worker.js. */
const VERSION = __PWA_VERSION__;
const ASSETS = __PWA_ASSETS__;
const PREFIX = "jsonviewer-shell-";
const CACHE = PREFIX + VERSION;
const STATIC = new Set(ASSETS);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // A clean URL ensures shared JSON and checkout query parameters never enter storage.
      await cache.addAll([new Request("/", { cache: "reload" }), ...ASSETS]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((name) =>
        name.startsWith(PREFIX)
      );
      // Retain one prior deployment for lazy chunks in already-open editor tabs.
      const previous = names.filter((name) => name !== CACHE).pop();
      await Promise.all(
        names
          .filter((name) => name !== CACHE && name !== previous)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Strict same-origin allowlist: API, Carbon, Stripe, analytics and all other
  // third-party requests are never intercepted or written to Cache Storage.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/")
  )
    return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.status >= 500) throw new Error("Navigation unavailable");
          return response;
        } catch {
          return (
            (await (await caches.open(CACHE)).match("/")) || Response.error()
          );
        }
      })()
    );
    return;
  }

  // No runtime writes: only build-generated, query-free static URLs are cached.
  if (
    url.search ||
    (!STATIC.has(url.pathname) && !url.pathname.startsWith("/_next/static/"))
  )
    return;
  event.respondWith(
    (async () => {
      const cached = await (await caches.open(CACHE)).match(url.pathname);
      if (cached) return cached;
      // An existing tab may still request a hashed chunk from the prior build.
      for (const name of (await caches.keys()).filter(
        (name) => name.startsWith(PREFIX) && name !== CACHE
      )) {
        const prior = await (await caches.open(name)).match(url.pathname);
        if (prior) return prior;
      }
      return fetch(request);
    })()
  );
});
