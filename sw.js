/* ==========================================================================
   sw.js — Lightweight Service Worker synced to version.js
   Bumping APP_VERSION in version.js automatically rotates & clears old caches.
   ========================================================================== */
importScripts("./version.js");

const CACHE_NAME = `grok-chat-v${self.APP_VERSION}`;
const v = encodeURIComponent(self.APP_VERSION);

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./version.js",
  `./assets/css/base.css?v=${v}`,
  `./assets/css/layout.css?v=${v}`,
  `./assets/css/navigation.css?v=${v}`,
  `./assets/css/stats.css?v=${v}`,
  `./src/core/storage.js?v=${v}`,
  `./src/core/markdown.js?v=${v}`,
  `./src/core/ui.js?v=${v}`,
  `./src/services/models.js?v=${v}`,
  `./src/services/tokens.js?v=${v}`,
  `./src/services/api.js?v=${v}`,
  `./src/services/followups.js?v=${v}`,
  `./src/features/chat.js?v=${v}`,
  `./src/features/models-view.js?v=${v}`,
  `./src/features/hub-view.js?v=${v}`,
  `./src/features/stats-view.js?v=${v}`,
  `./src/main.js?v=${v}`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("grok-chat-") && k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never intercept cross-origin API calls (e.g. api.x.ai)
  if (url.origin !== self.location.origin) return;

  // Network-first for index.html & version.js so updates are detected immediately!
  if (url.pathname.endsWith("/") || url.pathname.endsWith("index.html") || url.pathname.endsWith("version.js")) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for versioned static assets (?v=APP_VERSION)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      });
    })
  );
});
