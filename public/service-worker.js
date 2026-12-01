/* Build step replaces the two PWA placeholders with this export's asset list. */
const CACHE_NAME = "studyprep-pwa-__PWA_CACHE_VERSION__";
const PRECACHE_FILES = __PWA_PRECACHE_FILES__;
const APP_SCOPE_URL = new URL(self.registration.scope);
const APP_SCOPE_PATH = APP_SCOPE_URL.pathname;
const APP_SHELL_URL = new URL("index.html", APP_SCOPE_URL).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = PRECACHE_FILES.map((file) => new URL(file, APP_SCOPE_URL).href);
      await cache.addAll(urls);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(
            (cacheName) =>
              cacheName.startsWith("studyprep-pwa-") && cacheName !== CACHE_NAME,
          )
          .map((cacheName) => caches.delete(cacheName)),
      );
      await self.clients.claim();
    })(),
  );
});

function isAppShellAsset(url) {
  if (url.origin !== APP_SCOPE_URL.origin || !url.pathname.startsWith(APP_SCOPE_PATH)) {
    return false;
  }
  const relativePath = url.pathname.slice(APP_SCOPE_PATH.length);
  return (
    relativePath.startsWith("_expo/static/") ||
    relativePath.startsWith("assets/") ||
    relativePath.startsWith("icons/")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== APP_SCOPE_URL.origin) return;

  if (request.mode === "navigate" && url.pathname.startsWith(APP_SCOPE_PATH)) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(APP_SHELL_URL, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request)) || (await cache.match(APP_SHELL_URL)) || Response.error();
        }
      })(),
    );
    return;
  }

  if (!isAppShellAsset(url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return new Response("Offline", { status: 504, statusText: "Offline" });
      }
    })(),
  );
});
