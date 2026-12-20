/* ==========================================================================
   sw.js — Full Offline PWA Service Worker + Auto-Update
   Chỉ cần tăng APP_VERSION trong version.js:
   - Tự tạo cache mới, xóa toàn bộ cache cũ
   - Tự kích hoạt & báo các tab đang mở tự cập nhật bản mới nhất
   ========================================================================== */
importScripts("./version.js");

const CACHE_NAME = `grok-chat-v${self.APP_VERSION}`;
const v = encodeURIComponent(self.APP_VERSION);

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./version.js",
  "./assets/icons/icon.svg",
  "./assets/icons/favicon-32.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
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
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("grok-chat-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: "window" }).then((clients) => {
          clients.forEach((client) =>
            client.postMessage({ type: "APP_UPDATED", version: self.APP_VERSION })
          );
        })
      )
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for entry/version files so updates are ALWAYS discovered promptly
  const isEntry =
    req.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith("/version.js") ||
    url.pathname.endsWith("/manifest.json");

  if (isEntry) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match("./index.html")))
    );
    return;
  }

  // Cache-first for versioned CSS/JS/icons (offline-instant!)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match("./index.html"));
    })
  );
});
